import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Scene, Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createPip, createScuttle, NEST} from './pip.ts'
import {walkway} from './passage.ts'
import {constrain} from './travel.ts'
import {ORIGIN} from './world.ts'
import {end} from './towel.ts'
import type {Bare, Piece} from './garden.ts'
import type {Company, Neighbour} from './pip.ts'

const bytes = await readFile(new URL('./static/path/route.glb', import.meta.url))
const {scene} = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  '',
)
scene.updateMatrixWorld(true)
let spoon!: Piece
scene.traverse((o: Bare | Piece) => {
  if (o.material?.name === 'steel') spoon = o as Piece
})
const floor = walkway(spoon, ORIGIN)

for (const fps of [20, 60, 120])
  test('Pip runs the whole route from cloth to nest at ' + fps + ' Hz', () => {
    const pip = createScuttle(floor)
    const prev = pip.pos.clone(),
      local = new Vector3()
    let wall = false,
      turns = false,
      high = 0,
      burst = 0
    for (let frame = 0; frame < fps * 30; frame++) {
      const progress = (0.18 * frame) / fps
      pip.step(1 / fps, progress)
      assert.ok(pip.pos.distanceTo(prev) < 0.9 / fps, 'sudden jump at ' + pip.distance)
      assert.ok(Math.abs(pip.orientation.length() - 1) < 1e-6)
      assert.ok(Math.abs(pip.pos.distanceTo(pip.at) - 0.004) < 1e-6)
      if (pip.distance > 0.25 && pip.distance < 0.84 && pip.up.z < -0.9) wall = true
      if (pip.crouch > 0.05) turns = true
      burst = Math.max(burst, pip.velocity.length())
      if (pip.distance > end) {
        local.subVectors(pip.pos, ORIGIN)
        const clear = local.clone()
        constrain(clear, prev.z - ORIGIN.z)
        assert.ok(clear.distanceTo(local) < 0.001, 'Pip ran into a solid at ' + local.toArray())
        if (local.z > 1.85 && local.z < 2.09) high = Math.max(high, local.y)
        if (local.z > 1.638 && local.z < 1.712) assert.ok(Math.abs(local.x) < 0.017)
      }
      prev.copy(pip.pos)
    }
    assert.ok(wall && turns && burst > 0.29 && high > 0.005)
    assert.ok(pip.arrived)
    assert.ok(pip.pos.distanceTo(NEST.clone().add(ORIGIN)) < 0.001)
    assert.equal(pip.velocity.length(), 0)
  })

test('A visitor starts the chase on the towel. The same spider waits and waves if nobody follows', () => {
  const world = new Scene(),
    pip = createPip(world, floor)
  const root = world.getObjectByName('Pip')!,
    start = root.position.clone()
  assert.ok(!root.visible, 'Pip stood there before the way down was ready')
  pip.arrive(0.114)
  const ctx: Company & {net: {rivals: Map<number, Neighbour>}} = {
    net: {status: 'online', run: {entered: true}, rivals: new Map()},
    game: {screen: 'play'},
    player: {pos: new Vector3(-0.2, 0.0052, 0.3)},
  }
  const frame = {players: new Map<number, {pos: Vector3}>()}
  const step = () => pip.update(1 / 60, ctx, frame)
  frame.players.set(9, {pos: new Vector3(-1.4, 0.0052, 1.98)})
  frame.players.set(10, {pos: new Vector3(0, 0.0052, 2.9)})
  frame.players.set(11, {pos: new Vector3(0.145, 0.0052, -1.835)})
  ctx.net.rivals.set(11, {state: {over: true}})
  for (let i = 0; i < 20; i++) step()
  assert.ok(root.position.equals(start))
  ctx.net.rivals.set(2, {here: true, body: {shown: true, pos: start}, state: {caught: 0}})
  for (let i = 0; i < 50; i++) step()
  assert.ok(root.position.distanceTo(start) > 0.04)
  const stopped = root.position.clone()
  let waved = false
  for (let i = 0; i < 100; i++) {
    step()
    assert.ok(root.visible && root.parent === world && root.position.equals(stopped))
    if (pip.wave > 0.9) waved = true
  }
  assert.ok(waved)
  frame.players.delete(11)
  ctx.net.rivals.clear()
  frame.players.set(2, {pos: new Vector3(0, 0.0052, 2.2)})
  for (let i = 0; i < 65; i++) step()
  assert.ok(root.position.y < -0.05)
  pip.dispose()
})

test('Pip comes up over the edge of the table once the way down is there', () => {
  const pip = createScuttle(floor),
    home = pip.pos.clone(),
    prev = new Vector3()
  pip.begin(0.3)
  assert.ok(pip.pos.y < -0.09, 'Pip appeared in plain sight')
  prev.copy(pip.pos)
  for (let i = 0; i < 6 * 60; i++) {
    pip.step(1 / 60, 0)
    assert.ok(pip.pos.distanceTo(prev) < 0.016)
    prev.copy(pip.pos)
  }
  assert.ok(home.distanceTo(pip.pos) < 0.001)
})

test('When everyone leaves, Pip scuttles back up the same cloth for the next visitor', () => {
  const pip = createScuttle(floor)
  const start = pip.pos.clone(),
    prev = start.clone()
  for (let i = 0; i < 5 * 60; i++) pip.step(1 / 60, end + 0.12)
  assert.ok(pip.pos.y < -0.74)
  prev.copy(pip.pos)
  for (let i = 0; i < 10 * 60; i++) {
    pip.step(1 / 60, 0)
    assert.ok(pip.pos.distanceTo(prev) < 0.016)
    prev.copy(pip.pos)
  }
  assert.ok(start.distanceTo(pip.pos) < 0.001)
})

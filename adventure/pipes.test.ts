import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer} from '../src/player.ts'
import {walkway} from './passage.ts'
import {constrain} from './travel.ts'
import {pipeView} from './pipes.ts'
import {ORIGIN} from './world.ts'
import type {Bare, Piece} from './garden.ts'

type Crawler = ReturnType<typeof crawler>

const bytes = await readFile(new URL('./static/path/route.glb', import.meta.url))
const {scene} = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  '',
)
scene.updateMatrixWorld(true)
const V = T.Vector3,
  rendered: MeshBVH[] = []
let spoon!: Piece
scene.traverse((o: Bare | Piece) => {
  if (o.material?.name === 'steel') spoon = o as Piece
  if (['copper', 'band'].includes(o.material?.name as string))
    rendered.push(new MeshBVH(o.geometry!.clone().applyMatrix4(o.matrixWorld)))
})
const floor = walkway(spoon, ORIGIN)
function crawler(x = -0.065, z = 1.355) {
  const player = createPlayer(floor, {jump() {}, land() {}})
  const p = new V(x, x < -0.098 ? 0.0032 : 0.0052, z),
    input = new T.Vector2()
  player.relocate(floor, p.clone().add(ORIGIN), new V(-1, 0, 0))
  player.outside = true
  function move(x: number, z: number, steps = 1) {
    input.set(x, z)
    for (let tick = 0; tick < steps; tick++) {
      const last = p.z
      if (player.mode === 'ground') player.plan(input, 0)
      player.update(1 / 120, input, 0)
      p.subVectors(player.pos, ORIGIN)
      constrain(p, last)
      player.pos.copy(p).add(ORIGIN)
    }
  }
  return {player, p, move}
}

test('A climbs a support, W and S traverse both sides of the next collar, D pounces off', () => {
  const {player, p, move} = crawler()
  move(-1, 0, 139)
  assert.ok(p.y > 0.096 && Math.abs(p.x + 0.116) < 0.008 && player.up.y > 0.85)
  for (let i = 0; i < 360 && p.z > 0.925; i++) move(0, 1)
  assert.ok(p.z < 0.93 && p.y > 0.087 && player.mode === 'ground')
  for (let i = 0; i < 200 && p.z < 1.12; i++) move(0, -1)
  assert.ok(p.z > 1.1 && p.y > 0.087 && player.mode === 'ground')
  player.press()
  move(1, 0, 70)
  player.release()
  move(1, 0, 12)
  assert.equal(player.mode, 'air')
  assert.ok(p.y > 0.1)
  move(0, 0, 90)
  assert.equal(player.mode, 'ground')
  assert.ok(p.y < 0.007 && p.x > -0.092)
})

test('all three crowns are reachable, and the beam beneath them remains open', () => {
  const tall = crawler()
  tall.move(-1, 0, 216)
  assert.ok(tall.p.y > 0.148 && tall.player.up.y > 0.92)
  const low = crawler(-0.21, 0.978)
  for (let i = 0; i < 140 && low.p.x < -0.189; i++) low.move(1, 0)
  assert.ok(low.p.y > 0.059 && low.player.up.y > 0.89)
  const under = crawler(-0.065, 1.18)
  for (let tick = 0; tick < 105; tick++) {
    under.move(-1, 0)
    assert.ok(under.p.y < 0.006)
  }
  assert.ok(under.p.x < -0.208)
})

test('holding forward into the grille at the end of a pipe keeps the spider on its perch', () => {
  for (const crest of [139, 216]) {
    const {move, p} = crawler()
    move(-1, 0, crest)
    for (let i = 0; i < 720; i++) {
      const height = p.y
      move(0, 1)
      assert.ok(Math.abs(p.y - height) < 0.003)
    }
    assert.ok(Math.abs(p.z - 0.5243) < 0.0001 && p.y > 0.078)
    move(0, -1, 100)
    assert.ok(p.z > 0.64 && p.y > 0.078)
  }
})

test('an orbit along a support keeps the actual painted copper clear of the lens', () => {
  assert.ok(rendered.length)
  const ray = new T.Ray()
  for (const [spider, dir, steps] of [
    [crawler(), -1, 226],
    [crawler(-0.21, 0.978), 1, 114],
  ] as [Crawler, number, number][]) {
    const {p, move} = spider
    const eyes = [0, 0.85, -0.85, Math.PI].map(yaw => ({yaw, eye: new V()}))
    for (let i = 0; i < steps; i++) {
      move(dir, 0)
      check(p, eyes)
    }
  }
  function check(p: T.Vector3, eyes: {yaw: number; eye: T.Vector3}[]) {
    for (const {eye, yaw} of eyes) {
      eye.set(0.082 * Math.sin(yaw), 0.051, 0.082 * Math.cos(yaw)).add(p)
      constrain(eye, p.z, [], true)
      eye.add(ORIGIN)
      pipeView(p, eye, ORIGIN, 1 / 120)
      ray.origin.copy(p)
      ray.direction.copy(eye).sub(ORIGIN).sub(p)
      const distance = ray.direction.length()
      ray.direction.normalize()
      for (const part of rendered)
        assert.ok(
          !part.raycastFirst(ray, T.DoubleSide, 0, distance),
          'pipe covers spider at ' + p.toArray() + ' yaw ' + yaw,
        )
    }
  }
})

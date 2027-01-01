import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Vector2, Vector3} from 'three'
import {levelGround} from '../src/stage.ts'
import {createPlayer} from '../src/player.ts'
import {constrain, letter, record} from '../adventure/travel.ts'
import {walkway} from '../adventure/passage.ts'
import type {Bare, Piece} from '../adventure/garden.ts'
import type {Level} from '../adventure/passage.ts'

test('The way down is open from the start, and the reunion is remembered', () => {
  let v!: string
  const saved = {setItem: (k: string, s: string) => (v = s), getItem: () => v}
  const b = record(saved)
  assert.equal(b.far, 0)
  assert.ok(!('caught' in b) && !('feed' in b), 'no number of flies opens it')
  b.reach(7)
  b.reach(1)
  assert.equal(record(saved).far, 7)
  v = JSON.stringify({caught: 1, far: 3, gems: 5})
  assert.deepEqual([record(saved).far, record(saved).gems], [3, 5])
})
test('The wall stops an off-centre spider but leaves a low opening', () => {
  const p = new Vector3(0.141, 0.0052, 1.71)
  constrain(p, 1.714)
  assert(p.z > 1.712 && p.x === 0.141)
  p.set(0.003, 0.0052, 1.71)
  constrain(p, 1.714)
  assert.equal(p.z, 1.71)
})
test('A beginner can walk from the hem to the curb over the real spoon without jumping or casting', async () => {
  const data = readFileSync('adventure/static/path/route.glb')
  const {scene} = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
    '',
  )
  scene.updateMatrixWorld(true)
  let spoon!: Piece
  scene.traverse((o: Bare | Piece) => {
    if (o.material?.name === 'steel') spoon = o as Piece
  })
  assert.ok(spoon)
  const floor = walkway(spoon)
  const player = createPlayer(levelGround(), {
    land() {},
    rescue() {
      assert.fail('unexpected rescue')
    },
  })
  player.outside = true
  player.relocate(floor, new Vector3(0, 0.0052, 2.22), new Vector3(0, 0, -1))
  const move = new Vector2(0, 1),
    places = new Set<string>()
  let high = 0
  for (let i = 0; i < 3600 && player.pos.z > -0.38; i++) {
    const z = player.pos.z
    player.plan(move, 0, null)
    player.update(1 / 120, move, 0)
    constrain(player.pos, z)
    high = Math.max(high, player.pos.y)
    places.add(letter(player.pos, false, false)[0])
  }
  console.log([...places], player.pos.toArray(), high)
  assert(player.pos.z <= -0.38, 'Stopped at ' + player.pos.toArray())
  assert(high > 0.006 && high < 0.025)
  for (const place of ['floor', 'spoon', 'crack', 'pipes', 'silk', 'beam', 'vent', 'garden', 'curb'])
    assert(places.has(place), place)
})
test('Cycles probe data spans the entire walk and includes both four-channel fields', () => {
  const {grid, samples} = JSON.parse(readFileSync('adventure/static/path/route.json', 'utf8')) as Level
  assert.equal(samples, 48)
  assert(grid.origin[2] + (grid.counts[2] - 1) * grid.spacing[2] > 2.26)
  const data = readFileSync('adventure/static/path/probes.bin')
  assert.equal(data.length, 8 * grid.counts.reduce((a, b) => a * b))
  assert(data.some((v, i) => i > data.length / 2 && v > 0))
})

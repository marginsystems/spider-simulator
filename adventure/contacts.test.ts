import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {constrain, hemCrossed, inDrain, letter} from './travel.ts'
import {streetPose, readStreet} from '../src/net/crossing.ts'
import {pack, unpack} from '../src/net/track.ts'
import {createFeet, home, solid} from '../src/cook/plan.ts'
import {ORIGIN} from './world.ts'
import type {Place} from '../src/cook/plan.ts'
import type {Point, Report} from '../src/net/track.ts'

const cook = createFeet()
cook.put(home({x: 0}, {} as Place))
const shoes = solid(cook.feet).map(f => ({...f, x: f.x - ORIGIN.x, z: f.z - ORIGIN.z}))

function step(p: Vector3, x: number, z: number) {
  const last = p.z
  p.x += x
  p.z += z
  constrain(p, last, shoes)
  return hemCrossed(p, last)
}
test('The towel only catches a spider walking onto its leading hem', () => {
  const p = new Vector3(0.145, 0.0052, 2.23)
  for (let i = 0; i < 210; i++) assert(!step(p, 0, 0.0015))
  assert.ok(p.z > 2.5)
  for (let i = 0; i < 100; i++) assert(!step(p, -0.00145, 0))
  assert(Math.abs(p.x) < 1e-6)
  for (let i = 0; i < 200; i++) assert(!step(p, 0, -0.001))
  assert(p.z > 2.35 && p.z < 2.37)
  assert(!step(p, 0, 0.001))
  p.set(0.05, 0.0052, 2.268)
  assert(step(p, 0, 0.002))
})
test('Walk the back of the room along both sides and across the old width limit', () => {
  for (const sign of [-1, 1]) {
    const p = new Vector3(sign * 0.15, 0.0052, 2.27)
    for (let i = 0; i < 1900; i++) step(p, 0, 0.0016)
    assert(p.z > 5.12 && p.z < 5.145)
    for (let i = 0; i < 1600; i++) step(p, sign * 0.0016, 0)
    assert(sign < 0 ? p.x < -2.15 : p.x > 1.27)
    assert.equal(letter(p, false, false).length, 1)
  }
})
test('Fast contacts stay outside the lathed chair, table foot and bobbin', () => {
  for (const [x, z, r] of [
    [-0.204, 1.944, 0.022],
    [-0.77, 2.011, 0.022],
    [0.32, 2.47, 0.035],
    [0.036, 1.214, 0.006],
  ]) {
    const p = new Vector3(x, 0.0052, z + 0.104)
    let nearest = 1
    for (let i = 0; i < 40; i++) {
      step(p, 0, -0.009)
      nearest = Math.min(nearest, Math.hypot(p.x - x, p.z - z))
    }
    assert(nearest >= r + 0.008 && nearest < r + 0.016, 'closest contact at ' + [x, z, nearest])
  }
})
test('Walk up to both slippers and trouser legs without entering the cloth', () => {
  assert.equal(shoes.length, 4)
  for (const foot of shoes) {
    const c = Math.cos(foot.yaw),
      s = Math.sin(foot.yaw),
      toes = foot.halfLength > 0.12 ? 0.07 : 0
    const x = foot.x - s * toes,
      z = foot.z - c * toes
    const p = new Vector3(x + c * 0.09, 0.0052, z - s * 0.09)
    for (let i = 0; i < 80; i++) step(p, -c * 0.0015, s * 0.0015)
    const d = (p.x - x) * c - (p.z - z) * s
    assert(d >= foot.halfWidth + 0.01 && d < foot.halfWidth + 0.014, 'stopped at ' + d + ' of ' + foot.halfWidth)
  }
})
test('Use the side beam, move into the stream and reach the garden off the centre line', () => {
  const p = new Vector3(0, 0.0052, 1.45)
  for (let i = 0; i < 90; i++) step(p, -0.002, 0)
  assert(p.x < -0.16)
  for (let i = 0; i < 182; i++) step(p, 0.002, 0)
  assert(p.x > 0.16)
  for (let i = 0; i < 520; i++) step(p, 0, -0.002)
  assert(p.z < 0.45)
  assert(!inDrain(new Vector3(0.71, 0, -0.5)))
  assert(inDrain(new Vector3(1.59, 0, -0.5)))
})
test('The 16-value network packet preserves the entire floor and both street edges', () => {
  const base: Omit<Report, 'at' | 'caught'> = {
    t: 100,
    mode: 'ground',
    q: [0, 0, 0, 1],
    flight: 0,
    crouch: 0,
    ready: 0,
    here: true,
    score: 0,
    run: 2,
    colour: 1,
  }
  for (const at of [
    [-2.163, 0.0052, 5.134],
    [1.28, 0.0052, 2.24],
    [-1.56, 0.0052, -0.58],
    [1.56, 0.0052, -2.1],
  ] as Point[]) {
    const encoded = pack({...base, ...streetPose(at, 9, false)})
    assert.equal(encoded.length, 16)
    const p = readStreet(unpack(encoded, 100)!)!
    assert.equal(p.seq, 9)
    assert(p.at.every((x, i) => Math.abs(x - at[i]) < 0.000015))
  }
})

test('A return visit remembers the reunion at the far curb', () => {
  const home = {x: 0.139, z: -1.82}
  assert.deepEqual(letter(home, false, false), ['home'])
  assert.deepEqual(letter(home, false, true), ['reunion'])
  assert.deepEqual(letter(home, true, false), ['reunion'])
})

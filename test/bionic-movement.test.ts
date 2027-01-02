import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer, TOP_SPEED} from '../src/player.ts'
import type {Player} from '../src/player.ts'
import {REMIX} from '../src/remix.config.ts'
import {sighted} from '../src/hunt.ts'

const table = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2))
const idle = new T.Vector2()
function spider() {
  const p = createPlayer(table, {jump() {}, land() {}})
  p.reset()
  return p
}

test('bionic legs speed up a run by 25% while preserving quiet approaches and resetting on respawn', () => {
  const p = spider()
  function run(input: number) {
    const way = new T.Vector2(0, input),
      start = p.pos.z
    for (let i = 0; i < 60; i++) p.update(1 / 60, way, 0)
    return start - p.pos.z
  }
  for (const input of [1, REMIX.spider.stalk, 0.4]) {
    assert.equal(p.bionic, false)
    const base = run(input)
    p.reset()
    p.bionic = true
    const fast = run(input)
    assert.ok(Math.abs(fast / base - (input === 1 ? 1.25 : 1)) < 0.001)
    if (input === REMIX.spider.stalk) assert.ok(p.vel.length() < 0.06)
    p.reset()
  }
})

function jump(p: Player, hz: number, target: T.Vector3 | null = null) {
  const start = p.pos.z
  p.press()
  for (let i = 0; i < hz; i++) {
    p.plan(idle, 0, target)
    p.update(1 / hz, idle, 0)
  }
  p.plan(idle, 0, target)
  const preview = start - p.aim.z
  assert.equal(p.prey, !!target)
  p.release()
  for (let i = 0; i < hz; i++) {
    p.update(1 / hz, idle, 0)
    if (p.mode === 'ground') break
  }
  assert.equal(p.mode, 'ground')
  return {preview, distance: start - p.pos.z}
}

test('a fully charged bionic jump lands about three centimetres farther at different frame rates', () => {
  for (const hz of [30, 60, 144]) {
    const p = spider(),
      base = jump(p, hz)
    p.reset()
    p.bionic = true
    const fast = jump(p, hz)
    assert.ok(Math.abs(p.speed / TOP_SPEED - Math.sqrt(1.3)) < 1e-6)
    assert.ok(Math.abs(fast.distance - base.distance - 0.03) < 0.003)
    assert.ok(Math.abs(fast.preview - fast.distance) < 0.002)
  }
})

test('a short hop stays precise and the extended lock lands on a previously distant fly', () => {
  const p = spider(),
    fly = {alive: true, trip: 1, pos: p.pos.clone()}
  fly.pos.z -= 0.12
  assert.equal(sighted([fly], p, 0, table), null)
  p.charge = 0.2
  const tap = p.plan(idle, 0).clone()
  p.bionic = true
  assert.deepEqual(p.plan(idle, 0), tap)
  assert.equal(sighted([fly], p, 0, table), fly)
  const shot = jump(p, 60, fly.pos)
  assert.ok(Math.abs(shot.preview - shot.distance) < 0.004)
  p.reset()
  assert.equal(sighted([fly], p, 0, table), null)
})

test('a boosted runner still stops at a rival even at low frame rates', () => {
  const p = spider(),
    ahead = new T.Vector2(0, 1)
  p.bionic = true
  p.forward.set(0, 0, -1)
  const rival = {pos: p.pos.clone(), forward: p.forward.clone()}
  rival.pos.z -= 0.15
  p.crowd = [rival]
  for (let i = 0; i < 20; i++) {
    p.update(0.05, ahead, 0)
    assert.ok(p.pos.z - rival.pos.z >= 0.02199)
  }
  assert.ok(p.pos.z - rival.pos.z < 0.0221)
})

test('sighted checks extra targets without spreading and bounds bvh raycasts to target distance', () => {
  const p = spider(),
    foe = {alive: true, trip: 1, extra: 0.12, foe: 7, pos: p.pos.clone()}
  foe.pos.z -= 0.06
  const calls: [near: number | undefined, far: number | undefined][] = []
  const bvh = {
    raycastFirst(_ray: T.Ray, _side?: T.Side, near?: number, far?: number) {
      calls.push([near, far])
      return null
    },
  }
  assert.equal(sighted([], p, 0, bvh, 0, [foe]), foe)
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], 0)
  assert.ok(Math.abs(calls[0][1]! - 0.06) < 1e-6)
})

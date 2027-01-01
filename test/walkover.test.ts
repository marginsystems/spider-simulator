import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer} from '../src/player.ts'
import type {Player} from '../src/player.ts'
import type {StackBase} from '../src/walkover.ts'
import {posture, pack, unpack, amid} from '../src/net/track.ts'
import {createSupportHistory} from '../src/net/support.ts'
import {createSpider} from '../src/spider.ts'

const V = T.Vector3,
  idle = new T.Vector2(),
  ahead = new T.Vector2(0, 1)
const floor = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2).toNonIndexed()
const table = new MeshBVH(floor),
  R = 0.0052
function pair(bvh = table): [walker: Player, base: StackBase] {
  const walker = createPlayer(bvh, {jump() {}, land() {}, flight() {}})
  walker.reset()
  walker.pos.set(0, R, 0.04)
  walker.forward.set(0, 0, -1)
  const base: StackBase = {
    id: 2,
    side: -1,
    life: 1,
    pos: new V(0, R, 0),
    vel: new V(),
    up: new V(0, 1, 0),
    forward: new V(0, 0, -1),
    walkable: true,
  }
  walker.crowd = [base]
  return [walker, base]
}

test('walk up, level out, step down and continue at any display rate', () => {
  for (const hz of [20, 60, 144])
    for (const moving of [0, -0.065]) {
      const [p, o] = pair()
      o.vel.z = moving
      let high = 0,
        pitch = 0,
        dip = 0
      for (let i = 0; i < hz; i++) {
        o.pos.addScaledVector(o.vel, 1 / hz)
        const before = p.pos.y
        p.update(1 / hz, ahead, 0)
        assert.ok(Math.abs(p.pos.y - before) <= 0.251 / hz)
        assert.equal(p.mode, 'ground')
        assert.equal(p.touch, 0)
        const tilt = new V(0, 0, 1).applyQuaternion(p.orientation).y
        high = Math.max(high, p.pos.y)
        pitch = Math.max(pitch, tilt)
        dip = Math.min(dip, tilt)
      }
      assert.ok(
        high > 0.015 && high < 0.017 && pitch > 0.12 && dip < -0.12,
        JSON.stringify({hz, moving, high, pitch, dip}),
      )
      assert.ok(p.pos.z < o.pos.z - 0.04 && Math.abs(p.pos.y - R) < 0.0001)
      assert.equal(p.onBack, null)
      assert.equal(p.backStep, 0)
    }
})

function perch(): [walker: Player, base: StackBase] {
  const [p, o] = pair()
  for (let i = 0; i < 60 && p.pos.z > 0.01; i++) p.update(1 / 120, ahead, 0)
  for (let i = 0; i < 48; i++) p.update(1 / 120, idle, 0)
  assert.equal(p.onBack, o)
  assert.ok(p.backStep > 0.98)
  return [p, o]
}

test('a resting rider follows turns and reversals without accumulating speed', () => {
  const [p, o] = perch(),
    offset = p.pos.clone().sub(o.pos)
  for (let i = 0; i < 180; i++) {
    o.forward.set(Math.sin(i / 15), 0, Math.cos(i / 15))
    o.pos.addScaledVector(o.vel.copy(o.forward).multiplyScalar(i < 90 ? 0.2 : -0.16), 1 / 60)
    p.update(1 / 60, idle, 0)
    assert.ok(p.pos.clone().sub(o.pos).distanceTo(offset) < 0.0002)
    assert.ok(p.carried.distanceTo(o.vel.clone().divideScalar(60)) < 0.0001)
    assert.equal(p.vel.length(), 0)
  }
})

test('moving together keeps the eight planted feet on the back', () => {
  const [p, o] = perch(),
    spider = createSpider({density: 0.01})
  spider.root.position.copy(p.pos)
  spider.root.quaternion.copy(p.orientation)
  spider.plant(p.foothold)
  for (let i = 0; i < 90; i++) {
    o.pos.x += 0.002
    p.update(1 / 60, idle, 0)
    spider.root.position.copy(p.pos)
    spider.root.quaternion.copy(p.orientation)
    spider.update(1 / 60, {
      grounded: true,
      backStep: p.backStep,
      carry: p.carried,
      velocity: p.vel,
      surface: p.foothold,
      open: p.open,
    })
  }
  for (const leg of spider.legs) {
    assert.ok(Math.abs(leg.foot.x) < 5 && leg.foot.y > -8 && leg.foot.y < -4)
    assert.equal(leg.step, 1)
  }
})

test('a held or departing snapshot cannot shove a stationary spider', () => {
  const [p, o] = pair(),
    start = p.pos.clone()
  for (const speed of [0.2, 0, -0.2]) {
    o.pos.z = p.pos.z - 0.017
    o.vel.z = speed
    p.update(1 / 30, idle, 0)
    assert.ok(p.pos.distanceTo(start) < 0.0001)
  }
})

test('when both approach head-on the lower seat steps up and the other stays down', () => {
  for (const side of [-1, 1]) {
    const [p, o] = pair()
    o.side = side
    o.vel.z = 0.2
    o.forward.z = 1
    let high = 0
    for (let i = 0; i < 30; i++) {
      o.pos.z += 0.2 / 60
      o.latest = [0, R, o.pos.z + 0.02]
      o.fresh = true
      p.update(1 / 60, ahead, 0)
      high = Math.max(high, p.backStep)
    }
    assert.ok(p.pos.z < o.pos.z - 0.025)
    assert.ok(side < 0 ? high > 0.85 : high === 0)
  }
})

test('the base reconstructs its sampled position without changing authoritative coordinates', () => {
  const [p, o] = perch(),
    history = createSupportHistory()
  history.save(780, [0, R, -0.004], 1)
  history.save(830, [0, R, 0.006], 1)
  o.sampled = 800
  const a = pack({
    ...posture(p, 1000),
    t: 1000,
    at: p.pos.toArray(),
    q: p.orientation.toArray(),
    here: true,
    score: 0,
    run: 1,
    caught: 0,
    colour: 1,
  })
  const state = unpack(a, 1000)!,
    old = unpack(a, 1000)!
  history.receive(state, 1)
  history.receive(old, 2)
  assert.equal(state.flight, 1)
  assert.ok(Math.abs(state.support![2]) < 1e-6)
  assert.equal(old.support, undefined)
  assert.deepEqual(state.at, old.at)
})

test('a jump, disconnect, respawn or warp underfoot releases the rider locally', () => {
  for (const lose of [
    (p, o) => {
      o.walkable = false
    },
    p => {
      p.crowd = []
    },
    (p, o) => {
      o.life!++
    },
    (p, o) => {
      o.pos.x += 0.22
    },
  ] as ((p: Player, o: StackBase) => void)[]) {
    const [p, o] = perch(),
      at = p.pos.clone()
    lose(p, o)
    p.update(1 / 60, idle, 0)
    assert.equal(p.onBack, null)
    assert.ok(p.pos.y < at.y && p.pos.y > R && p.pos.distanceTo(at) < 0.004)
    for (let i = 0; i < 12; i++) p.update(1 / 60, idle, 0)
    assert.ok(Math.abs(p.pos.y - R) < 0.0001 && Math.abs(p.pos.x) < 0.001)
  }
})

test('a pounce can launch from the back without moving the recovery point into midair', () => {
  const [p] = perch()
  p.press()
  for (let i = 0; i < 15; i++) {
    p.plan(ahead, 0, null)
    p.update(0.01, idle, 0)
  }
  p.release()
  p.update(0.004, idle, 0)
  assert.ok(p.launch.y > 0.009 && p.safe.y < 0.006 && p.leaping)
  assert.equal(p.backStep, 0)
  assert.equal(p.onBack, null)
  p.reset()
  assert.equal(p.carried.length(), 0)
})

test('low shelves and thin dividers block an otherwise valid step', () => {
  for (const barrier of [
    floor.clone().translate(0, 0.018, 0),
    new T.PlaneGeometry(2, 2).translate(0, 0, 0.01).toNonIndexed(),
  ]) {
    const g = new T.BufferGeometry()
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute([...floor.attributes.position.array, ...barrier.attributes.position.array], 3),
    )
    const [p] = pair(new MeshBVH(g))
    for (let i = 0; i < 13; i++) {
      p.update(1 / 60, ahead, 0)
      assert.equal(p.onBack, null)
    }
  }
})

test('both clients see the descent in the existing 16-number ground pose', () => {
  const [p, base] = perch(),
    history = createSupportHistory()
  base.sampled = 800
  history.save(800, base.pos.toArray(), 1)
  function snap(t: number) {
    const a = pack({
      ...posture(p, t),
      t,
      at: p.pos.toArray(),
      q: p.orientation.toArray(),
      here: true,
      score: 0,
      run: 1,
      caught: 0,
      colour: 1,
    })
    assert.equal(a.length, 16)
    const state = unpack(a, t)!
    history.receive(state, 1)
    return state
  }
  const a = snap(1000)
  assert.deepEqual(a.support, base.pos.toArray())
  p.reset()
  p.pos.fromArray(a.at)
  p.pos.y = R
  const b = snap(1050),
    middle = amid(a, b, 1025)
  assert.deepEqual([a.flight, b.flight], [1, 0])
  assert.equal(middle.mode, 'ground')
  assert.ok(Math.abs(middle.at[1] - (R + 0.0055)) < 0.0001)
  assert.ok(Math.abs(middle.flight - 0.5) < 0.01)
})

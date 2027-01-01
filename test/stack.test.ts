import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer} from '../src/player.ts'
import {posture, pack, unpack, amid} from '../src/net/track.ts'
import {createSupportHistory} from '../src/net/support.ts'
import {towers, keyOf, RISE} from '../src/net/tower.ts'
import type {Climber} from '../src/net/tower.ts'
import type {Sample} from '../src/net/track.ts'
import type {StackBase} from '../src/walkover.ts'

const R = 0.0052,
  idle = new T.Vector2(),
  forward = new T.Vector2(0, 1)
const floor = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2).toNonIndexed()
const table = new MeshBVH(floor)
function setup(count: number, bvh = table) {
  const p = createPlayer(bvh, {jump() {}, land() {}, flight() {}})
  p.reset()
  p.pos.set(0, R, 0.04)
  p.forward.set(0, 0, -1)
  const peers = (p.crowd = Array.from({length: count}, (_, i): StackBase & Climber => ({
    id: 2 + i,
    side: -1,
    life: 1,
    pos: new T.Vector3(0, R + i * RISE, 0),
    vel: new T.Vector3(),
    up: new T.Vector3(0, 1, 0),
    forward: new T.Vector3(0, 0, -1),
    walkable: true,
    live: true,
    stackKey: i ? 2 : null,
    stackLevel: i + 1,
    backStep: i ? 1 : 0,
  })))
  const self: Climber = {id: 1, pos: p.pos}
  function tick(input = idle, dt = 1 / 60) {
    Object.assign(self, {
      walkable: p.mode === 'ground',
      stackKey: keyOf(p.stackBase),
      stackLevel: p.stackClaim,
      backStep: p.backStep,
    })
    towers([self, ...peers])
    p.slot = self.slot!
    p.tower = self.tower!
    p.update(dt, input, 0)
  }
  return {p, peers, tick}
}

test('walk up a moving stack, ride through a reversal and jump cleanly at every height', () => {
  for (const hz of [20, 60, 144])
    for (let n = 2; n < 8; n++) {
      const {p, peers, tick} = setup(n)
      for (let i = 0; i < 2 * hz; i++) {
        for (const o of peers) {
          o.vel.z = i < hz ? -0.055 : 0.14
          o.pos.addScaledVector(o.vel, 1 / hz)
        }
        const y = p.pos.y
        tick(i < 0.75 * hz ? forward : idle, 1 / hz)
        assert.ok(Math.abs(p.pos.y - y) <= 0.251 / hz)
        if (i >= hz) assert.equal(p.stackLevel, n + 1, JSON.stringify({n, hz, i, pos: p.pos}))
      }
      assert.equal(p.onBack?.id, n + 1)
      assert.ok(Math.abs(p.pos.z - peers[0].pos.z) < 0.0003)
      assert.ok(Math.abs(p.pos.y - R - n * RISE) < 0.0001)
      p.press()
      for (let i = 0; i < 12; i++) {
        p.plan(forward, 0, null)
        tick()
      }
      p.release()
      tick()
      assert.ok(p.leaping && Math.abs(p.launch.y - n * RISE) < 0.0001 && p.safe.y < 0.006)
      assert.equal(p.departed!.length, n + 1)
      assert.equal(p.stackLevel, 1)
      assert.equal(p.stackBase, null)
    }
})

test('holding forward pauses at the top, then walks off, and a jump interrupts the climb', () => {
  for (const jump of [false, true]) {
    const {p, tick} = setup(7)
    for (let i = 0; i < 60 && !p.onBack; i++) tick(forward)
    assert.equal(p.onBack?.id, 8)
    if (jump) {
      p.press()
      for (let i = 0; i < 7; i++) {
        p.plan(forward, 0, null)
        tick()
      }
      p.release()
      tick()
      assert.ok(p.leaping && p.launch.y > 0 && p.launch.y < RISE * 7)
      assert.equal(p.onBack, null)
    } else {
      for (let i = 0; i < 36; i++) tick(forward)
      assert.equal(p.stackLevel, 8)
      for (let i = 0; i < 90; i++) tick(forward)
      assert.ok(p.pos.z < -0.05 && Math.abs(p.pos.y - R) < 0.0001)
      assert.equal(p.stackLevel, 1)
    }
  }
})

test('close a gap gently, then settle on the table if the base disappears', () => {
  const {p, peers, tick} = setup(7)
  for (let i = 0; i < 60; i++) tick(forward)
  peers.splice(3, 1)
  tick()
  assert.equal(p.stackLevel, 7)
  assert.ok(p.pos.y > R + 6 * RISE && p.pos.y < R + 7 * RISE)
  for (let i = 0; i < 15; i++) tick()
  assert.ok(Math.abs(p.pos.y - R - 6 * RISE) < 0.0001)
  peers.shift()
  tick()
  assert.equal(p.onBack, null)
  assert.ok(p.pos.y > 0.06)
  for (let i = 0; i < 30; i++) tick()
  assert.ok(Math.abs(p.pos.y - R) < 0.0001)
})

test('an occupied eighth place and a low shelf both prevent climbing', () => {
  const g = new T.BufferGeometry(),
    roof = floor.clone().translate(0, 0.06, 0)
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([...floor.attributes.position.array, ...roof.attributes.position.array], 3),
  )
  for (const {p, tick} of [setup(8), setup(7, new MeshBVH(g))]) {
    for (let i = 0; i < 30; i++) {
      tick(forward)
      assert.equal(p.stackLevel, 1)
    }
    assert.ok(p.pos.z > 0.01)
  }
})

test('same-seat races resolve by id in either message order, ambiguous and cyclic bases are ignored', () => {
  const {peers} = setup(9)
  peers[8].stackLevel = 8
  for (const order of [peers, [...peers].reverse()]) {
    towers(order)
    assert.equal(peers[0].tower!.length, 8)
    assert.equal(peers[8].slot, 0)
    assert.equal(peers[7].slot, 7)
  }
  towers([...peers, {...peers[0], id: 502}])
  assert.ok(peers.every(o => !o.tower))
  peers[0].stackKey = 3
  towers(peers)
  assert.ok(peers.every(o => !o.tower))
})

test('playback changes tier and releases the base at the nearest snapshot', () => {
  const a: Sample = {
    t: 0,
    at: [0, R + RISE, 0],
    q: [0, 0, 0, 1],
    mode: 'ground',
    here: true,
    stackKey: 2,
    stackLevel: 2,
    flight: 1,
    crouch: 0,
    ready: 0,
  }
  const b: Sample = {...a, t: 50, stackLevel: 3, at: [0, R + 2 * RISE, 0]}
  assert.equal(amid(a, b, 20).stackLevel, 2)
  assert.equal(amid(a, b, 30).stackLevel, 3)
  const off: Sample = {...b, stackKey: undefined, stackLevel: undefined, flight: 0}
  assert.equal(amid(a, off, 30).stackKey, undefined)
  assert.equal(amid(a, off, 30).flight, 0.4)
})

test('a live stack fits the existing room message and never confuses normal charges with riding', () => {
  const history = createSupportHistory()
  for (const id of [1, 49, 50, 499, 500, 1503])
    for (let level = 2; level <= 8; level++) {
      for (const live of [true, false])
        for (const ready of [0, 0.04, 0.08, 0.12, 0.16]) {
          const pose = posture(
            {
              mode: 'ground',
              stackBase: {id, live},
              stackLevel: level,
              backStep: 0.8,
              ready,
              charging: true,
              landing: 0,
            },
            500,
          )
          const wire = pack({
            ...pose,
            t: 500,
            at: [0, 0.04, 0],
            q: [0, 0, 0, 1],
            here: true,
            score: 0,
            run: 1,
            caught: 0,
            colour: 1,
          })
          assert.equal(wire.length, 16)
          const p = unpack(wire, 500)!
          history.receive(p, 1)
          assert.equal(p.flight, 0.8)
          assert.equal(p.stackKey, live ? id % 500 : undefined)
          assert.equal(p.stackLevel, live ? level : undefined)
        }
    }
})

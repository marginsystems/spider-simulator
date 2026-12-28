import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {createLines, gripAt} from '../src/net/lines.js'
import {pack, unpack, posture, amid, STATE, PRESENT_MS} from '../src/net/track.js'
import {BYTES} from '../src/net/table.js'
import {encode, decode} from '../src/net/tape.js'

const t = 1_800_000_000_000, peer = () => ({here: true, state: {here: true, t, run: 1, level: 3}})
const path = {points: Array.from({length: 48}, (_, i) => new V(-.41 + i / 70, .1 + .02 * Math.sin(i / 15), -.047))}
function packet(line = path, left = 45, run = 1) {
  const out = [], local = createLines(new Map(), e => out.push(e))
  local.show(line, left); local.step(t, run); return out[0]
}

test('a full line fits one event and keeps submillimetre anchors, order, owner and lifetime', () => {
  const e = packet(path, 45, 1e6)
  assert.ok(JSON.stringify(e).length <= BYTES)
  assert.equal(e.k, 'silk')
  assert.equal(e.path.length, 48 * 8)
  const r = peer(), grip = path.points[10]
  r.state.run = 1e6
  r.body = {pose: {run: 1e6, riding: {}}, riding: {grip}}
  const net = createLines(new Map([[2, r]]))
  net.hear(2, e, t + 100)
  const [line] = net.read(t + 250)
  assert.equal(line.local, false)
  assert.equal(line.age, .25)
  assert.equal(line.left, 44.75)
  assert.equal(line.grip, grip)
  line.points.forEach((p, i) => assert.ok(p.distanceTo(path.points[i]) < .0001))
  net.hear(2, {...e, at: t + 2000}, t + 2100)
  assert.equal(net.read(t + 2100)[0], line, 'heartbeats reuse the same strand')
  assert.equal(line.left, 42.9, 'a duplicate cannot renew the lifetime')
})

test('a ride can finish after expiry without advertising a renewed line', () => {
  const out = [], local = createLines(new Map(), e => out.push(e))
  const r = peer(), remote = createLines(new Map([[2, r]]))
  local.show(path, 1); local.step(t, 1)
  remote.hear(2, out[0], t)
  r.state.riding = {t: .65}
  local.show(path, 0); local.step(t + 1001, 1)
  assert.equal(out.length, 1)
  assert.equal(remote.read(t + 1001)[0].left, 0)
  r.state.riding = null
  assert.deepEqual(remote.read(t + 1010), [])
  local.show(null); local.step(t + 1100, 1)
  assert.equal(out[1].path, '')
})

test('the grip tracks the strand in both directions and ignores a distant line', () => {
  const net = createLines(new Map([[2, peer()]]))
  net.hear(2, packet({points: [new V(), new V(.05, 0, 0), new V(.05, 0, .1)]}), t)
  const [line] = net.read(t), up = new V(0, -1, 0), out = new V()
  for (const [distance, fraction, expected] of [[.01, .067, new V(.01, 0, 0)], [.01, .933, new V(.05, 0, .09)]]) {
    const pos = expected.clone().setY(-.007)
    gripAt(out, pos, up, {blend: .7, t: fraction, distance}, line)
    assert.ok(out.distanceTo(expected) < 1e-6)
  }
  const at = new V(.3, 0, .2)
  assert.equal(gripAt(out, at, up, {blend: .5, t: 0, distance: 0}, line).y, .009)
  assert.equal(gripAt(out, at, up, {blend: 1}, null).y, .009)
})

test('join announcements are bounded, retry after pressure and late arrivals see the original age', () => {
  const out = [], local = createLines(new Map(), e => { out.push(e); return out.length > 1 })
  for (let i = 0; i <= 4000; i += 10) {
    local.show(path, 45 - i / 1000)
    if (i >= 1000 && i < 1500) local.greet()
    local.step(t + i, 1)
  }
  assert.deepEqual(out.map(e => e.at - t), [0, 500, 1000, 1500, 3500])
  const net = createLines(new Map([[2, peer()]]))
  net.hear(2, out.at(-1), t + 3600)
  assert.equal(net.read(t + 3600)[0].left, 41.4)
  local.show(null); local.step(t + 4010, 1)
  net.hear(2, out.at(-1), t + 4100)
  net.hear(2, out.at(-2), t + 4100)
  assert.deepEqual(net.read(t + 4100), [], 'a delayed event cannot undo removal')
})

test('death, stale state, departure and a new life retire a line even if its last event was lost', () => {
  for (const change of [{level: 2}, {flat: true}, {beaten: true}, {over: true}, {away: true}, {here: false}, {run: 2}, {t: t - PRESENT_MS}]) {
    const r = peer(), net = createLines(new Map([[1, r]]))
    net.hear(1, packet(), t)
    Object.assign(r.state, change)
    assert.deepEqual(net.read(t), [])
  }
  const rivals = new Map([[1, peer()], [2, peer()]]), net = createLines(rivals)
  net.hear(1, packet(), t); net.hear(2, packet(path, .1), t)
  assert.equal(net.read(t).length, 2)
  assert.equal(net.read(t + 101).length, 1)
  rivals.delete(1)
  assert.deepEqual(net.read(t + 110), [])
  rivals.set(1, peer()); net.hear(1, packet(), t)
  rivals.get(1).state.t += PRESENT_MS
  assert.deepEqual(net.read(t + PRESENT_MS), [], 'a live pose cannot keep a missing line alive')
})

test('rejects bogus paths, bad times, spoofed owners and old lives without replacing a valid line', () => {
  const net = createLines(new Map([[2, peer()], [3, {...peer(), recorded: true}]])), e = packet()
  net.hear(4, e, t); net.hear(3, e, t)
  const bad = [null, ['AAAA'], 'A'.repeat(16), '/'.repeat(384), 'A'.repeat(400), '!'.repeat(16),
    packet({points: [new V(-1, 0, 0), new V(1, 0, 0)]}).path]
  for (const invalid of [...bad.map(path => ({path})), {run: 2}, {left: 45001}, {left: -1}, {at: t + PRESENT_MS}, {at: t - PRESENT_MS}, {at: NaN}]) {
    net.hear(2, {...e, ...invalid}, t)
    assert.deepEqual(net.read(t), [])
  }
  net.hear(2, e, t)
  net.hear(2, {...e, at: t + 1, path: {}}, t + 1)
  assert.equal(net.read(t + 1).length, 1)
  const next = packet({points: [new V(), new V(.1, 0, 0)]})
  net.hear(2, {...next, at: t + 2}, t + 2)
  net.hear(2, e, t + 3)
  assert.equal(net.read(t + 3).length, 1)
  assert.equal(net.read(t + 3)[0].points.length, 2)
  net.reset()
  assert.deepEqual(net.read(t + 3), [])
})

const pose = {t, at: [0, .02, 0], q: [0, 0, 1, 0], here: true, nerve: 2, score: 8300, run: 1, caught: 3, colour: 4, level: 8, bionic: true, shield: true}
test('a reverse rider stays targetable in the old pose format and interpolates grip, blend and stride', () => {
  const ride = (time, riding) => {
    const a = pack({...pose, t: time, ...posture({mode: 'silk', riding})})
    assert.equal(a.length, STATE)
    assert.equal(a[8] & 3, 2, 'old clients see air, never reel')
    assert.ok(a.every(Number.isInteger) && a[9] <= 200 && a[10] <= 100 && a[11] <= 100)
    const p = unpack(a, time)
    assert.equal(p.mode, 'silk')
    assert.equal(p.nerve, 2)
    assert.ok(p.shield && p.bionic && !p.safe)
    assert.deepEqual(p.q, pose.q)
    assert.deepEqual(p.riding, riding)
    return p
  }
  const a = ride(t, {t: .8, distance: .121, blend: .5})
  const b = ride(t + 66, {t: .7, distance: .153, blend: 1})
  assert.deepEqual(amid(a, b, t + 33).riding, {t: .75, distance: .137, blend: .75})
  ride(t + 132, {t: 0, distance: .8, blend: 0})
  const air = unpack(pack({...pose, mode: 'air', flight: .8, ready: 0, crouch: .3}), t)
  assert.equal(air.mode, 'air')
  assert.equal(air.riding, undefined)
})

test('the recording format replays an upside-down rider as a regular airborne spider', () => {
  const steps = Array.from({length: 22}, (_, i) => {
    const reverse = i >= 11
    const riding = {reverse, t: reverse ? (21 - i) / 10 : i / 10}
    return {...pose, ...posture({mode: 'silk', riding, airTime: 0}), t: i * 1000}
  })
  const catches = [1, 2, 3].map(i => ({t: i * 1000, points: 100, sits: true, home: pose.at, up: [0, 1, 0], from: pose.at, arch: 0, dur: 500, trip: 1}))
  const result = decode(encode({id: 11, steps, catches}))
  assert.ok(result.steps.every(p => p.mode === 'air' && p.q[2] > .99))
  result.steps.forEach((p, i) => assert.equal(p.flight, (i % 11) / 10))
})

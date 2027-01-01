import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V, Quaternion, Matrix4} from 'three'
import {createLines, along, riderLine} from '../src/net/lines.ts'
import {createSeat} from '../src/net/seat.ts'
import {createSpider} from '../src/spider.ts'
import {pack, unpack, posture, amid, createTrack, STATE, PRESENT_MS} from '../src/net/track.ts'
import {BYTES} from '../src/net/table.ts'
import {encode, decode} from '../src/net/tape.ts'
import type {LineOwner} from '../src/net/lines.ts'
import type {HungPose} from '../src/net/seat.ts'
import type {Catch} from '../src/net/tape.ts'
import type {Body, Point, Riding, Turn} from '../src/net/track.ts'
import type {GameEvent, PackedPose, SilkEvent} from '../src/net/wire.ts'

interface Owner extends LineOwner {
  state: NonNullable<LineOwner['state']>
}

const t = 1_800_000_000_000,
  peer = (): Owner => ({here: true, state: {here: true, t, run: 1, level: 3}})
const path = {points: Array.from({length: 48}, (_, i) => new V(-0.41 + i / 70, 0.1 + 0.02 * Math.sin(i / 15), -0.047))}
function packet(line = path, left = 45, run = 1) {
  const out: SilkEvent[] = [],
    local = createLines(new Map(), e => out.push(e))
  local.show(line, left)
  local.step(t, run)
  return out[0]
}

test('a full line fits one event and keeps submillimetre anchors, order, owner and lifetime', () => {
  const e = packet(path, 45, 1e6)
  assert.ok(JSON.stringify(e).length <= BYTES)
  assert.equal(e.k, 'silk')
  assert.equal(e.path.length, 48 * 8)
  const r = peer(),
    grip = path.points[10]
  r.state.run = 1e6
  r.body = {pose: {run: 1e6, riding: {}}, riding: {grip}}
  const net = createLines(new Map([[2, r]]))
  net.hear(2, e, t + 100)
  const [line] = net.read(t + 250)
  assert.equal(line.local, false)
  assert.equal(line.age, 0.25)
  assert.equal(line.left, 44.75)
  assert.equal(line.grip, grip)
  line.points.forEach((p, i) => assert.ok(p.distanceTo(path.points[i]) < 0.0001))
  net.hear(2, {...e, at: t + 2000}, t + 2100)
  assert.equal(net.read(t + 2100)[0], line, 'heartbeats reuse the same strand')
  assert.equal(line.left, 42.9, 'a duplicate cannot renew the lifetime')
})

test('a ride can finish after expiry without advertising a renewed line', () => {
  const out: SilkEvent[] = [],
    local = createLines(new Map(), e => out.push(e))
  const r = peer(),
    remote = createLines(new Map([[2, r]]))
  local.show(path, 1)
  local.step(t, 1)
  remote.hear(2, out[0], t)
  r.state.riding = {t: 0.65}
  local.show(path, 0)
  local.step(t + 1001, 1)
  assert.equal(out.length, 1)
  assert.equal(remote.read(t + 1001)[0].left, 0)
  r.state.riding = null
  assert.deepEqual(remote.read(t + 1010), [])
  local.show(null)
  local.step(t + 1100, 1)
  assert.equal(out[1].path, '')
})

test('the place on the strand is found in both directions, near the middle and past the knots', () => {
  const net = createLines(new Map([[2, peer()]]))
  net.hear(
    2,
    packet({
      points: Array.from({length: 31}, (_, i) => new V(Math.min(0.05, i * 0.005), 0, Math.max(0, i * 0.005 - 0.05))),
    }),
    t,
  )
  const [{sway}] = net.read(t),
    hold = new V(),
    at = (a: number, off = 0) => sway.rest(a, hold).add(new V(0, off, 0))
  for (const a of [0.004, 0.03, 0.07, 0.074, 0.0755, 0.08, 0.12, 0.147])
    for (const old of [false, true]) {
      const ride = {distance: Math.round((old ? 0.15 - a : a) * 1000) / 1000, t: Math.round((a / 0.15) * 100) / 100},
        got = along(sway, ride, at(a, -0.004))
      assert.ok(Math.abs(got - a) < 0.0013, `${a} ${old} ${got}`)
    }
  assert.ok(Math.abs(along(sway, {distance: 0, t: 0}, new V(-0.008, 0.002, 0)) + 0.008) < 1e-6)
  assert.ok(Math.abs(along(sway, {distance: 0.15, t: 1}, new V(0.05, 0.002, 0.106)) - 0.156) < 1e-6)
})

test('join announcements are bounded, retry after pressure and late arrivals see the original age', () => {
  const out: SilkEvent[] = [],
    local = createLines(new Map(), e => {
      out.push(e)
      return out.length > 1
    })
  for (let i = 0; i <= 4000; i += 10) {
    local.show(path, 45 - i / 1000)
    if (i >= 1000 && i < 1500) local.greet()
    local.step(t + i, 1)
  }
  assert.deepEqual(
    out.map(e => e.at - t),
    [0, 500, 1000, 1500, 3500],
  )
  const net = createLines(new Map([[2, peer()]]))
  net.hear(2, out.at(-1)!, t + 3600)
  assert.equal(net.read(t + 3600)[0].left, 41.4)
  local.show(null)
  local.step(t + 4010, 1)
  net.hear(2, out.at(-1)!, t + 4100)
  net.hear(2, out.at(-2)!, t + 4100)
  assert.deepEqual(net.read(t + 4100), [], 'a delayed event cannot undo removal')
})

test('death, stale state, departure and a new life retire a line even if its last event was lost', () => {
  for (const change of [
    {level: 2},
    {flat: true},
    {beaten: true},
    {over: true},
    {away: true},
    {here: false},
    {run: 2},
    {t: t - PRESENT_MS},
  ]) {
    const r = peer(),
      net = createLines(new Map([[1, r]]))
    net.hear(1, packet(), t)
    Object.assign(r.state, change)
    assert.deepEqual(net.read(t), [])
  }
  const rivals = new Map([
      [1, peer()],
      [2, peer()],
    ]),
    net = createLines(rivals)
  net.hear(1, packet(), t)
  net.hear(2, packet(path, 0.1), t)
  assert.equal(net.read(t).length, 2)
  assert.equal(net.read(t + 101).length, 1)
  rivals.delete(1)
  assert.deepEqual(net.read(t + 110), [])
  rivals.set(1, peer())
  net.hear(1, packet(), t)
  rivals.get(1)!.state.t += PRESENT_MS
  assert.deepEqual(net.read(t + PRESENT_MS), [], 'a live pose cannot keep a missing line alive')
})

test('rejects bogus paths, bad times, spoofed owners and old lives without replacing a valid line', () => {
  const net = createLines(
      new Map([
        [2, peer()],
        [3, {...peer(), recorded: true}],
      ]),
    ),
    e = packet()
  net.hear(4, e, t)
  net.hear(3, e, t)
  const bad = [
    null,
    ['AAAA'],
    'A'.repeat(16),
    '/'.repeat(384),
    'A'.repeat(400),
    '!'.repeat(16),
    packet({points: [new V(-1, 0, 0), new V(1, 0, 0)]}).path,
  ]
  for (const invalid of [
    ...bad.map(path => ({path})),
    {run: 2},
    {left: 45001},
    {left: -1},
    {at: t + PRESENT_MS},
    {at: t - PRESENT_MS},
    {at: NaN},
  ]) {
    net.hear(2, {...e, ...invalid} as GameEvent, t)
    assert.deepEqual(net.read(t), [])
  }
  net.hear(2, e, t)
  net.hear(2, {...e, at: t + 1, path: {}} as GameEvent, t + 1)
  assert.equal(net.read(t + 1).length, 1)
  const next = packet({points: [new V(), new V(0.1, 0, 0)]})
  net.hear(2, {...next, at: t + 2}, t + 2)
  net.hear(2, e, t + 3)
  assert.equal(net.read(t + 3).length, 1)
  assert.equal(net.read(t + 3)[0].points.length, 2)
  net.reset()
  assert.deepEqual(net.read(t + 3), [])
})

const pose = {
  t,
  at: [0, 0.02, 0] as Point,
  q: [0, 0, 1, 0] as Turn,
  here: true,
  nerve: 2,
  score: 8300,
  run: 1,
  caught: 3,
  colour: 4,
  level: 8,
  bionic: true,
  shield: true,
}
function v123(a: PackedPose) {
  const [, , , , , , , , flags, flight, , ready] = a,
    crouch = a[10],
    mode = ['ground', 'push', 'air', 'reel'][flags & 3]
  if ((flags & 3) !== 2 || ready < 1 || ready > 100) return {mode}
  return {
    mode: 'silk',
    riding: {
      distance: (4 * Math.min(200, Math.max(0, flight)) + ((ready - 1) & 3)) / 1000,
      t: Math.min(1, Math.max(0, crouch / 100)),
      blend: ((ready - 1) >> 2) / 24,
    },
  }
}
test('a rider stays targetable in the old pose format, whatever it does on the silk', () => {
  const ride = (time: number, riding: Partial<Riding>, more: Partial<Body> = {}) => {
    const a = pack({...pose, t: time, ...posture({mode: 'silk', riding, ...more})})
    assert.equal(a.length, STATE)
    assert.equal(a[8] & 3, 2, 'old clients see air, never reel')
    assert.ok(a.every(Number.isInteger) && a[9] <= 200 && a[10] <= 100 && a[11] <= 100)
    const p = unpack(a, time)!,
      {charge = 0, ...rest} = riding
    assert.deepEqual(v123(a), {mode: 'silk', riding: rest})
    assert.equal(p.mode, 'silk')
    assert.equal(p.nerve, 2)
    assert.ok(p.shield && p.bionic && !p.safe && !p.threat)
    assert.deepEqual(p.q, pose.q)
    assert.deepEqual(p.riding, {...rest, charge: charge > 0.05 ? 1 : 0})
    return p
  }
  const a = ride(t, {t: 0.8, distance: 0.121, blend: 0.5})
  const b = ride(t + 66, {t: 0.7, distance: 0.153, blend: 1})
  assert.deepEqual(amid(a, b, t + 33).riding, {t: 0.75, distance: 0.137, blend: 0.75, charge: 0, leaving: false})
  ride(t + 132, {t: 0, distance: 0.8, blend: 0})
  ride(t + 132, {t: 0.5, distance: 0.2, blend: 1, charge: 0.8}, {charging: true, ready: 0.3})
  const air = unpack(pack({...pose, mode: 'air', flight: 0.8, ready: 0, crouch: 0.3, reach: true}), t)!
  assert.equal(air.mode, 'air')
  assert.equal(air.riding, undefined)
  assert.ok(air.reach && !air.threat)
  const before = amid(air, {...b, t: t + 66}, t + 33)
  assert.equal(before.riding, undefined)
  assert.equal(before.soon, 0.5)
  assert.equal(before.mode, 'air')
  const after = amid(b, {...air, t: t + 132}, t + 99)
  assert.ok(after.riding!.leaving && after.riding!.distance === 0.153)
})

test('another player sees the claws hold the strand while it is climbed, hung from, turned round on and left, also over a bad connection', () => {
  const long = {points: Array.from({length: 40}, (_, i) => new V(0, 0.6 - i * 0.008, i * 0.012))},
    bend = (a: number) => (0.05 * a * (0.56 - a)) / 0.56
  for (const [late, lost, seed] of [
    [40, 0, 1],
    [140, 0.2, 5],
  ]) {
    let dice = seed
    const random = () => (dice = (dice * 16807) % 2147483647) / 2147483647,
      r = peer(),
      net = createLines(new Map([[2, r]]))
    net.hear(2, packet(long), t)
    const {sway} = r.silk!,
      {length} = sway
    const u = sway.along(0.2, new V()),
      up = new V(0, -1, 0).addScaledVector(u, u.y).normalize(),
      q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new V().crossVectors(up, u), up, u))
    const spider = createSpider({density: 0}),
      {root, gait} = spider,
      seat = createSeat(),
      track = createTrack(),
      wait: [at: number, pose: PackedPose][] = [],
      hold = new V(),
      tip = new V(),
      ghost = {pos: root.position, up, forward: u}
    let a = 0.06,
      seen = 0,
      held = 0,
      worst = 0,
      off = 0,
      bent = 0,
      let_go = 0
    for (let i = 0; i < 420; i++) {
      const now = t + (i * 1000) / 60,
        speed = i < 90 ? 0.19 : i < 150 ? 0 : i < 190 ? -0.19 : i < 260 ? 0.19 : 0,
        gone = i > 380
      a += speed / 60
      const body = sway
        .rest(a, new V())
        .add(new V(0, -bend(a), 0))
        .addScaledVector(up, 0.009)
      if (gone) body.addScaledVector(up, (i - 380) * 0.02)
      if (i % 4 === 0 && random() >= lost)
        wait.push([
          now + 20 + random() * late,
          pack({
            ...pose,
            t: now,
            at: body.toArray(),
            q: q.toArray(),
            ...posture(
              gone
                ? {mode: 'air', airTime: 0.1, flight: 0.5, landing: 0}
                : {mode: 'silk', riding: {t: a / length, distance: a, blend: 1}},
            ),
          }),
        ])
      while (wait.length && wait[0][0] <= now) track.push(unpack(wait.shift()![1], now)!, now)
      const p = track.at(now)
      if (!p) continue
      root.position.fromArray(p.at)
      root.quaternion.fromArray(p.q)
      root.updateMatrixWorld(true)
      if (!seen++) spider.plant(p => p)
      sway.step(1 / 60)
      const riding = seat.ride(1 / 60, p, sway, ghost)
      spider.update(1 / 60, {
        riding,
        grounded: false,
        velocity: new V(...p.vel),
        surface: (p, out) => out.copy(p).setY(0),
        sparing: true,
      })
      root.updateMatrixWorld(true)
      if (!riding) {
        let_go++
        continue
      }
      if (seen < 25) continue
      const grip = hold.copy(root.position).addScaledVector(up, -0.009)
      off = Math.max(off, sway.at(riding.at, tip).distanceTo(grip))
      bent = Math.max(bent, sway.rest(riding.at, tip).distanceTo(grip))
      for (const f of gait.feet)
        if (f.on && f.k >= 1) {
          held++
          worst = Math.max(
            worst,
            tip.set(0, f.leg.bone[2], 0).applyMatrix4(f.leg.bones[2].matrixWorld).distanceTo(sway.at(f.a, hold)),
          )
        }
    }
    assert.ok(held / seen > 4.5, 'most claws hold: ' + held / seen)
    assert.ok(worst < 0.0045, 'and stay on their hold: ' + worst)
    assert.ok(bent > 0.005 && off < 0.0035, `the silk bends to the body: ${bent} ${off}`)
    assert.ok(let_go > 5 && !sway.loaded, 'and springs back')
  }
})

test('a rider whose line has not arrived holds on to something, and one in the air reaches for its line', () => {
  const seat = createSeat(),
    body = {pos: new V(0, 0.3, 0), up: new V(0, -1, 0), forward: new V(0, 0, 1)},
    p: HungPose = {mode: 'silk', vel: [0, 0, 0.1], riding: {t: 0.3, distance: 0.1, blend: 1, charge: 0, leaving: false}}
  let ride = seat.ride(0.016, p, null, body)!
  const was = ride.at
  assert.ok(ride.grip.distanceTo(new V(0, 0.309, 0)) < 1e-9)
  const claw = ride.line.at(was + 0.01, new V())
  body.pos.z += 0.004
  ride = seat.ride(0.016, p, null, body)!
  assert.ok(
    Math.abs(ride.at - was - 0.004) < 1e-9 && ride.line.at(was + 0.01, new V()).distanceTo(claw) < 1e-9,
    'its claws stay where they are',
  )
  const net = createLines(new Map([[2, peer()]]))
  net.hear(2, packet(), t)
  const [{sway}] = net.read(t),
    air: HungPose = {mode: 'air', reach: true, soon: 0, vel: [0, 0, 0]}
  assert.equal(seat.ride(0.016, air, sway, body), null)
  assert.equal(seat.feel(0.1, air, sway, {pos: new V(0, 0.6, 0)}), null)
  assert.ok(seat.feel(0.1, air, sway, {pos: sway.rest(0.3, new V()).add(new V(0, 0.03, 0))})!.k > 0.5)
  delete air.soon
  assert.ok(createSeat().feel(0.1, air, sway, {pos: sway.rest(0.3, new V()).add(new V(0, 0.03, 0))})!.k > 0.5)
})

test('a line that arrives while its owner already hangs on it does not make the rider rush', () => {
  const seat = createSeat(),
    net = createLines(new Map([[2, peer()]]))
  net.hear(2, packet(), t)
  const [{sway}] = net.read(t),
    half = sway.length / 2
  const body = {pos: sway.rest(half, new V()).add(new V(0, -0.009, 0)), up: new V(0, -1, 0), forward: new V(1, 0, 0)},
    p: HungPose = {mode: 'silk', vel: [0, 0, 0], riding: {t: 0.5, distance: half, blend: 1, charge: 0, leaving: false}}
  for (let i = 0; i < 5; i++) seat.ride(1 / 60, p, null, body)
  for (let i = 0; i < 5; i++) {
    const ride = seat.ride(1 / 60, p, sway, body)!
    assert.ok(Math.abs(ride.at - half) < 0.01)
    assert.ok(ride.zip < 1e-6, 'it slides: ' + ride.zip)
  }
})

test('the recording format replays an upside-down rider as a regular airborne spider, however long it hangs there', () => {
  const steps = Array.from({length: 22}, (_, i) => ({
    ...pose,
    ...posture({mode: 'silk', riding: {t: i / 21}, airTime: 0}),
    t: i * 1000,
  }))
  const catches = [1, 2, 3].map((i): Omit<Catch, 'fled'> => ({
    t: i * 1000,
    points: 100,
    sits: true,
    home: pose.at,
    up: [0, 1, 0],
    from: pose.at,
    arch: 0,
    dur: 500,
    trip: 1,
  }))
  const result = decode(encode({id: 11, steps, catches}))!
  assert.ok(result.steps.every(p => p.mode === 'air' && p.q[2] > 0.99 && p.flight === 0.4 && !p.ready && !p.crouch))
})

test('a spectator can match a visitor to another player’s strand at a crossing', () => {
  const a = peer(),
    b = peer(),
    net = createLines(
      new Map([
        [2, a],
        [3, b],
      ]),
    )
  net.hear(2, packet({points: [new V(-0.1, 0.1, 0), new V(0.1, 0.1, 0)]}), t)
  net.hear(3, packet({points: [new V(0, 0.1, -0.3), new V(0, 0.1, 0.3)]}), t)
  const lines = net.read(t)
  const body = {pos: new V(0, 0.091, 0), up: new V(0, -1, 0)}
  const p = {riding: {t: 0.5, distance: 0.3}}
  assert.equal(riderLine(lines, p, body, a.silk!.sway), b.silk!.sway)
  assert.equal(riderLine([a.silk!], p, body), null)
  body.pos.y += 0.2
  assert.equal(riderLine(lines, p, body), null)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {createSway, DRAWN} from '../src/sway.ts'
import type {Sway} from '../src/sway.ts'
import {createSeat} from '../src/net/seat.ts'
import type {Carrier, HungPose, Seat} from '../src/net/seat.ts'
import type {Riding} from '../src/net/track.ts'
import {HANG} from '../src/line-path.ts'

const length = 0.48
function strand() {
  const size = [0, 0.16, 0.32, length]
  return createSway({points: size.map(x => new V(x, 0.3, 0)), size, length})
}
function ride(seat: Seat, line: Sway | null, a: number, y: number, extra: Partial<Riding> = {}) {
  const body = {pos: new V(a, 0.3 - HANG + y, 0), up: new V(0, -1, 0), forward: new V(1, 0, 0)}
  const p: HungPose = {mode: 'silk', vel: [0, 0.3, 0], riding: {distance: a, t: a / length, blend: 1, ...extra}}
  return seat.ride(0.4, p, line, body)
}

test('one strand bends under the player and two rivals, then stays pinned as each lets go', () => {
  const line = strand(),
    first = createSeat(),
    second = createSeat(),
    local = new V(0, -0.012, 0.002),
    out = new V()
  ride(first, line, 0.22, -0.008)
  line.bear(0.1, local)
  ride(second, line, 0.36, -0.019)
  const pinned = () => {
    assert.ok(line.give(0.1, out).distanceTo(local) < 1e-9)
    assert.ok(Math.abs(line.give(0.36, out).y + 0.019) < 0.00001)
  }
  pinned()
  assert.ok(Math.abs(line.give(0.22, out).y + 0.008) < 0.00001)
  const drawn = line.drawn()
  assert.equal(drawn.length, DRAWN)
  assert.ok(drawn[0].distanceTo(line.points[0]) < 1e-8)
  assert.ok(drawn.at(-1)!.distanceTo(line.points.at(-1)!) < 1e-8)
  for (const a of [0.1, 0.22, 0.36]) assert.ok(drawn.some(p => p.distanceTo(line.at(a, out)) < 0.0035))
  first.clear()
  assert.ok(line.loaded && line.ringing)
  for (let i = 0; i < 30; i++) {
    pinned()
    line.step(1 / 60)
  }
  line.free(new V(0, -0.2, 0))
  const version = line.version
  line.free()
  first.clear()
  assert.equal(line.version, version)
  assert.ok(line.loaded)
  assert.ok(Math.abs(line.give(0.36, out).y + 0.019) < 1e-8)
  second.clear()
  assert.equal(line.loaded, false)
  line.step(5)
  assert.equal(line.drawn(), line.points)
})

test('a rider crossing the local grip cannot pull the strand out of the local claws', () => {
  const line = strand(),
    seat = createSeat(),
    local = new V(0, -0.012, 0),
    out = new V()
  line.bear(0.23, local)
  for (const a of [0.225, 0.229, 0.23, 0.231, 0.235]) {
    ride(seat, line, a, 0.012)
    assert.ok(line.give(0.23, out).distanceTo(local) < 1e-9)
    assert.ok(line.give(0.231, out).distanceTo(local) < 0.00015)
    for (const p of line.drawn()) assert.ok(Number.isFinite(p.lengthSq()))
  }
  seat.clear()
  assert.ok(line.loaded)
  line.free()
  assert.equal(line.loaded, false)
})

test('remote seats release only their own grip on switching lines, leaping, walking off or losing the line', () => {
  const a = strand(),
    b = strand(),
    one = createSeat(),
    two = createSeat()
  ride(one, a, 0.1, -0.01)
  ride(two, a, 0.3, -0.015)
  ride(one, b, 0.1, -0.01)
  assert.ok(a.loaded && b.loaded)
  ride(two, a, 0.3, -0.015, {blend: 0})
  assert.equal(a.loaded, false)
  ride(two, b, 0.33, -0.012)
  assert.equal(ride(one, b, 0.1, 0.01, {leaving: true}), null)
  assert.ok(b.loaded && b.ringing)
  ride(two, null, 0.33, -0.012)
  assert.equal(b.loaded, false)
  assert.ok(ride(one, b, 0.16, -0.013), 'can catch again even if the airborne frame was skipped')
  assert.ok(b.loaded)
  one.clear()
  assert.equal(b.loaded, false)
  ride(two, a, 0.1, -0.012)
  assert.equal(two.ride(0.02, {mode: 'air', vel: [0, 0.1, 0]}, a, {} as Carrier), null)
  assert.equal(a.loaded, false)
})

test('a falling spider can catch the visible bow outside reach of the resting silk', () => {
  const line = strand(),
    a = new V(0.24, 0.27, -0.01),
    b = new V(0.24, 0.27, 0.01)
  line.bear(0.24, new V(0, -0.03, 0), 'visitor')
  assert.ok(line.near(a, b).d > 0.024)
  const {a: distance, d} = line.reach(a, b)
  assert.ok(Math.abs(distance - 0.24) < 0.001 && d < 0.001)
  line.bear(0.24, new V(0, -0.002, 0), 'visitor')
  assert.ok(line.reach(a, b).d > 0.024)
})

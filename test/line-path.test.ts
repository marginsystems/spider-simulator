import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {shape} from '../tools/table.ts'
import {createPlayer} from '../src/player.ts'
import type {Mode, Player} from '../src/player.ts'
import {weavePath} from '../src/line-path.ts'
import type {SilkPath} from '../src/line-path.ts'
import {GRAB} from '../src/silk-ride.ts'
import {sighted} from '../src/hunt.ts'
import {dip} from '../src/view.ts'

const V = T.Vector3,
  idle = new T.Vector2(),
  ahead = new T.Vector2(0, 1),
  back = new T.Vector2(0, -1),
  up = new V(0, 1, 0)
const plane = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2))
const geometry = new T.BufferGeometry()
geometry.setAttribute('position', new T.BufferAttribute(await shape(), 3))
const kitchen = new MeshBVH(geometry)

type Happened = (string | SilkPath | null)[]
type Woven = {p: Player; events: Happened; path: SilkPath}

function spider(bvh = plane) {
  const events: Happened = []
  const p = createPlayer(bvh, {
    jump() {
      events.push('jump')
    },
    land() {
      events.push('land')
    },
    caught() {
      events.push('caught')
    },
    woven(path) {
      p.line = path
      events.push(path)
    },
  })
  p.reset()
  return {p, events}
}

function jump(p: Player, yaw = 0, interrupt?: (() => void) | null) {
  p.weave = true
  p.press()
  for (let i = 0; i < 36; i++) {
    p.plan(idle, yaw)
    p.update(1 / 60, idle, yaw)
  }
  p.plan(idle, yaw)
  p.release()
  for (let i = 0; i < 100; i++) {
    p.update(1 / 60, idle, yaw)
    if (interrupt && p.mode === 'air') {
      interrupt()
      interrupt = null
    }
    if (p.mode === 'ground') break
  }
  assert.equal(p.mode, 'ground')
  assert.equal(p.weave, false)
}

function clock() {
  const it = spider(kitchen) as Woven,
    {p} = it,
    yaw = (-3 * Math.PI) / 4,
    top = kitchen.raycastFirst(new T.Ray(new V(-0.6, 0.42, -0.21), up.clone().negate()), T.DoubleSide)!
  p.pos.copy(top.point).addScaledVector(top.face!.normal, 0.0052)
  p.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  for (let i = 0; i < 50; i++) p.update(1 / 60, idle, yaw)
  jump(p, yaw)
  it.path = it.events[1] as SilkPath
  return it
}
const still = (p: Player, s: number, input = idle, hz = 60) => {
  for (let i = 0; i < s * hz && p.riding; i++) step(p, 1 / hz, input)
}
function step(p: Player, dt: number, input: T.Vector2) {
  const q = p.orientation.clone(),
    before = p.pos.clone()
  p.update(dt, input, 0)
  assert.ok(q.angleTo(p.orientation) < 22 * dt + 0.02, 'it never snaps round: ' + q.angleTo(p.orientation) / dt)
  assert.ok(
    before.distanceTo(p.pos) < 1.3 * dt + 0.0006,
    'it never jumps to another place: ' + before.distanceTo(p.pos) / dt,
  )
  assert.ok(
    p.pos.distanceTo(p.closest(p.pos, new V())) > 0.0043,
    'clear of solid surfaces: ' + p.pos.distanceTo(p.closest(p.pos, new V())),
  )
}
function travel(p: Player, input: T.Vector2, hz: number) {
  assert.ok(p.ride(p.line))
  assert.equal(p.mode, 'silk')
  let time = 0,
    hanging = 0
  const {length} = p.line!
  while (p.riding && time < 6) {
    step(p, 1 / hz, input)
    time += 1 / hz
    const r = p.riding
    if (!r) break
    assert.ok(
      Math.abs(r.distance - Math.min(length, Math.max(0, r.at))) < 1e-9 && Math.abs(r.t * length - r.distance) < 1e-9,
    )
    if (r.hang === 1 && r.lag.length() < 1e-4) {
      hanging++
      const hands = new V(0, -0.009, 0).applyQuaternion(p.orientation).add(p.pos)
      assert.ok(hands.distanceTo(r.grip) < 0.0012, 'its claws are where the silk is: ' + hands.distanceTo(r.grip))
      assert.ok(r.grip.y > p.pos.y)
    }
  }
  assert.equal(p.mode, 'ground')
  return {time, hanging}
}

test('the clock rim blocks a shortcut but the actual jump supports safe rides in both directions, alike at 30, 60 and 144 Hz', () => {
  const {p, events, path} = clock()
  assert.ok(p.pos.y < 0.006)
  assert.equal(events.at(-1), 'land')
  assert.ok(path && path.points.length <= 48 && path.length < 0.8)
  assert.equal(p.open(path.points[0], path.points.at(-1)!), false, 'a taut line would go through the rim')
  for (let i = 1; i < path.points.length; i++) assert.ok(p.open(path.points[i - 1], path.points[i]))
  const seen: number[][] = []
  for (const hz of [30, 60, 144]) {
    const climb = travel(p, ahead, hz)
    assert.ok(p.pos.y > 0.3, 'up is up')
    for (let i = 0; i < 40; i++) p.update(1 / 60, idle, 0)
    const slide = travel(p, back, hz)
    assert.ok(p.pos.y < 0.02)
    for (let i = 0; i < 40; i++) p.update(1 / 60, idle, 0)
    assert.ok(climb.hanging > 20 && slide.hanging > 10)
    assert.ok(
      climb.time > 2.6 && climb.time < 3.7 && slide.time > 1.4 && slide.time < 2.6,
      `${climb.time} ${slide.time}`,
    )
    seen.push([climb.time, slide.time])
  }
  for (const n of [0, 1]) assert.ok(Math.max(...seen.map(s => s[n])) - Math.min(...seen.map(s => s[n])) < 0.12)
  assert.equal(events.length, 3, 'riding cannot award extra jump landings')
})

test('it stops wherever the keys are let go, hangs there, turns back at once, and the strand stays in its claws', () => {
  const {p} = clock()
  assert.ok(p.ride(p.line))
  still(p, 1.4, ahead)
  const at = p.riding!.at,
    high = p.pos.y
  still(p, 0.4)
  const rest = p.riding!.at
  assert.ok(Math.abs(rest - at) < 0.012, 'it stops within a body length')
  still(p, 8)
  assert.ok(
    Math.abs(p.riding!.at - rest) < 1e-4 && Math.abs(p.pos.y - high) < 0.02 && p.vel.length() < 0.02,
    'and stays',
  )
  still(p, 0.3, back)
  assert.ok(p.pos.y < high - 0.012, 'down')
  still(p, 0.5, ahead)
  assert.ok(p.riding!.v * p.line!.rise > 0, 'and up again')
  for (let i = 0; i < 24; i++) still(p, 0.08, i % 2 ? ahead : back)
  assert.equal(p.mode, 'silk')
})

test('flat silk is ridden along the view, from either knot', () => {
  const {p} = spider()
  jump(p, 0.57)
  const {points} = p.line!
  for (const hz of [30, 60, 144])
    for (const end of [1, 0]) {
      const from = end ? points.at(-1)! : points[0],
        to = end ? points[0] : points.at(-1)!,
        yaw = Math.atan2(from.x - to.x, from.z - to.z)
      assert.ok(p.ride(p.line))
      let time = 0
      while (p.riding && time < 4) {
        p.update(1 / hz, ahead, yaw)
        time += 1 / hz
      }
      assert.equal(p.mode, 'ground')
      assert.ok(p.pos.distanceTo(to) < p.pos.distanceTo(from))
      for (let i = 0; i < 40; i++) p.update(1 / 60, idle, 0)
    }
})

test('it leaps from anywhere on the silk, where the view aims, also straight down at somebody', () => {
  for (const [climbs, tilt] of [
    [1.2, 0.2],
    [1.8, 1.2],
    [0.9, -0.3],
    [2.2, 0.7],
  ]) {
    const {p} = clock()
    assert.ok(p.ride(p.line))
    still(p, climbs, ahead)
    still(p, 0.5)
    const high = p.pos.clone()
    p.press()
    assert.ok(p.charging)
    for (let i = 0; i < 40; i++) {
      p.plan(idle, 1, null, tilt)
      step(p, 1 / 60, ahead)
    }
    assert.equal(p.mode, 'silk', 'it waits for as long as it likes')
    assert.ok(p.pos.distanceTo(high) < 0.02, 'the keys do not climb while it aims')
    const aim = p.leap.clone().normalize()
    p.release()
    let n = 0
    while (p.mode === 'silk' && n++ < 30) step(p, 1 / 144, idle)
    assert.equal(p.mode, 'air')
    assert.ok(p.vel.clone().normalize().dot(aim) > 0.99)
    if (tilt > 1) assert.ok(aim.y < -0.8, 'down')
    assert.ok(p.leaping)
    for (let i = 0; i < 120 && p.mode === 'air'; i++) p.update(1 / 60, idle, 1)
    assert.equal(p.mode, 'ground')
  }
})

test('holding the key in the air catches the strand anywhere, however fast it falls and at any frame rate', () => {
  const {p} = clock(),
    {sway, length} = p.line!
  let tried = 0
  for (const hz of [30, 60, 144])
    for (const v of [0.5, 1.5, 3, 4.5])
      for (const part of [0.25, 0.5, 0.75])
        for (const miss of [0, 0.012, 0.02]) {
          const at = sway.rest(length * part, new V()),
            u = sway.along(length * part, new V()),
            side = new V().crossVectors(u, up).normalize()
          p.reset()
          p.mode = 'air'
          p.airTime = 0.3
          p.pos.copy(at).addScaledVector(side, miss)
          p.pos.y += 0.05
          if (!p.open(at, p.pos)) continue
          p.vel.set(0, -v, 0)
          p.flight = 1
          p.reach(true)
          let n = 0
          tried++
          while (p.mode === 'air' && n++ < hz) p.update(1 / hz, idle, 0)
          assert.equal(p.mode, 'silk', `${hz} Hz, ${v} m/s, ${miss} m aside`)
          assert.ok(Math.abs(p.riding!.at - length * part) < 0.03)
          for (let i = 0; i < hz; i++) step(p, 1 / hz, idle)
          assert.ok(p.riding && p.vel.length() < 0.12, 'the silk takes the fall')
        }
  assert.ok(tried > 90)
  const fall = (rise: number, v: number) => {
    p.reset()
    p.mode = 'air'
    p.airTime = 0.3
    sway.rest(length / 2, p.pos).y += rise
    p.vel.set(0, v, 0)
    p.flight = 1
  }
  fall(GRAB * 2.2, 0.2)
  p.reach(true)
  p.update(1 / 60, idle, 0)
  assert.equal(p.mode, 'air', 'not from further than its legs reach')
  fall(0.03, -1)
  for (let i = 0; i < 60; i++) {
    p.update(1 / 60, idle, 0)
    assert.notEqual(p.mode, 'silk', 'nor without being asked')
  }
})

test('off the silk it is free: the leap does not stick to the strand, a new press catches it again', () => {
  const {p, events} = clock()
  assert.ok(p.ride(p.line))
  still(p, 1.5, ahead)
  still(p, 0.4)
  p.press()
  for (let i = 0; i < 40; i++) {
    p.plan(idle, 0, null, -0.9)
    p.update(1 / 60, idle, 0)
  }
  p.reach(true)
  p.release()
  while (p.mode === 'silk') p.update(1 / 144, idle, 0)
  assert.equal(p.grab, 0, 'the held key is spent')
  for (let i = 0; i < 8; i++) {
    p.update(1 / 144, idle, 0)
    assert.equal(p.mode, 'air')
  }
  p.line!.sway.rest(p.line!.length * 0.5, p.pos).y += 0.03
  p.vel.set(0, -0.6, 0)
  p.reach(true)
  for (let i = 0; i < 40 && p.mode === 'air'; i++) p.update(1 / 144, idle, 0)
  assert.equal(p.mode, 'silk')
  assert.ok(events.includes('caught'))
})

test('a press during the push of a leap does not wind up a second one', () => {
  const {p} = clock()
  assert.ok(p.ride(p.line))
  still(p, 1.5, ahead)
  still(p, 0.4)
  p.press()
  for (let i = 0; i < 40; i++) {
    p.plan(idle, 0, null, -0.9)
    p.update(1 / 60, idle, 0)
  }
  p.release()
  let n = 0
  while (!p.leaping && n++ < 30) p.update(1 / 240, idle, 0)
  assert.equal(p.mode, 'silk')
  assert.ok(p.leaping)
  p.press()
  p.release()
  assert.ok(!p.charging && !p.fire)
  n = 0
  while ((p.mode as Mode) !== 'ground' && n++ < 2000) p.update(1 / 240, idle, 0)
  for (let i = 0; i < 60; i++) {
    p.update(1 / 60, idle, 0)
    assert.equal(p.mode, 'ground', 'it stays where it landed')
  }
})

test('what it can leap at from the silk is what is in the middle of the view, from outside and through its eyes', () => {
  const far = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2).translate(0, -2, 0)),
    pos = new V(0, 0.3, 0)
  for (const pitch of [-0.3, 0.2, 0.7, 1.1])
    for (const first of [0, 1]) {
      const down = dip(pitch, first),
        fly = (a: number) => ({
          alive: true,
          trip: 1,
          pos: new V(0, -Math.sin(a), -Math.cos(a)).multiplyScalar(0.07).add(pos),
        })
      if (first) assert.ok(new V(0, -Math.sin(Math.max(-0.6, pitch - 0.2)), -1).angleTo(fly(down).pos.sub(pos)) < 1e-6)
      const middle = fly(down),
        beside = fly(down + 0.3),
        look = sighted([beside, middle], {pos, up: up.clone().negate(), riding: {}}, 0, far, down)
      assert.equal(look, middle)
    }
})

test('a failed pounce creates no silk and a hit detaches a rider into free fall', () => {
  const {p, events} = spider()
  jump(p, 0, () => p.bounce(new V(0, 0, 1)))
  assert.deepEqual(events, ['jump', 'land'], 'an interruption is not a blocked route')
  const it = clock().p
  assert.ok(it.ride(it.line))
  still(it, 1.2, ahead)
  assert.equal(it.riding!.hang, 1)
  const at = it.pos.clone()
  assert.ok(it.knock(new V(0.18, 0.5, 0)))
  assert.equal(it.mode, 'air')
  assert.equal(it.riding, null)
  assert.ok(at.equals(it.pos))
  assert.equal(it.line!.sway.loaded, false)
  for (let i = 0; i < 90; i++) it.update(1 / 60, idle, 0)
  assert.equal(it.mode, 'ground')
  assert.ok(it.up.y > 0.99)
  jump(p)
  assert.ok(p.ride(p.line))
  p.reset()
  assert.equal(p.riding, null)
  assert.equal(p.mode, 'ground')
})

test('a solid wall blocks a fabricated arc and a thin obstruction blocks a close approach', () => {
  const wall = new MeshBVH(new T.PlaneGeometry(1, 1))
  const flight = [new V(0, 0.0052, 0.06), new V(0, 0.03, 0), new V(0, 0.0052, -0.06)]
  assert.equal(weavePath(wall, flight, [up, up], 0.0052), null)
  const near = [new V(0, 0.0052, 0.009), new V(0, 0.0052, 0.11)]
  const path = weavePath(wall, near, [up, up], 0.0052)
  assert.ok(path)
  const {p} = spider(wall)
  p.pos.set(0, 0.0052, -0.009)
  assert.equal(p.ride(path), false)
})

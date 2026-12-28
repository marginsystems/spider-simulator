import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {shape} from '../tools/table.mjs'
import {createPlayer} from '../src/player.js'
import {weavePath} from '../src/line-path.js'

const V = T.Vector3, idle = new T.Vector2(), up = new V(0, 1, 0)
const plane = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2))

function spider(bvh = plane) {
  const events = []
  const p = createPlayer(bvh, {jump() {}, land() { events.push('land') }, woven(path) { events.push(path) }})
  p.reset()
  return {p, events}
}

function jump(p, yaw = 0, interrupt) {
  p.weave = true; p.press()
  for (let i = 0; i < 36; i++) { p.plan(idle, yaw); p.update(1 / 60, idle, yaw) }
  p.plan(idle, yaw); p.release()
  for (let i = 0; i < 100; i++) {
    p.update(1 / 60, idle, yaw)
    if (interrupt && p.mode === 'air') { interrupt(); interrupt = null }
    if (p.mode === 'ground') break
  }
  assert.equal(p.mode, 'ground')
  assert.equal(p.weave, false)
}

function travel(p, path, reverse, hz) {
  const dt = 1 / hz, start = p.pos.clone()
  assert.ok(p.ride(path, reverse))
  assert.ok(start.equals(p.pos))
  assert.equal(p.mode, 'silk')
  assert.equal(p.riding.t, reverse ? 1 : 0)
  let distance = 0, time = 0, speed = 0, hanging = 0
  while (p.riding && time < 6) {
    const q = p.orientation.clone(), before = p.pos.clone()
    p.update(dt, idle, 0); time += dt
    assert.ok(q.angleTo(p.orientation) < 11 * dt, 'smooth roll at both ends')
    assert.ok(before.distanceTo(p.pos) <= .401 * dt, 'no teleport to or from an anchor')
    assert.ok(p.pos.distanceTo(p.closest(p.pos, new V())) >= .00499, 'clear of solid surfaces')
    const ride = p.riding
    if (!ride) break
    assert.ok(ride.distance >= distance)
    distance = ride.distance
    assert.ok(Math.abs(distance - path.length * (reverse ? 1 - ride.t : ride.t)) < 1e-7)
    assert.ok(ride.grip.distanceTo(p.pos) > .004, 'roll around the silk without crossing it')
    if (ride.blend === 1) {
      hanging++
      const hands = new V(0, -.009, 0).applyQuaternion(p.orientation).add(p.pos)
      assert.ok(hands.distanceTo(ride.grip) < .0002)
      assert.ok(ride.grip.y > p.pos.y)
      assert.ok(p.forward.dot(p.vel) > 0)
      speed = Math.max(speed, p.vel.length())
    }
  }
  assert.ok(hanging > 0)
  assert.equal(p.riding, null)
  assert.equal(p.mode, 'ground')
  assert.ok(p.pos.distanceTo(path.way[reverse ? 0 : path.way.length - 1]) < .0001)
  return {time, speed}
}

test('the clock rim blocks a shortcut but the actual jump supports safe rides in both directions', async () => {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(await shape(), 3))
  const kitchen = new MeshBVH(geometry), {p, events} = spider(kitchen)
  const yaw = -3 * Math.PI / 4, top = kitchen.raycastFirst(new T.Ray(new V(-.6, .42, -.21), up.clone().negate()), T.DoubleSide)
  p.pos.copy(top.point).addScaledVector(top.face.normal, .0052)
  p.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  for (let i = 0; i < 50; i++) p.update(1 / 60, idle, yaw)
  assert.ok(p.pos.y > .35)
  jump(p, yaw)
  assert.ok(p.pos.y < .006)
  const [path, landed] = events
  assert.equal(landed, 'land')
  assert.ok(path && path.points.length <= 48 && path.length < .8)
  assert.equal(p.open(path.points[0], path.points.at(-1)), false, 'a taut line would go through the rim')
  for (let i = 1; i < path.points.length; i++) assert.ok(p.open(path.points[i - 1], path.points[i]))
  assert.equal(p.ride(path), false, 'cannot grab the far end')
  const climb = travel(p, path, true, 60), slide = travel(p, path, false, 60)
  assert.ok(climb.time > slide.time + .5)
  assert.ok(climb.speed >= .21 && climb.speed < .24)
  assert.ok(slide.speed > .39)
  assert.equal(events.length, 2, 'riding cannot award extra jump landings')
})

test('flat silk is reusable at different frame rates, including after approaching the knot', () => {
  const {p, events} = spider()
  jump(p, .57)
  const [path] = events
  for (const hz of [30, 60, 144]) {
    p.pos.x += .012
    travel(p, path, true, hz)
    travel(p, path, false, hz)
  }
})

test('a failed pounce creates no silk and a hit detaches a rider into free fall', () => {
  const {p, events} = spider()
  jump(p, 0, () => p.bounce(new V(0, 0, 1)))
  assert.deepEqual(events, ['land'], 'an interruption is not a blocked route')
  p.reset(); jump(p)
  const path = events[1]
  assert.ok(p.ride(path, true))
  for (let i = 0; i < 200 && p.riding?.blend < 1; i++) p.update(1 / 60, idle, 0)
  assert.equal(p.riding.blend, 1)
  const at = p.pos.clone()
  assert.ok(p.knock(new V(.18, .5, 0)))
  assert.equal(p.mode, 'air')
  assert.equal(p.riding, null)
  assert.ok(at.equals(p.pos))
  for (let i = 0; i < 60; i++) p.update(1 / 60, idle, 0)
  assert.equal(p.mode, 'ground')
  assert.ok(p.up.y > .99)
  p.reset(); assert.ok(p.ride(path)); p.reset()
  assert.equal(p.riding, null)
  assert.equal(p.mode, 'ground')
})

test('a solid wall blocks a fabricated arc and a thin obstruction blocks a close approach', () => {
  const wall = new MeshBVH(new T.PlaneGeometry(1, 1))
  const flight = [new V(0, .0052, .06), new V(0, .03, 0), new V(0, .0052, -.06)]
  assert.equal(weavePath(wall, flight, [up, up], .0052), null)
  const near = [new V(0, .0052, .009), new V(0, .0052, .11)]
  const path = weavePath(wall, near, [up, up], .0052)
  assert.ok(path)
  const {p} = spider(wall)
  p.pos.set(0, .0052, -.009)
  assert.equal(p.ride(path), false)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {shape} from '../tools/table.ts'
import {createPlayer} from '../src/player.ts'
import {createLines} from '../src/net/lines.ts'
import {sharedPath, weavePath} from '../src/line-path.ts'

const V = T.Vector3,
  up = new V(0, 1, 0),
  radius = 0.0052
const table = () => new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
const plane = new MeshBVH(table())

function receive(points: T.Vector3[]) {
  const t = 1_800_000_000_000,
    rival = {here: true, state: {here: true, t, run: 1, level: 3}}
  const remote = createLines(new Map([[2, rival]])),
    local = createLines(new Map(), e => {
      remote.hear(2, e, t)
      return true
    })
  local.show({points}, 30)
  local.step(t, 1)
  const [line] = remote.read(t)
  assert.ok(line)
  return line
}

test('a second spider can climb the rounded clock strand all the way up and ride back down', async () => {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(await shape(), 3))
  const kitchen = new MeshBVH(geometry),
    yaw = (-3 * Math.PI) / 4,
    idle = new T.Vector2()
  const p = createPlayer(kitchen, {
    jump() {},
    land() {},
    woven(path) {
      p.line = path
    },
  })
  p.reset()
  const top = kitchen.raycastFirst(new T.Ray(new V(-0.6, 0.42, -0.21), up.clone().negate()), T.DoubleSide)!
  p.pos.copy(top.point).addScaledVector(top.face!.normal, radius)
  p.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  for (let i = 0; i < 50; i++) p.update(1 / 60, idle, yaw)
  p.weave = true
  p.press()
  for (let i = 0; i < 36; i++) {
    p.plan(idle, yaw)
    p.update(1 / 60, idle, yaw)
  }
  p.plan(idle, yaw)
  p.release()
  for (let i = 0; i < 100 && !p.line; i++) p.update(1 / 60, idle, yaw)
  const line = receive(p.line!.points),
    route = sharedPath(kitchen, line, radius)
  assert.ok(route?.hangs)
  assert.equal(route.sway, line.sway)
  assert.equal(
    sharedPath(kitchen, receive([line.points[0], line.points.at(-1)!]), radius),
    null,
    'the shortcut crosses the rim',
  )
  const rider = createPlayer(kitchen, {land() {}})
  rider.reset()
  rider.pos.copy(p.pos)
  for (const dir of [1, -1]) {
    const input = new T.Vector2(0, dir)
    assert.ok(rider.ride(route))
    for (let i = 0; i < 360 && rider.riding; i++) {
      rider.update(1 / 60, input, 0)
      assert.ok(rider.pos.distanceTo(rider.closest(rider.pos, new V())) > 0.0043)
    }
    assert.equal(rider.mode, 'ground')
    assert.ok(dir > 0 ? rider.pos.y > 0.3 : rider.pos.y < 0.02)
    for (let i = 0; i < 40; i++) rider.update(1 / 60, idle, 0)
  }
})

test('flat silk keeps its existing wave and both grounded ends', () => {
  const path = weavePath(plane, [new V(0.01314, radius, 0.05632), new V(0.12137, radius, -0.00981)], [up, up], radius)!
  const line = receive(path.points)
  line.sway.bear(0.04, new V(0, -0.002, 0))
  const route = sharedPath(plane, line, radius)!
  assert.equal(route.sway, line.sway)
  assert.ok(route.sway.loaded)
  assert.equal(route.hangs, false)
  assert.ok(route.ends.every(end => end.n.dot(up) > 0.999))
  assert.equal(route.rise, 0)
})

test('floating knots, folded paths and a slit too low for the spider are rejected', () => {
  const a = new V(-0.06, 0.0004, 0),
    b = new V(0.06, 0.0004, 0)
  assert.equal(sharedPath(plane, receive([a, new V(0.06, 0.008, 0)]), radius), null)
  assert.equal(sharedPath(plane, receive([a, b, new V(0.025, 0.0004, 0)]), radius), null)
  assert.equal(sharedPath(plane, receive([a, a.clone().setZ(0.04), b.clone().setZ(0.04), b]), radius), null)
  const ceiling = new T.PlaneGeometry(0.02, 0.02).rotateX(-Math.PI / 2).translate(0, 0.006, 0)
  const room = new T.BufferGeometry()
  room.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [...table().toNonIndexed().attributes.position.array, ...ceiling.toNonIndexed().attributes.position.array],
      3,
    ),
  )
  assert.equal(sharedPath(new MeshBVH(room), receive([a, b]), radius), null)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createFollow, LOWEST, HIGHEST, arrival} from './follow.ts'
import {constrain} from './travel.ts'
import {resolveNest, DEN} from './nest.ts'
import {ORIGIN} from './world.ts'
import type {Point} from './pipes.ts'

const V = T.Vector3
const floor = new MeshBVH(new T.PlaneGeometry(8, 12).rotateX(-Math.PI / 2).translate(ORIGIN.x, ORIGIN.y, ORIGIN.z))
const resolve = (p: Point, camera: boolean) => resolveNest(p, DEN, camera)

function rig(x: number, z: number, aspect = 16 / 9) {
  const camera = new T.PerspectiveCamera(58, aspect, 0.0035, 14),
    follow = createFollow(camera, {floor, origin: ORIGIN, shoes: [], resolve}),
    at = new V(x, 0.0052, z),
    pos = new V()
  const step = (yaw: number, pitch: number, frames = 1, dt = 1 / 60) => {
    for (let i = 0; i < frames; i++) follow.step(dt, pos.copy(at).add(ORIGIN), yaw, pitch)
    const off = camera.position.clone().sub(pos),
      dir = camera.getWorldDirection(new V()),
      seen = pos.clone().project(camera)
    return {off, down: Math.asin(-dir.y), seen, eye: camera.position.clone().sub(ORIGIN)}
  }
  return {camera, follow, at, pos, step}
}
const inside = (p: T.Vector3) => {
  const q = p.clone()
  constrain(q, p.z, [], true)
  resolve(q, true)
  return q.distanceTo(p) > 0.0005
}

test('out in the open the view goes all the way round and from the ground to overhead', () => {
  for (const [x, z] of [
    [0, 0],
    [0, -1],
    [-0.4, -1.9],
    [0.5, 3.5],
  ])
    for (const aspect of [16 / 9, 9 / 16]) {
      const {step} = rig(x, z, aspect)
      for (let k = 0; k < 8; k++) {
        const yaw = (k * Math.PI) / 4
        const low = step(yaw, LOWEST, 90),
          mid = step(yaw, 0.27, 90),
          high = step(yaw, HIGHEST, 90)
        const say = `at ${x}, ${z}, yaw ${yaw.toFixed(2)}`
        assert.ok(Math.abs(Math.atan2(mid.off.x, mid.off.z) - Math.atan2(Math.sin(yaw), Math.cos(yaw))) < 0.01, say)
        assert.ok(low.down < -0.15, 'cannot look up ' + say)
        assert.ok(low.eye.y > 0.004, 'under the ground ' + say)
        assert.ok(mid.down > 0.2 && mid.down < 0.35, say)
        assert.ok(high.down > 1.15, 'cannot look down ' + say)
        assert.ok(high.off.y > mid.off.y * 1.8, say)
        assert.ok(Math.abs(high.off.length() / mid.off.length() - 1) < 0.2, 'the distance changes ' + say)
        for (const {seen} of [low, mid, high]) assert.ok(Math.abs(seen.x) < 0.1 && Math.abs(seen.y) < 0.7, say)
        assert.ok(mid.seen.y < 0 && mid.seen.y > -0.4, say)
      }
    }
})

test('the lens stays out of walls, pipes and the nest, and keeps the spider in the picture', () => {
  const places = [
    [0, 2.25],
    [0, 1.72],
    [0, 1.63],
    [0, 1.4],
    [-0.09, 1.2],
    [0.2, 1.0],
    [0, 0.53],
    [0.4, 0.42],
    [-0.45, 0.24],
    [0.145, -1.84],
    [-0.5, -2.1],
    [0.393, -1.848],
    [0.393, -2.05],
    [0.7, -1.95],
    [0.9, -2.05],
  ]
  for (const [x, z] of places)
    for (const pitch of [LOWEST, 0.27, 0.8, HIGHEST]) {
      const {step, at} = rig(x, z)
      constrain(at, z)
      resolve(at, false)
      for (let i = 0; i < 120; i++) {
        const {seen, eye, off} = step(i * 0.053, pitch)
        const say = `at ${x}, ${z}, pitch ${pitch}, frame ${i}: eye ${eye.toArray().map(n => n.toFixed(3))}`
        assert.ok(!inside(eye), 'inside something ' + say)
        assert.ok(eye.y > 0.003, 'under the ground ' + say)
        assert.ok(off.length() > 0.012, 'too near ' + say)
        assert.ok(Math.abs(seen.x) < 0.9 && Math.abs(seen.y) < 0.9 && seen.z < 1, 'lost the spider ' + say)
      }
    }
})

test('in the maze the view looks over the walls and still tilts', () => {
  const {step} = rig(0.393, -2.0)
  const low = step(Math.PI, LOWEST, 120),
    mid = step(Math.PI, 0.27, 120),
    high = step(Math.PI, HIGHEST, 120)
  assert.ok(mid.eye.y > 0.1 && high.eye.y > 0.1)
  assert.ok(high.down > low.down + 0.25, `${low.down} to ${high.down}`)
})

test('walking along the route the view glides without jumps', () => {
  for (const hz of [30, 60]) {
    const {step, at, camera} = rig(0, 2.2)
    step(0, 0.27)
    const was = camera.position.clone()
    let worst = 0
    while (at.z > -1.8) {
      at.z -= 0.2 / hz
      step(0, 0.27, 1, 1 / hz)
      worst = Math.max(worst, was.distanceTo(camera.position) * hz)
      was.copy(camera.position)
    }
    assert.ok(worst < 0.6, `the view moved at ${worst} m/s`)
  }
})

test('it takes over from where the lens was and settles', () => {
  const {step, camera, follow, pos} = rig(0, 2.2)
  const settled = step(0, 0.27).eye
  camera.position.copy(pos).add(new V(0.05, 0.05, -0.05))
  camera.lookAt(pos)
  camera.updateMatrixWorld()
  const from = camera.position.clone()
  follow.reset(true)
  step(0, 0.27)
  assert.ok(camera.position.distanceTo(from) < 0.015)
  assert.ok(step(0, 0.27, 120).eye.distanceTo(settled) < 0.0005)
  assert.equal(arrival(0.5), 0.5)
  assert.ok(arrival(-0.5) > 0)
})

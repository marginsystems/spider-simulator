import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {BRINK, HALF, cloth, clothShape, end, lift, locate, rise} from './towel.js'
import {createTrail} from './trail.js'
import {createPlayer} from '../src/player.js'
import {shape} from '../tools/table.mjs'

globalThis.document ??= {createElement: () => ({getContext: () => new Proxy({}, {get: (_, k) => k === 'createLinearGradient' ? () => ({addColorStop() {}}) : () => {}, set: () => true})})}
const {createFlies, SEAT} = await import('../src/flies.js'), browser = globalThis.document; delete globalThis.document // the climb builds its pictures only in a browser
const V = T.Vector3, R = .0052, {PI} = Math
const bare = await shape(), laid = clothShape(), all = new Float32Array(bare.length + laid.length)
all.set(bare); all.set(laid, bare.length)
const mesh = a => new MeshBVH(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(a, 3)), {maxLeafTris: 8})
const kitchen = mesh(all), cotton = mesh(laid)

function spider(x, z, yaw) {
  const count = {rescues: 0, climbs: 0}
  const p = createPlayer(kitchen, {land() {}, jump() {}, back() {}, rescue() { count.rescues++ }})
  p.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw)); p.pos.set(x, R + rise(x, z), z)
  for (const v of [p.safe, p.launch]) v.copy(p.pos)
  return Object.assign(p, {count})
}

test('The cloth is one closed sheet with its faces outwards', () => {
  const a = new V(), b = new V(), c = new V(), n = new V(), ray = new T.Ray(), at = new V(), f = {}
  for (const [u, s] of [[0, .05], [.06, .12], [-.08, .19], [.03, .4], [-.05, .7], [.09, .9], [0, 1]]) {
    cloth(u, s, at); locate(at, f)
    ray.origin.copy(at).addScaledVector(f.normal, .004); ray.direction.copy(f.normal).negate()
    const [into, out] = cotton.raycast(ray, T.DoubleSide, 0, .008).sort((p, q) => p.distance - q.distance)
    assert.ok(Math.abs(into.distance - .004) < (s < .2 ? .00025 : .0007), `the picture and what is touched agree at ${u}, ${s}`)
    assert.ok(into.face.normal.dot(ray.direction) < 0 && out.face.normal.dot(ray.direction) > 0, 'in at the front, out at the back')
    assert.ok(out.distance - into.distance < .0012, 'a thin wall for the view')
  }
  for (let i = 0; i < laid.length; i += 9 * 97) {
    a.fromArray(laid, i); b.fromArray(laid, i + 3); c.fromArray(laid, i + 6)
    assert.ok(Number.isFinite(n.crossVectors(b.sub(a), c.sub(a)).length()))
  }
})

test('A spider walks on the cloth and over the loose red thread from every side', () => {
  const input = new T.Vector2(0, 1), ways = []
  for (const x of [.345, .36, .38, .4, .41, .42, .428, .44, .47, .5, .535]) ways.push([x, -.255, 0, .95])
  for (const z of [-.31, -.35, -.39, -.44]) ways.push([.57, z, PI / 2, 1.3], [.31, z, -PI / 2, 1.3])
  ways.push([.44, -.36, PI / 2, 1], [.44, -.36, PI, .5], [.36, -.28, -.7, 1])
  for (const fps of [20, 60, 120]) for (const [x, z, yaw, seconds] of ways) {
    const p = spider(x, z, yaw), was = p.pos.clone(), start = p.pos.clone(), where = () => `${fps} Hz from ${x}, ${z}: at ${p.pos.toArray().map(v => v.toFixed(4))}`
    let still = 0
    for (let i = 0; i < seconds * fps; i++) {
      p.update(1 / fps, input, yaw)
      if (p.pos.z < -.455) break
      const near = kitchen.closestPointToPoint(p.pos)
      if (!p.climb) assert.ok(near.distance > R - .0004, 'in the cloth. ' + where())
      assert.ok(p.pos.y - rise(p.pos.x, p.pos.z) > R - .0009, 'under the cloth. ' + where())
      still = i > fps * .2 && p.pos.distanceTo(was) * fps < .03 ? still + 1 / fps : 0
      assert.ok(still < .25, 'stuck. ' + where()); was.copy(p.pos)
    }
    assert.ok(p.pos.distanceTo(start) > seconds * .1, 'got nowhere. ' + where()); assert.equal(p.count.rescues, 0)
  }
})

function scene(p, yaw) {
  const camera = new T.PerspectiveCamera(60, 16 / 9, .001, 8), input = new T.Vector2(), cam = {yaw, pitch: .27}
  const trail = createTrail({camera, player: p, bvh: kitchen, input, cam}), look = new V()
  const behind = () => { camera.position.copy(p.pos).add(look.set(Math.sin(cam.yaw) * .075, .03, Math.cos(cam.yaw) * .075)); camera.lookAt(p.pos); camera.updateMatrixWorld() }
  behind()
  // One frame, as the game takes it. Returns where it stepped to.
  const frame = dt => { if (!trail.descending) { p.update(dt, input, cam.yaw + (cam.hold || 0)); behind() } const edge = trail.update(dt); if (edge === 'table') { trail.reset(); p.useGround(kitchen) } return edge }
  return {camera, input, cam, trail, frame}
}

for (const fps of [20, 60, 120]) test(`The climb takes over wherever the spider goes past the edge, without a jump, at ${fps} Hz`, () => {
  const cases = {
    'straight over': [.44, -.36, 0, () => [0, 1]],
    'along one selvage': [.537, -.36, 0, () => [0, 1]],
    'at a slant': [.37, -.37, -.6, () => [0, 1]],
    'sidling over': [.44, -.4, PI / 2, () => [1, 0]],
    'backwards': [.44, -.4, PI, () => [0, -1]],
    'round the side of the hanging part': [.575, -.455, 0, t => t < .35 ? [0, 1] : [-1, 0]]
  }
  for (const [name, [x, z, yaw, keys]] of Object.entries(cases)) {
    const p = spider(x, z, yaw), {camera, input, trail, frame} = scene(p, yaw)
    const was = new V(), eye = new V(), turned = new T.Quaternion(); let took = false, low = 0
    for (let i = 0; i < 2.4 * fps; i++) {
      input.set(...keys(i / fps)); was.copy(p.pos); eye.copy(camera.position); turned.copy(p.orientation)
      const before = trail.descending; frame(1 / fps); took ||= trail.descending
      if (i < fps * .1) continue // it first turns the way it is sent
      const say = `${name}, frame ${i}, at ${p.pos.toArray().map(v => v.toFixed(4))}`
      assert.ok(p.pos.distanceTo(was) * fps < .34, 'the body jumped. ' + say)
      assert.ok(p.orientation.angleTo(turned) * fps < 14, 'it flipped. ' + say)
      if (trail.descending) { const seen = p.pos.clone().project(camera); assert.ok(seen.z < 1 && Math.hypot(seen.x, seen.y) < .5, 'out of the picture. ' + say) }
      if (before || trail.descending) assert.ok(eye.distanceTo(camera.position) * fps < 1.8, 'the view jumped. ' + say)
      if (trail.descending) { const at = locate(p.pos, {}); assert.ok(at.high > R - .0022 && at.off < .004, 'not on the cloth. ' + say) }
      low = Math.min(low, p.pos.y)
    }
    assert.ok(took, name + ' never got on to the cloth'); assert.equal(p.count.rescues, 0, name)
    if (name !== 'round the side of the hanging part') assert.ok(low < -.12, name + ' got only to ' + low)
  }
})

test('Beside the jug, where the view has swung round, a held key goes straight on over the edge', () => {
  for (const hold of [1.15, -1.15]) {
    const p = spider(.44, -.4, 0), {input, cam, trail, frame} = scene(p, -hold)
    cam.hold = hold; input.set(0, 1)
    for (let i = 0; i < 100; i++) { frame(1 / 60); assert.ok(Math.abs(p.pos.x - .44) < .012, `off to the side at frame ${i}: ${p.pos.x}`) }
    assert.ok(trail.descending && p.pos.y < -.1 && !cam.hold)
  }
})

test('On the tabletop the climb ends at a selvage, and a leap can start there', () => {
  const p = spider(.5, -.42, 0), {input, trail, frame} = scene(p, 0)
  input.set(0, 1); for (let i = 0; i < 60 && !trail.descending; i++) frame(1 / 60)
  assert.ok(trail.descending && trail.level)
  input.set(1, 0); let edge = null
  for (let i = 0; i < 90; i++) { const e = frame(1 / 60); edge ||= e || null }
  assert.equal(edge, 'table'); assert.equal(trail.descending, false)
  assert.ok(p.pos.x > .55 && Math.abs(p.pos.y - R) < .0015, 'on the wood beside it: ' + p.pos.toArray()); assert.equal(p.count.rescues, 0)
})

test('Left and right are what they are in the picture while it hangs there', () => {
  for (const yaw of [0, PI]) {
    const p = spider(.44, -.4, yaw), {camera, input, trail, frame} = scene(p, yaw), k = yaw ? -1 : 1
    input.set(0, k); for (let i = 0; i < 150; i++) frame(1 / 60)
    assert.ok(p.pos.y < -.15)
    input.set(0, 0); for (let i = 0; i < 20; i++) frame(1 / 60)
    const right = new V().setFromMatrixColumn(camera.matrixWorld, 0), was = p.pos.clone()
    input.set(1, 0); for (let i = 0; i < 20; i++) frame(1 / 60)
    assert.ok(p.pos.clone().sub(was).dot(right) > .02, 'right goes right, yaw ' + yaw)
    input.set(0, k); const from = p.pos.y
    for (let i = 0; i < 60; i++) frame(1 / 60)
    assert.ok(p.pos.y < from - .1)
  }
})

test('Turning the view on the towel never turns the way down', () => {
  const p = spider(.44, -.4, 0), {input, cam, trail, frame} = scene(p, 0)
  input.set(0, 1); for (let i = 0; i < 100; i++) frame(1 / 60)
  assert.ok(trail.descending)
  for (let i = 0; i < 120; i++) { cam.yaw += .05; const y = p.pos.y; frame(1 / 60); assert.ok(p.pos.y < y, 'it goes on down') }
  assert.ok(Math.abs(cam.yaw) < 1.2, 'the view stays outside: ' + cam.yaw)
})

test('The rescue thread goes round the outside of the towel and sets it down on top', () => {
  for (const [x, z] of [[.44, -.45], [.52, -.445], [.36, -.45], [.6, -.45]]) {
    const p = spider(x, z, 0), idle = new T.Vector2()
    p.mode = 'air'; p.leaping = true; p.tie.set(x, rise(x, z) + .0004, z); p.vel.set(0, .35, -.5)
    let least = 1, back = false
    for (let i = 0; i < 60 * 8 && !back; i++) {
      p.update(1 / 60, idle, 0)
      if (p.mode === 'reel' && p.rope.x > 0) least = Math.min(least, kitchen.closestPointToPoint(p.pos).distance)
      back = p.count.rescues > 0 && p.mode === 'ground'
    }
    assert.ok(back, 'never came back at ' + x); assert.ok(least > .0032, `through the cloth at ${x}: ${least}`)
    for (let i = 0; i < 20; i++) p.update(1 / 60, idle, 0)
    assert.ok(Math.abs(p.pos.y - rise(p.pos.x, p.pos.z) - R) < .0012, 'sits at ' + p.pos.toArray())
  }
})

test('Flies come down on the cotton, whoever sent them', () => {
  globalThis.document = browser
  const foot = new V(), flies = createFlies(new T.Scene(), kitchen, 5); let on = 0
  const {random} = Math; let seed = +process.env.SEED || 11; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  try { for (let n = 0; n < 260; n++) {
    flies.reset()
    for (const f of flies.flies) {
      foot.copy(f.home).addScaledVector(f.up, -SEAT)
      // The wood right beside the hem is a place like any other.
      if (!rise(foot.x, foot.z) || Math.abs(foot.x - .44) > HALF - .001 || foot.z > -.301 || foot.y > .012) continue
      on++; assert.ok(Math.abs(cotton.closestPointToPoint(foot).distance) < .0003 || foot.y >= rise(foot.x, foot.z) - .0004, 'in the cloth at ' + foot.toArray())
      assert.equal(lift(foot.x, foot.y, foot.z), 0, 'and it stays there')
    }
  } } finally { Math.random = random }
  assert.ok(on > 8, 'only ' + on + ' came down there')
  // An older host seats them on bare wood.
  for (const [x, z] of [[.44, -.36], [.53, -.42], [.35, -.31]]) assert.ok(Math.abs(lift(x, 0, z) - rise(x, z)) < 1e-9 && rise(x, z) > .0005)
  assert.equal(lift(.44, 0, -.2), 0); assert.equal(lift(.44 + HALF + .001, 0, -.36), 0, 'nor who stands beside it'); assert.equal(lift(.44, .04, -.36), 0, 'nor what sits on something else there'); assert.equal(lift(.44, -.3, -.49), 0)
})

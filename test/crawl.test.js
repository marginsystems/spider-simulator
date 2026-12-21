// The crawler must never end up inside something it is walking on.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer, START} from '../src/player.js'

const nothing = new Proxy({}, {get: () => () => {}})
function world(...parts) {
  const all = []; for (const g of parts) all.push(...(g.index ? g.toNonIndexed() : g).attributes.position.array)
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(all, 3)); return new MeshBVH(g)
}
const table = () => new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
const apple = () => new T.SphereGeometry(.045, 40, 28).translate(-.245, .043, .2)
const forward = Math.atan2(-START.look.x, -START.look.z), W = new T.Vector2(0, 1), idle = new T.Vector2()

test('climbs an apple from underneath without entering it', () => {
  const p = createPlayer(world(table(), apple()), [], nothing), c = new T.Vector3(-.245, .043, .2); p.reset(); let top = 0
  for (let i = 0; i < 900 && p.pos.z > -.9; i++) { p.update(1 / 60, W, 0); assert.ok(p.pos.distanceTo(c) > .045, 'inside at frame ' + i); assert.ok(p.pos.y > .002, 'under the table at z ' + p.pos.z); top = Math.max(top, p.pos.y) }
  assert.ok(top > .085, 'reached ' + top)
})
test('random crawling stays outside', () => {
  const p = createPlayer(world(table(), apple(), new T.BoxGeometry(.1, .06, .1, 4, 4, 4).translate(-.36, .03, .3)), [], nothing), c = new T.Vector3(-.245, .043, .2); p.reset()
  let seed = 3; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647, input = new T.Vector2(); let yaw = 0
  for (let i = 0; i < 4000; i++) { if (i % 40 === 0) { input.set(r() * 2 - 1, r() * 2 - 1); yaw = r() * 6.28 } if (r() < .01) p.jump(input, yaw); p.update(1 / 60, input, yaw)
    if (Math.abs(p.pos.x) > .9 || Math.abs(p.pos.z) > .9) p.reset()
    assert.ok(p.pos.distanceTo(c) > .0445 && !(Math.abs(p.pos.x + .36) < .05 && p.pos.y < .06 && Math.abs(p.pos.z - .3) < .05), 'inside at ' + i); assert.ok(Number.isFinite(p.orientation.w)) }
})
test('swinging keeps the thread taut and lands', () => {
  const bulb = new T.Vector3(-.2, .42, .1), log = [], p = createPlayer(world(table()), [bulb], {jump() { log.push('jump') }, attach() { log.push('attach') }, release() { log.push('release') }, land() { log.push('land') }, rescue() { log.push('rescue') }}); p.reset()
  assert.ok(p.jump(W, forward)); for (let i = 0; i < 14; i++) p.update(1 / 60, W, forward)
  assert.ok(p.attach(forward)); let fast = 0
  for (let i = 0; i < 40; i++) { p.update(1 / 60, W, forward); assert.ok(p.pos.distanceTo(bulb) <= p.rope + 1e-4); fast = Math.max(fast, p.vel.length()) }
  assert.ok(fast > .5, 'speed ' + fast); p.release(); for (let i = 0; i < 200; i++) p.update(1 / 60, idle, forward)
  assert.equal(p.mode, 'ground'); assert.deepEqual(log, ['jump', 'attach', 'release', 'land'])
})
test('falling off the table reels the spider back on', () => {
  const log = [], p = createPlayer(world(new T.BoxGeometry(1.8, .03, 1).translate(0, -.015, 0)), [], new Proxy({}, {get: (_, k) => () => log.push(k)})); p.reset()
  p.mode = 'air'; p.airTime = 1; p.pos.set(.2, .05, .6); p.vel.set(0, 0, .3); let last = p.pos.clone(), jump = 0
  for (let i = 0; i < 240; i++) { p.update(1 / 60, idle, 0); jump = Math.max(jump, p.pos.distanceTo(last)); last.copy(p.pos) }
  assert.ok(log.includes('rescue')); assert.equal(p.mode, 'ground'); assert.ok(p.pos.y > 0 && p.pos.y < .01, 'at ' + p.pos.toArray()); assert.ok(jump < .03, 'teleported ' + jump)
})

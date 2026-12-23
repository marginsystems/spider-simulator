// The net stops at the highest thing under it. What is lower than that is not hit.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createSwatter} from '../src/swatter.js'
import {shape} from '../tools/table.mjs'
import {bots} from '../src/net/tape.js'
const V = T.Vector3
function world(...parts) { const all = []; for (const g of parts) all.push(...(g.index ? g.toNonIndexed() : g).attributes.position.array); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(all, 3)); return new MeshBVH(g) }
const table = () => new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), board = () => new T.BoxGeometry(.3, .04, .3).translate(.15, .02, 0), dish = () => new T.CylinderGeometry(.08, .08, .003, 40).translate(0, .02, 0)
// Lets it come down on a spider that never moves.
function strike(bvh, p) {
  const s = createSwatter(new T.Scene(), bvh), still = new V(); let out = null; s.start(p, 1)
  for (let i = 0; i < 600 && !out; i++) s.update(1 / 60, p, still, true, {lock() {}, swing() {}, hit: (r, at, top) => { out = {...r, top} }}); return out
}
test('in the open it hits', () => { const r = strike(world(table()), new V(.2, .0052, .1)); assert.ok(r.hit); assert.ok(Math.abs(r.top) < 1e-4) })
test('on top of a board it hits', () => { const r = strike(world(table(), board()), new V(.1, .0452, 0)); assert.ok(r.hit); assert.ok(Math.abs(r.top - .04) < 1e-4) })
test('beside a board, lower than its top, it lands on the board and misses', () => { for (const x of [-.006, -.02, -.035]) { const r = strike(world(table(), board()), new V(x, .0052, 0)); assert.ok(!r.hit && r.saved, 'hit at ' + x); assert.ok(Math.abs(r.top - .04) < 1e-4) } })
test('hanging on the side of a board it is safe too', () => { const r = strike(world(table(), board()), new V(-.0055, .02, .02)); assert.ok(!r.hit && r.saved) })
test('under a dish it is safe', () => { const r = strike(world(table(), dish()), new V(.03, .0052, .02)); assert.ok(!r.hit && r.saved) })
test('well away from the board it hits again', () => { assert.ok(strike(world(table(), board()), new V(-.1, .0052, 0)).hit) })
test('in the real kitchen it comes down on whoever sits in the open, and not on the lights over the table', async () => {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(await shape(), 3)); const bvh = new MeshBVH(g), ray = new T.Ray(new V(), new V(0, -1, 0)); let open = 0
  // The highest thing there is below the lights, which begin at 42 cm.
  const high = (x, z) => { ray.origin.set(x, .41, z); const h = bvh.raycastFirst(ray, T.DoubleSide); return h ? h.point.y : -1 }
  for (let x = -.8; x < .81; x += .04) for (let z = -.4; z < .41; z += .04) {
    let bare = true; for (let i = 0; i < 81 && bare; i++) if (Math.abs(high(x + (i % 9 - 4) * .02, z + (Math.floor(i / 9) - 4) * .02)) > .002) bare = false; if (!bare) continue
    open++; const r = strike(bvh, new V(x, .0052, z)); assert.ok(r.hit && r.top < .002, `safe at ${x.toFixed(2)}, ${z.toFixed(2)}: it stopped ${(r.top * 100).toFixed(0)} cm up`)
  }
  assert.ok(open > 15, open + ' open places')
})
test('nothing on the table is taller than where the swatter starts to look, only the lights hang higher', async () => {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(await shape(name => !name.startsWith('light:')), 3)); const bvh = new MeshBVH(g), ray = new T.Ray(new V(), new V(0, -1, 0))
  for (let x = -.92; x < .93; x += .008) for (let z = -.54; z < .55; z += .008) { ray.origin.set(x, 1, z); const h = bvh.raycastFirst(ray, T.DoubleSide); assert.ok(!h || h.point.y < .41, `${h && (h.point.y * 100).toFixed(1)} cm at ${x.toFixed(2)}, ${z.toFixed(2)}`) }
})
test('the bots that end under the swatter sit where it reaches them', async () => {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(await shape(), 3)); const bvh = new MeshBVH(g), flat = (await bots()).filter(b => b.swatted); assert.equal(flat.length, 2)
  const random = Math.random; try { for (const b of flat) for (const turn of [0, .3, .5, .7, .999]) { Math.random = () => turn; const r = strike(bvh, new V(...b.steps.at(-1).at)); assert.ok(r.hit, `${b.name} is safe: it stopped ${(r.top * 100).toFixed(1)} cm up`) } } finally { Math.random = random }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createSwatter} from '../src/swatter.ts'
import {shape} from '../tools/table.ts'
import {bots} from '../src/net/tape.ts'
import type {Blow} from '../src/swatter.ts'

type Landing = Blow & {top: number}
const V = T.Vector3
function world(...parts: T.BufferGeometry[]) {
  const all: number[] = []
  for (const g of parts) all.push(...(g.index ? g.toNonIndexed() : g).attributes.position.array)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(all, 3))
  return new MeshBVH(g)
}
const table = () => new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
  board = () => new T.BoxGeometry(0.3, 0.04, 0.3).translate(0.15, 0.02, 0),
  dish = () => new T.CylinderGeometry(0.08, 0.08, 0.003, 40).translate(0, 0.02, 0)
function strike(bvh: MeshBVH, p: T.Vector3): Landing {
  const s = createSwatter(new T.Scene(), bvh),
    still = new V()
  let out: Landing | null = null
  s.start(p, 1)
  for (let i = 0; i < 600 && !out; i++)
    s.update(1 / 60, p, still, true, {
      lock() {},
      swing() {},
      hit: (r, at, top) => {
        out = {...r, top}
      },
    })
  return out!
}
test('in the open it hits', () => {
  const r = strike(world(table()), new V(0.2, 0.0052, 0.1))
  assert.ok(r.hit)
  assert.ok(Math.abs(r.top) < 1e-4)
})
test('on top of a board it hits', () => {
  const r = strike(world(table(), board()), new V(0.1, 0.0452, 0))
  assert.ok(r.hit)
  assert.ok(Math.abs(r.top - 0.04) < 1e-4)
})
test('beside a board, lower than its top, it lands on the board and misses', () => {
  for (const x of [-0.006, -0.02, -0.035]) {
    const r = strike(world(table(), board()), new V(x, 0.0052, 0))
    assert.ok(!r.hit && r.saved, 'hit at ' + x)
    assert.ok(Math.abs(r.top - 0.04) < 1e-4)
  }
})
test('hanging on the side of a board it is safe too', () => {
  const r = strike(world(table(), board()), new V(-0.0055, 0.02, 0.02))
  assert.ok(!r.hit && r.saved)
})
test('under a dish it is safe', () => {
  const r = strike(world(table(), dish()), new V(0.03, 0.0052, 0.02))
  assert.ok(!r.hit && r.saved)
})
test('well away from the board it hits again', () => {
  assert.ok(strike(world(table(), board()), new V(-0.1, 0.0052, 0)).hit)
})
test('in the real kitchen it comes down on whoever sits in the open, and not on the lights over the table', async () => {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(await shape(), 3))
  const bvh = new MeshBVH(g),
    ray = new T.Ray(new V(), new V(0, -1, 0))
  let open = 0
  const high = (x: number, z: number) => {
    ray.origin.set(x, 0.41, z)
    const h = bvh.raycastFirst(ray, T.DoubleSide)
    return h ? h.point.y : -1
  }
  for (let x = -0.8; x < 0.81; x += 0.04)
    for (let z = -0.4; z < 0.41; z += 0.04) {
      let bare = true
      for (let i = 0; i < 81 && bare; i++)
        if (Math.abs(high(x + ((i % 9) - 4) * 0.02, z + (Math.floor(i / 9) - 4) * 0.02)) > 0.002) bare = false
      if (!bare) continue
      open++
      const r = strike(bvh, new V(x, 0.0052, z))
      assert.ok(
        r.hit && r.top < 0.002,
        `safe at ${x.toFixed(2)}, ${z.toFixed(2)}: it stopped ${(r.top * 100).toFixed(0)} cm up`,
      )
    }
  assert.ok(open > 15, open + ' open places')
})
test('nothing on the table is taller than where the swatter starts to look, only the lights hang higher', async () => {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(await shape(name => !name.startsWith('light:')), 3))
  const bvh = new MeshBVH(g),
    ray = new T.Ray(new V(), new V(0, -1, 0))
  for (let x = -0.92; x < 0.93; x += 0.008)
    for (let z = -0.54; z < 0.55; z += 0.008) {
      ray.origin.set(x, 1, z)
      const h = bvh.raycastFirst(ray, T.DoubleSide)
      assert.ok(!h || h.point.y < 0.41, `${h && (h.point.y * 100).toFixed(1)} cm at ${x.toFixed(2)}, ${z.toFixed(2)}`)
    }
})
test('the bots that end under the swatter sit where it reaches them', async () => {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(await shape(), 3))
  const bvh = new MeshBVH(g),
    flat = (await bots()).filter(b => b.swatted)
  assert.equal(flat.length, 2)
  const random = Math.random
  try {
    for (const b of flat)
      for (const turn of [0, 0.3, 0.5, 0.7, 0.999]) {
        Math.random = () => turn
        const r = strike(bvh, new V(...b.steps.at(-1)!.at))
        assert.ok(r.hit, `${b.name} is safe: it stopped ${(r.top * 100).toFixed(1)} cm up`)
      }
  } finally {
    Math.random = random
  }
})

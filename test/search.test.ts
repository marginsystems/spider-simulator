import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createSwatter, outline, HIT} from '../src/swatter.ts'
import {blank, look, places, BLOWS, BLIND} from '../src/search.ts'
import {blank as round, held, spotted, hunted, NERVE} from '../src/round.ts'
import {tall} from '../src/cook/plan.ts'
import {shape} from '../tools/table.ts'
import type {Search, Spot} from '../src/search.ts'
import type {Blow, Hideout} from '../src/swatter.ts'
const V = T.Vector3,
  DT = 0.1,
  spots = () => Array.from({length: BLOWS}, (_, i) => ({x: i, z: 0, yaw: 0}))
function hide(
  s: Search,
  seconds: number,
  {covered = () => true, from = 0}: {covered?: (t: number) => boolean; from?: number} = {},
) {
  const at: [after: number, blow: number][] = []
  let busy = 0,
    seen = 0
  for (let t = from; t < from + seconds; t += DT) {
    busy -= DT
    const next = look(s, DT, covered(t), busy <= 0, spots)
    if (s.seen) seen++
    if (next) {
      at.push([+t.toFixed(1), next.x])
      busy = 2
    }
  }
  return {at, seen}
}

test('nothing happens at first, then three blows come one after another, and the next search comes sooner each time', () => {
  const {at} = hide(blank(), 120)
  assert.ok(at[0][0] >= 3.8 && at[0][0] < 4.3, 'the first after ' + at[0][0])
  assert.deepEqual(
    at.slice(0, 6).map(a => a[1]),
    [0, 1, 2, 0, 1, 2],
  )
  const starts = at.filter(a => a[1] === 0).map(a => a[0]),
    pause = starts.slice(1).map((t, i) => t - starts[i])
  assert.ok(pause.length > 5)
  assert.ok(pause[0] > pause[1] && pause[1] > pause[2], pause.join(' '))
  assert.ok(Math.min(...pause) > 7, 'there is always time to leave')
})
test('a glimpse of it is not enough, but whoever runs out in the middle has been seen, once', () => {
  assert.equal(hide(blank(), 9, {covered: t => t < 5 || t > 5.2}).seen, 0)
  const s = blank(),
    {at, seen} = hide(s, 12, {covered: t => t < 5})
  assert.equal(seen, 1)
  assert.equal(at.length, 1)
  assert.equal(s.left.length, 0)
  assert.equal(hide(blank(), 6, {covered: t => t < 3}).seen, 0, 'nobody was looking for it yet')
})
test('after a while in the open they start from the beginning', () => {
  const s = blank()
  hide(s, 40)
  assert.ok(s.tries > 2)
  hide(s, 7, {covered: () => false})
  assert.equal(s.tries, 0)
})
test('sitting still is worth something after the last blow, and again only after another fly', () => {
  const g = {...round(), nest: new V()}
  assert.deepEqual([held(g), held(g), held(g)], [null, null, NERVE])
  assert.equal(g.score, NERVE)
  assert.deepEqual([held(g), held(g), held(g)], [null, null, 0])
  g.caught++
  assert.deepEqual([held(g), held(g), held(g)], [null, null, NERVE])
  assert.equal(g.score, 2 * NERVE)
})
test('seen running out, the next blow is for it', () => {
  const g = {...round(), nest: new V(), elapsed: 30, attack: 5},
    p = new V(0.2, 0.005, 0.1)
  spotted(g, p)
  let t = 0
  while (!hunted(g, 1 / 60, p, () => true)) assert.ok((t += 1 / 60) < 1, 'it never came')
})

const kitchen = async () => {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(await shape(), 3))
  return new MeshBVH(g)
}
const dice =
  (n = 7) =>
  () =>
    (n = (n * 16807) % 2147483647) / 2147483647
type Landing = Blow & {top: number; at: T.Vector3}
function blow(bvh: MeshBVH, spot: Spot, p: T.Vector3, sight: Hideout | null): Landing {
  const s = createSwatter(new T.Scene(), bvh),
    still = new V()
  let out: Landing | null = null
  s.start(new V(spot.x, 0, spot.z), BLIND, {yaw: spot.yaw, blind: true})
  for (let i = 0; i < 600 && !out; i++)
    s.update(
      1 / 60,
      p,
      still,
      true,
      {
        lock() {},
        swing() {},
        hit: (r, at, top) => {
          out = {...r, top, at: at.clone()}
        },
      },
      sight,
    )
  return out!
}
test('in the real kitchen the cover holds wherever it hides, and the blows beside it would hit whoever runs into them', async () => {
  const bvh = await kitchen(),
    ray = new T.Ray(new V(), new V(0, 1, 0)),
    random = dice()
  let hidden = 0,
    open = 0,
    ways = 0
  for (let x = -0.78; x < 0.79; x += 0.03)
    for (let z = -0.42; z < 0.43; z += 0.03) {
      const p = new V(x, 0.0052, z)
      ray.origin.copy(p)
      const h = bvh.raycastFirst(ray, T.DoubleSide, 0, 0.3)
      if (!h || h.distance < 0.006 || h.face!.normal.y > 0) continue
      hidden++
      const all = places(p.toArray(), p.toArray(), {random})
      assert.equal(all.length, BLOWS)
      const before = open
      all.forEach((s, i) => {
        const r = blow(bvh, s, p, null)
        assert.ok(!r.hit, `it was hit under its cover at ${x.toFixed(2)}, ${z.toFixed(2)} by blow ${i + 1}`)
        assert.ok(Math.abs(r.at.x - s.x) < 1e-6 && Math.abs(r.at.z - s.z) < 1e-6, 'it followed')
        if (!i) return
        assert.ok(Math.hypot(s.x - all[0].x, s.z - all[0].z) > 0.045, 'three times the same place')
        const c = Math.cos(s.yaw),
          n = Math.sin(s.yaw)
        if (blow(bvh, s, new V(s.x + 0.01 * c, Math.max(0, tall(s.x, s.z)) + 0.0052, s.z - 0.01 * n), null).hit) open++
      })
      if (open > before) ways++
    }
  assert.ok(hidden > 200, hidden + ' hiding places')
  assert.ok(
    ways > hidden * 0.7 && open > hidden * 1.1,
    `${hidden} places, ${ways} with a blow in the open, ${open} such blows`,
  )
})
test('under a roof it is safe whatever the net does, in the open it is not', async () => {
  const bvh = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)),
    p = new V(0.01, 0.0052, 0.01),
    spot = {x: 0, z: 0, yaw: 0.2},
    at = p.clone()
  assert.ok(blow(bvh, spot, p, null).hit)
  assert.ok(blow(bvh, spot, p, {covered: false, roof: false, at}).hit)
  for (const sight of [
    {covered: true, roof: true, at},
    {covered: true, roof: false, at},
  ]) {
    const r = blow(bvh, spot, p, sight)
    assert.ok(!r.hit && r.saved)
  }
})
test('one that they follow goes on to where they saw it last', () => {
  const bvh = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)),
    s = createSwatter(new T.Scene(), bvh),
    p = new V(0.1, 0.0052, 0),
    sight = {covered: false, roof: false, at: p.clone()}
  s.start(p, 1)
  assert.equal(s.blind, false)
  for (let i = 0; i < 300 && s.phase !== 'stay'; i++) {
    if (i > 30) {
      sight.covered = true
      p.x += 0.002
    }
    s.update(1 / 60, p, new V(), true, {lock() {}, swing() {}, hit() {}}, sight)
  }
  assert.ok(Math.abs(s.at.x - 0.1) < 0.01, 'it came down at ' + s.at.x)
})
test('from one blow to the next the net goes over in one movement', () => {
  const bvh = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)),
    s = createSwatter(new T.Scene(), bvh),
    p = new V(),
    quiet = {lock() {}, swing() {}, hit() {}},
    was = new V(),
    far: number[] = []
  s.start(p, BLIND, {yaw: 0.3, blind: true})
  while (!(s.phase === 'leave' && s.t > 0.3)) s.update(1 / 60, p, p, true, quiet)
  was.copy(s.g.position)
  const turn = s.g.quaternion.clone()
  s.start(new V(0.14, 0, 0.05), BLIND, {yaw: -0.3, blind: true})
  assert.equal(s.lands(0, 0, 0), s.top)
  for (let i = 0; i < 45; i++) {
    s.update(1 / 60, p, p, true, quiet)
    far.push(s.g.position.distanceTo(was))
    assert.ok(s.g.quaternion.angleTo(turn) < 0.12, 'it turned at once')
    was.copy(s.g.position)
    turn.copy(s.g.quaternion)
  }
  assert.ok(Math.max(...far) < 0.016, `it jumped ${(Math.max(...far) * 100).toFixed(1)} cm`)
})
test('what it hits is the size the search counts with', () => {
  assert.ok(
    outline(HIT[0] - 1e-4, 0) < 0 &&
      outline(HIT[0] + 1e-4, 0) > 0 &&
      outline(0, HIT[1] - 1e-4) < 0 &&
      outline(0, HIT[1] + 1e-4) > 0,
  )
})

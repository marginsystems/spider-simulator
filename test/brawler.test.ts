import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createBrawler} from '../src/net/brawler.ts'
import {EDGE} from '../src/player.ts'
import {shape} from '../tools/table.ts'
import type {Brawler, Foe} from '../src/net/brawler.ts'
import type {Point} from '../src/net/track.ts'

interface Bout {
  hits: number
  leaps: number
  first: number | null
  crouch: number[]
  pause: number[]
  from: number[]
}
const V = T.Vector3,
  dt = 1 / 60,
  g = new T.BufferGeometry()
g.setAttribute('position', new T.BufferAttribute(await shape(), 3))
const bvh = new MeshBVH(g)
const seeded = (seed: number) => {
  let s = (seed * 7919) % 2147483647
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
const HOME: Point = [-0.245, 0.0052, 0.335],
  OPEN: Point = [-0.4, 0.0052, 0.06],
  other = (x: number, z: number) => ({id: 7, pos: new V(x, 0.0052, z), vel: new V(), safe: false, leaping: false})
function near() {
  const foe = other(HOME[0] - 0.18, HOME[2] - 0.088)
  const surface = bvh.raycastFirst(new T.Ray(foe.pos.clone().setY(0.3), new V(0, -1, 0)), T.DoubleSide)
  foe.pos.y += surface!.point.y
  return foe
}
const brawler = (seed: number, skill = 0.5, at = HOME) =>
  createBrawler({bvh, pose: {at, q: [0, 0, 0, 1]}, skill, random: seeded(seed)})
function fight(b: Brawler, foe: Foe | null, seconds: number, each: (t: number, b: Brawler) => void = () => {}) {
  const r: Bout = {hits: 0, leaps: 0, first: null, crouch: [], pause: [], from: []}
  let was = b.player.mode,
    low = 0,
    landed: number | null = null,
    leapt = false,
    flew = false,
    once = true
  for (let i = 0; i < seconds * 60; i++) {
    each(i * dt, b)
    const start = b.pos.clone(),
      hit = b.step(dt, foe ? [foe] : []),
      p = b.at(),
      {leaping, charging} = b.player
    assert.ok(
      [...p.at, ...p.q, ...p.vel, p.flight, p.crouch, p.ready, p.speed].every(Number.isFinite),
      'not a number after ' + (i * dt).toFixed(2) + ' s',
    )
    assert.ok(Math.abs(Math.hypot(...p.q) - 1) < 1e-6)
    if (leaping && !leapt) {
      r.leaps++
      r.crouch.push(low)
      if (foe) r.from.push(start.distanceTo(foe.pos))
      if (landed !== null) r.pause.push(i * dt - landed)
      once = true
    }
    low = charging ? low + dt : leaping ? low : 0
    flew ||= leaping
    if (flew && was !== 'ground' && p.mode === 'ground') {
      landed = i * dt
      flew = false
    }
    was = p.mode
    leapt = leaping
    if (hit) {
      assert.equal(hit, foe)
      assert.ok(once, 'one pounce hit twice')
      once = false
      r.hits++
      r.first ??= i * dt
    }
  }
  return r
}
const circling = (foe: Foe, x: number, z: number, r: number, speed: number) => (t: number) => {
  const a = (t * speed) / r
  foe.vel.set(-Math.sin(a) * speed, 0, Math.cos(a) * speed)
  foe.pos.set(x + Math.cos(a) * r, 0.0052, z + Math.sin(a) * r)
}

test('it reaches one that sits still 20 cm away within a few seconds', () => {
  for (let seed = 1; seed <= 6; seed++)
    for (const skill of [0.2, 0.5, 1]) {
      const r = fight(brawler(seed, skill), near(), 9)
      assert.ok(r.first !== null, `seed ${seed}, skill ${skill}: no hit`)
    }
})
test('it warns before each leap, leaps from near by, and takes its time after it', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const r = fight(brawler(seed), near(), 25)
    assert.ok(r.leaps >= 3, r.leaps + ' leaps')
    for (const s of r.crouch) assert.ok(s > 0.3 && s < 0.8, `crouched for ${s.toFixed(2)} s`)
    for (const s of r.pause) assert.ok(s > 1.2, `only ${s.toFixed(2)} s between two`)
    for (const d of r.from) assert.ok(d > 0.03 && d < 0.11, `leapt from ${(d * 100).toFixed(1)} cm`)
  }
})
test('one that keeps running gets away a good part of the time, more often from a clumsy one', () => {
  const rate = (skill: number) => {
    let hits = 0,
      leaps = 0
    for (let seed = 1; seed <= 3; seed++) {
      const foe = near(),
        r = fight(brawler(seed, skill, OPEN), foe, 20, circling(foe, OPEN[0], OPEN[2], 0.07, 0.18))
      hits += r.hits
      leaps += r.leaps
    }
    assert.ok(leaps > 15, leaps + ' leaps')
    return hits / leaps
  }
  const dull = rate(0.1),
    fair = rate(0.5),
    keen = rate(1)
  assert.ok(fair > 0.1 && fair < 0.75, `hits ${Math.round(fair * 100)}%`)
  assert.ok(dull < keen, `${dull} and ${keen}`)
})
test('it does nothing to one that is safe', () => {
  const foe = {...near(), safe: true}
  foe.pos.set(HOME[0] + 0.05, 0.0052, HOME[2])
  const r = fight(brawler(3), foe, 12)
  assert.equal(r.hits + r.leaps, 0)
})
test('a recorded rival cannot pounce through a thin wall or hit while leaping away', () => {
  const wall = new MeshBVH(new T.PlaneGeometry(1, 1).toNonIndexed())
  for (const z of [-0.008, 0.004, 0.02]) {
    const b = createBrawler({bvh: wall, pose: {at: [0, 0.0052, 0.012], q: [0, 0, 0, 1]}})
    b.player.leaping = true
    b.player.vel.set(0, 0, -0.2)
    const foe = other(0, z)
    assert.equal(b.step(dt, [foe]), z === 0.004 ? foe : null)
  }
})
test('it goes for the nearest one that is not safe', () => {
  const b = brawler(2),
    safe = {...near(), id: 1, safe: true},
    foe = near()
  safe.pos.set(HOME[0] - 0.05, 0.0052, HOME[2])
  let hit: Foe | null = null
  for (let i = 0; i < 900 && !hit; i++) hit = b.step(dt, [safe, foe])
  assert.equal(hit, foe)
})
test('it reaches one at the very edge of the table and does not go over it', () => {
  for (const [x, z] of [
    [EDGE[0] - 0.005, 0.1],
    [0, EDGE[1] - 0.005],
  ]) {
    let hits = 0
    for (const seed of [1, 2]) {
      const b = brawler(seed, 0.5, [x * 0.85, 0.0052, z * 0.8])
      hits += fight(b, other(x, z), 15, () => assert.ok(b.pos.y > 0)).hits
    }
    assert.ok(hits > 1, hits + ' hits')
  }
})
test('it survives a knock at any moment, waits half a second, and comes back', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const b = brawler(seed),
      foe = near()
    fight(b, foe, 0.4 + seed * 0.35)
    b.knock(new V(0.5 * (seed % 2 ? 1 : -1), 0.8, 0.1))
    assert.equal(b.at().mode, 'air')
    let n = 0
    while (b.player.mode !== 'ground' && n++ < 400) b.step(dt, [foe])
    assert.ok(n < 400)
    const r = fight(b, foe, 0.4)
    assert.equal(r.leaps + r.crouch.length, 0)
    assert.ok(b.at().speed < 0.05)
    assert.ok(!b.player.charging)
    assert.ok(fight(b, foe, 14).hits > 0, 'seed ' + seed + ' did not come back')
  }
})
test('a hard knock over the edge ends on the table again', () => {
  const b = brawler(4, 0.5, [-0.245, 0.0052, 0.45]),
    foe = near()
  fight(b, foe, 0.1)
  b.knock(new V(0, 0.6, 0.9))
  let below = false
  fight(b, foe, 9, () => {
    below ||= b.pos.y < -0.01
  })
  assert.ok(below, 'it never fell')
  assert.ok(b.pos.y > 0)
})
test('once beaten it comes down and lies there for good', () => {
  for (const air of [false, true]) {
    const b = brawler(5),
      foe = near()
    fight(b, foe, 1)
    if (air) b.knock(new V(0.3, 0.6, 0))
    b.beaten()
    fight(b, foe, 1.5)
    const at = b.pos.clone(),
      q = b.at().q
    assert.equal(b.at().mode, 'ground')
    const r = fight(b, foe, 4)
    assert.equal(r.leaps, 0)
    assert.ok(at.distanceTo(b.pos) < 1e-9)
    assert.deepEqual(b.at().q, q)
    b.knock(new V(1, 1, 1))
    assert.equal(b.at().mode, 'ground')
  }
})
for (const seed of [1, 2, 3, 4])
  test('a minute of chasing somebody all over the table, knocked now and then, seed ' + seed, () => {
    const random = seeded(seed + 40),
      b = brawler(seed, seed / 4),
      foe = near(),
      point = new V()
    let off = 0,
      inside = 0,
      next = 9,
      steps = 0
    const r = fight(b, foe, 60, t => {
      if (steps++ % 600 === 0) {
        const a = random() * 6.28
        foe.pos.set(
          T.MathUtils.clamp(b.pos.x + Math.cos(a) * 0.35, -0.85, 0.85),
          0.0052,
          T.MathUtils.clamp(b.pos.z + Math.sin(a) * 0.35, -0.47, 0.47),
        )
      }
      if (t > next) {
        next += 9
        b.knock(new V(random() - 0.5, 0.7, random() - 0.5))
      }
      if (Math.abs(b.pos.x) > EDGE[0] + 0.006 || Math.abs(b.pos.z) > EDGE[1] + 0.006 || b.pos.y < 0) off++
      if (b.player.mode === 'ground' && !b.player.climb && b.player.closest(b.pos, point).distanceTo(b.pos) < 0.003)
        inside++
    })
    assert.ok(r.leaps > 2, r.leaps + ' leaps')
    assert.ok(off < 240, off + ' frames off the table')
    assert.equal(inside, 0)
  })
test('bad numbers do not get into it', () => {
  const b = brawler(6),
    foe = near(),
    bad = {...near(), id: 9, pos: new V(NaN, 0, 0)}
  b.knock(new V(NaN, 1, 0))
  for (let i = 0; i < 300; i++) {
    b.step(i % 7 ? dt : i % 2 ? 0 : 4, [bad, foe])
    assert.ok(b.at().at.every(Number.isFinite))
  }
})

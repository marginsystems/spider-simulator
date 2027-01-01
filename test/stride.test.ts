import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSpider, headDistance, RIDE} from '../src/spider.ts'
import {QUICKEST, LONGEST} from '../src/stride.ts'
import type {Leg, LimbSize, Pose} from '../src/spider.ts'

const V = T.Vector3,
  s = createSpider({density: 0.01}),
  flat = (p: T.Vector3, out: T.Vector3) => out.copy(p).setY(0),
  v = new V()

function stand(size = 1) {
  s.root.scale.setScalar(0.001 * size)
  s.root.position.set(0, RIDE * 0.001 * size, 0)
  s.root.quaternion.identity()
  s.plant(flat)
  v.set(0, 0, 0)
  for (let i = 0; i < 30; i++) go(1 / 60)
  s.stride.taken()
}
function go(dt: number, more: Partial<Pose> = {}) {
  s.root.position.addScaledVector(v, dt)
  s.update(dt, {grounded: true, velocity: v, surface: flat, roam: true, ...more})
}
const tip = (l: Leg) => new V(0, l.bone[2], 0).applyMatrix4(l.bones[2].matrix).add(s.body.position)

function walk(speed: number, hz: number, seconds = 1.5, turn = 0) {
  stand()
  v.set(Math.sin(turn), 0, Math.cos(turn)).multiplyScalar(speed)
  const dt = 1 / hz,
    was = s.legs.map(l => l.planted.clone()),
    down = s.legs.map(() => true),
    each = s.legs.map(() => 0),
    peak = s.legs.map(() => -1)
  let lift = 0,
    slide = 0,
    held = 0,
    steps = 0,
    raised = 0,
    frames = 0,
    low = Infinity,
    high = -Infinity,
    gap = 0,
    jump = 0,
    flat = 0
  const last = s.legs.map(l => l.foot.clone())
  for (let i = 0; i < hz * seconds; i++) {
    go(dt)
    const n = s.stride.taken()
    s.legs.forEach((l, k) => {
      const end = tip(l)
      if (i > hz * 0.4) {
        lift = Math.max(lift, l.lift || 0)
        if (l.step >= 1 && !down[k]) {
          each[k]++
          if (peak[k] >= 0 && peak[k] < 1) flat++
        }
        jump = Math.max(jump, l.foot.distanceTo(last[k]))
        if (l.step >= 1) {
          gap = Math.max(gap, Math.abs(end.y + RIDE))
          if (down[k]) {
            slide += l.planted.distanceTo(was[k])
            held++
          }
        }
        if (k === 0) {
          low = Math.min(low, l.foot.z)
          high = Math.max(high, l.foot.z)
        }
      }
      if (l.step < 1)
        peak[k] = down[k] ? (i > hz * 0.4 ? l.lift || 0 : -1) : peak[k] < 0 ? -1 : Math.max(peak[k], l.lift || 0)
      down[k] = l.step >= 1
      was[k].copy(l.planted)
      last[k].copy(l.foot)
    })
    if (i > hz * 0.4) {
      steps += n
      frames++
      if (s.legs.some(l => (l.lift || 0) > 1)) raised++
    }
  }
  return {
    lift,
    slide: slide / Math.max(1, held) / dt / speed,
    cadence: steps / 8 / (frames * dt),
    raised: raised / frames,
    stroke: high - low,
    gap,
    jump,
    flat,
    least: Math.min(...each),
  }
}

test('every step shows a raised foot, however slowly the frames come', () => {
  for (const hz of [144, 90, 60, 45, 40, 33, 30, 27, 24, 20])
    for (const speed of [0.12, 0.2, 0.25]) {
      const w = walk(speed, hz),
        say = `${speed} m/s at ${hz} frames a second: ${JSON.stringify(w)}`
      assert.ok(w.lift > 2.2, say)
      assert.ok(w.cadence > 4 && w.cadence < 1 / QUICKEST + 1, say)
      assert.ok(w.raised > 0.45, say)
      assert.ok(w.least > 2, say)
      assert.equal(w.flat, 0, say)
      assert.ok(w.stroke > 4, say)
      assert.ok(w.gap < 0.5, say)
    }
})

test('feet that stand stay where they were put while the legs can keep up', () => {
  for (const hz of [144, 60, 30])
    for (const speed of [0.04, 0.056, 0.08]) {
      const w = walk(speed, hz, 2)
      assert.ok(w.slide < 0.05, `${speed} m/s at ${hz}: feet slide at ${w.slide} of the speed`)
      assert.ok(w.cadence > 2, `${speed} m/s at ${hz}: ${w.cadence} steps a second`)
    }
  const run = walk(0.2, 60)
  assert.ok(run.slide < 0.3, `at full speed feet slide at ${run.slide} of the speed`)
  assert.ok(run.stroke > LONGEST * 0.85)
  assert.ok(run.jump < 5, `a foot jumps ${run.jump} mm in one frame`)
})

test('a smaller spider takes the same steps in its own measure', () => {
  stand(0.77)
  v.set(0, 0, 0.5)
  let lift = 0,
    far = 0
  for (let i = 0; i < 90; i++) {
    go(1 / 60, {sparing: true})
    for (const l of s.legs) {
      lift = Math.max(lift, l.lift || 0)
      far = Math.max(far, Math.hypot(l.foot.x - l.rest.x, l.foot.z - l.rest.z))
    }
  }
  assert.ok(lift > 3 && s.stride.taken() > 60)
  assert.ok(far < 7, `a foot strays ${far} mm`)
  stand()
})

test('when it stops, the feet come to rest and stay there', () => {
  for (const hz of [20, 60]) {
    stand()
    const want = new V(0, 0, 0.2)
    for (let i = 0; i < hz * 0.7; i++) {
      v.lerp(want, 1 - Math.exp(-13 / hz))
      go(1 / hz)
    }
    want.set(0, 0, 0)
    for (let i = 0; i < hz; i++) {
      v.lerp(want, 1 - Math.exp(-18 / hz))
      if (v.length() < 0.006) v.set(0, 0, 0)
      go(1 / hz)
    }
    const feet = s.legs.map(l => l.planted.clone())
    for (let i = 0; i < hz; i++) {
      go(1 / hz)
      s.legs.forEach((l, k) => {
        assert.ok(l.step >= 1 && l.planted.distanceTo(feet[k]) < 1e-9, `leg ${k} still steps`)
        assert.ok(l.foot.distanceTo(l.rest) < 2.6, `leg ${k} rests ${l.foot.distanceTo(l.rest)} mm off`)
      })
    }
    assert.ok(Math.abs(s.stride.beat) < 0.01)
  }
})

test('a paused frame holds the legs, and after a leap they walk on', () => {
  stand()
  v.set(0, 0, 0.2)
  for (let i = 0; i < 40; i++) go(1 / 60)
  const held = s.legs.map(l => l.foot.clone())
  const kept = v.clone()
  v.set(0, 0, 0)
  go(0)
  s.legs.forEach((l, k) => assert.ok(l.foot.distanceTo(held[k]) < 1e-6, `leg ${k} moved while paused`))
  v.copy(kept)
  for (let i = 0; i < 20; i++) go(1 / 60, {grounded: false, flight: i / 20})
  s.stride.taken()
  for (let i = 0; i < 40; i++) go(1 / 60)
  assert.ok(s.stride.taken() > 24)
  for (const l of s.legs) assert.ok(Number.isFinite(l.foot.length()) && l.foot.distanceTo(l.rest) < 8)
})

test('a foot in the air goes on along its way when the spider stops short', () => {
  stand()
  v.set(0, 0, 0.2)
  for (let i = 0; i < 40; i++) go(1 / 60)
  for (let i = 0; i < 10 && !s.legs.some(l => l.step > 0.3 && l.step < 0.7); i++) go(1 / 60)
  const up = s.legs.filter(l => l.step < 1)
  assert.ok(up.length)
  const was = up.map(l => l.foot.clone())
  v.set(0, 0, 0)
  go(1 / 2000)
  up.forEach((l, k) => assert.ok(l.foot.distanceTo(was[k]) < 0.25, `a foot jumps ${l.foot.distanceTo(was[k])} mm`))
})

interface Bead {
  p: T.Vector3
  r: number
  k: number
  t: number
}
function beads(bones: T.Object3D[], parts: LimbSize[], from: number) {
  const all: Bead[] = []
  bones.forEach((g, k) => {
    const {len, r0, r1} = parts[k]
    for (let i = 0; i <= 9; i++) {
      const t = i / 9
      if (!k && t <= from) continue
      all.push({
        p: new V(0, t * len, 0).applyMatrix4(g.matrix),
        r: (r0 + (r1 - r0) * t) * (1 + 0.16 * Math.sin(t * Math.PI)),
        k,
        t,
      })
    }
  })
  return all
}
function room() {
  const legs = s.legs.map(l => beads(l.bones, l.parts, 0.42)),
    palps = s.palps.flatMap(p => beads(p.bones, p.parts, -1))
  let least = 9
  const near = (a: Bead[], b: Bead[]) => {
    for (const x of a) for (const y of b) least = Math.min(least, x.p.distanceTo(y.p) - x.r - y.r)
  }
  legs.forEach((a, i) => {
    if (i < 6) near(a, legs[i + 2])
    if (i < 2) near(a, palps)
    for (const b of a) {
      if (b.k || b.t > 0.5) least = Math.min(least, headDistance(b.p) - b.r)
      for (const [x, y, z, r] of s.eyeballs)
        least = Math.min(least, Math.hypot(b.p.x - x * s.legs[i].side, b.p.y - y, b.p.z - z) - b.r - r - 0.3)
    }
  })
  return least
}

test('legs keep clear of each other, the feelers, the head and the eyes', () => {
  const cases: [speed: number, turn: number, hz: number][] = []
  for (const speed of [0.056, 0.1, 0.14, 0.17, 0.2, 0.25]) for (const hz of [60, 30]) cases.push([speed, 0, hz])
  for (let k = 1; k < 8; k++) cases.push([0.2, (k * Math.PI) / 4, 60])
  for (const [speed, turn, hz] of cases) {
    stand()
    const want = new V(Math.sin(turn), 0, Math.cos(turn)).multiplyScalar(speed)
    let least = 9
    for (let i = 0; i < hz * 1.1; i++) {
      v.lerp(i < hz * 0.7 ? want : new V(), 1 - Math.exp(-(i < hz * 0.7 ? 13 : 18) / hz))
      go(1 / hz)
      if (i % 2 === 0) least = Math.min(least, room())
    }
    assert.ok(least > 0, `${speed} m/s toward ${turn.toFixed(2)} at ${hz}: limbs cross by ${-least} mm`)
  }
})

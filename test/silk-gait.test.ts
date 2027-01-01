import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSpider, RIDE} from '../src/spider.ts'
import type {Leg, Riding} from '../src/spider.ts'
import type {Claw, Gait} from '../src/silk-gait.ts'
import {createSway} from '../src/sway.ts'

const V = T.Vector3,
  floor = (p: T.Vector3, out: T.Vector3) => out.copy(p).setY(0)
function rig(from = new V(0, 0.5, 0), to = new V(0, 0.5, 0.5), n = 24) {
  const points = Array.from({length: n}, (_, i) => new V().lerpVectors(from, to, i / (n - 1))),
    size = points.map(p => p.distanceTo(from)),
    sway = createSway({points, size, length: size.at(-1)!})
  const spider = createSpider({density: 0}),
    {root, legs, gait} = spider,
    dir = to.clone().sub(from).normalize(),
    up = new V(0, -1, 0).addScaledVector(dir, dir.y).normalize(),
    base = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new V().crossVectors(up, dir), up, dir))
  const riding: Riding & {hang: number} = {line: sway, at: 0.1, hang: 1, zip: 0, charge: 0},
    was = new V(),
    vel = new V()
  let pace = 0
  function step(dt: number, speed = 0, give: T.Vector3 | null = null) {
    was.copy(root.position)
    pace += Math.max(-3 * dt, Math.min(3 * dt, speed - pace))
    riding.at += pace * dt
    if (give) sway.bear(riding.at, give)
    sway.step(dt)
    sway.at(riding.at, root.position).addScaledVector(up, 0.009)
    root.quaternion.copy(base)
    vel.subVectors(root.position, was).divideScalar(dt)
    spider.update(dt, {riding, grounded: false, velocity: vel, surface: floor})
    root.updateMatrixWorld(true)
  }
  sway.rest(0.1, root.position).addScaledVector(up, 0.009)
  root.quaternion.copy(base)
  root.updateMatrixWorld(true)
  spider.plant(p => p)
  const tip = (leg: Leg) => new V(0, leg.bone[2], 0).applyMatrix4(leg.bones[2].matrixWorld),
    off = (f: Claw) => tip(f.leg).distanceTo(sway.at(f.a, new V())) * 1000
  return {spider, sway, riding, step, off, tip, gait, legs, root}
}
const holding = (gait: Gait) => gait.feet.filter(f => f.on && f.k >= 1)

test('a claw that holds never slides along the silk, up, down, turning back and hanging still, at any frame rate', () => {
  for (const hz of [30, 60, 144])
    for (const [from, to] of [
      [new V(0, 0.5, 0), new V(0, 0.5, 0.6)],
      [new V(0, 0.8, 0), new V(0, 0.2, 0.3)],
    ]) {
      const {step, gait, off} = rig(from, to)
      let few = 0,
        all = 0,
        frames = 0,
        swings = 0
      const was = new Map<Claw, number | null>()
      for (const [time, speed] of [
        [0.4, 0],
        [1.2, 0.19],
        [0.3, -0.19],
        [0.15, 0.19],
        [0.15, -0.19],
        [0.4, 0.19],
        [1, 0],
      ])
        for (let i = 0; i < time * hz; i++) {
          step(1 / hz, speed)
          frames++
          const held = holding(gait)
          if (frames > hz * 0.3) {
            if (held.length < 2) few++
            all += held.length
          }
          for (const f of gait.feet) {
            const a = f.on && f.k >= 1 ? f.a : null
            if (a !== null)
              assert.ok(off(f) < 0.6, `${hz} Hz: the claw of pair ${f.leg.row + 1} is ${off(f)} mm off its hold`)
            if (a !== was.get(f) && a !== null) swings++
            was.set(f, a)
          }
        }
      assert.ok(
        few / frames < 0.02 && all / (frames - hz * 0.3) > 4.4,
        `most legs carry it: ${few} of ${frames}, ${all / (frames - hz * 0.3)}`,
      )
      assert.ok(swings > 40, 'and all of them take turns')
    }
})

test('the legs of a pair take turns, and at rest nearly all of them hold with a small shift now and then', () => {
  const {step, gait} = rig(new V(0, 0.5, 0), new V(0, 0.5, 0.79))
  for (let i = 0; i < 60; i++) step(1 / 60, 0.19)
  let both = 0,
    n = 0
  for (let i = 0; i < 90; i++) {
    step(1 / 60, 0.19)
    for (let row = 0; row < 4; row++) {
      n++
      if (gait.feet[row * 2].k < 1 && gait.feet[row * 2 + 1].k < 1) both++
    }
  }
  assert.ok(both / n < 0.08, 'both feet of a pair off at once: ' + both / n)
  for (let i = 0; i < 60; i++) step(1 / 60)
  let held = 0,
    shifts = 0,
    up: number | boolean = 0
  for (let i = 0; i < 900; i++) {
    step(1 / 60)
    const h = holding(gait).length
    held += h
    if (h < 8 && !up) shifts++
    up = h < 8
  }
  assert.ok(held / 900 > 7.6 && held < 7200, 'it hangs by its claws: ' + held / 900)
  assert.ok(shifts >= 3 && shifts < 14, 'and is not frozen: ' + shifts)
})

test('claws, body and drawn silk agree while the strand is bent by a weight', () => {
  const {step, gait, off, sway, riding} = rig()
  for (let i = 0; i < 90; i++) step(1 / 60, 0.1, new V(0, -0.012 * Math.min(1, i / 20), 0))
  for (const f of holding(gait)) assert.ok(off(f) < 0.6)
  const grip = sway.at(riding.at, new V())
  assert.ok(Math.min(...sway.drawn().map(p => p.distanceTo(grip))) < 0.002, 'the silk is drawn through its claws')
  assert.ok(grip.y < sway.rest(riding.at, new V()).y - 0.011)
})

test('catching the strand the front legs hold first, and none of them jumps there', () => {
  const {spider, sway, riding, root, tip, gait, step} = rig(),
    vel = new V(0, -1, 0)
  riding.flying = true
  for (let i = 0; i < 30; i++) {
    spider.update(1 / 120, {
      grounded: false,
      velocity: vel,
      surface: floor,
      flight: 0.5,
      feel: {at: sway.at(0.1, new V()), k: Math.min(1, i / 20)},
    })
    root.updateMatrixWorld(true)
  }
  const order: Claw[] = []
  const was = gait.feet.map(f => tip(f.leg))
  for (let i = 0; i < 40; i++) {
    step(1 / 120)
    gait.feet.forEach((f, n) => {
      const now = tip(f.leg)
      assert.ok(now.distanceTo(was[n]) < 0.0065, 'a leg moved ' + now.distanceTo(was[n]) * 1000 + ' mm in one frame')
      was[n] = now
      if (f.k >= 1 && !order.includes(f)) order.push(f)
    })
  }
  assert.equal(order.length, 8)
  assert.deepEqual(
    order.slice(0, 2).map(f => f.leg.row),
    [0, 0],
  )
  assert.equal(order.at(-1)!.leg.row, 3)
})

test('stepping onto the silk from the floor, the last feet stand until the first ones hold', () => {
  const {spider, gait, riding, root, sway} = rig(new V(0, 0.001, 0), new V(0, 0.001, 0.5))
  sway.free()
  root.position.set(0, RIDE / 1000, -0.013)
  root.quaternion.identity()
  root.updateMatrixWorld(true)
  spider.plant(floor)
  riding.hang = 0
  for (let i = 0; i < 20; i++) spider.update(1 / 60, {grounded: true, velocity: new V(), surface: floor})
  root.updateMatrixWorld(true)
  for (let i = 0; i < 90; i++) {
    riding.at = -0.013 + (i / 60) * 0.06
    root.position.z = riding.at
    spider.update(1 / 60, {riding, grounded: false, velocity: new V(0, 0, 0.06), surface: floor})
    root.updateMatrixWorld(true)
    const ground = gait.feet.filter(f => !f.on && f.k >= 1).length,
      silk = holding(gait).length
    assert.ok(ground + silk >= 3, `frame ${i}: ${ground} feet stand and ${silk} hold`)
    for (const f of gait.feet)
      if (!f.on && f.k >= 1) assert.ok(Math.abs(f.leg.foot.y + RIDE) < 0.12, 'a foot on the floor stays on it')
  }
  assert.ok(holding(gait).length >= 4, 'then the silk carries it')
})

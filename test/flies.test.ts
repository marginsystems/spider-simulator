import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {shape} from '../tools/table.ts'
import type {Fly, Flies, Hunter} from '../src/flies.ts'

type Brush = Partial<CanvasRenderingContext2D>
interface Bench {
  createElement(name: 'canvas'): {getContext(kind: '2d'): Brush | null}
}

;(globalThis as {document?: Bench}).document ??= {
  createElement: () => ({
    getContext: () =>
      new Proxy<Brush>(
        {},
        {get: (_, k) => (k === 'createLinearGradient' ? () => ({addColorStop() {}}) : () => {}), set: () => true},
      ),
  }),
}
const {createFlies} = await import('../src/flies.ts'),
  {UNIT} = await import('../src/bottle.ts')

const V = T.Vector3,
  FAR = new V(0, -9, 0),
  dt = 1 / 60
function table() {
  const parts = [
      new T.PlaneGeometry(1.8, 1).rotateX(-Math.PI / 2),
      new T.SphereGeometry(0.09, 24, 16).translate(-0.45, 0.05, 0.2),
      ...[-0.3, 0, 0.3].map(x => new T.CylinderGeometry(0.07, 0.07, 0.22, 20).translate(x, 0.11, 0)),
    ],
    all: number[] = []
  for (const g of parts) all.push(...g.toNonIndexed().attributes.position.array)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(all, 3))
  return new MeshBVH(g)
}
const bvh = table(),
  quat = new T.Quaternion(),
  ray = new T.Ray()
let clock = 0
const step = (
  F: Flies,
  spider = FAR,
  how: Partial<Hunter> = {},
  caught: (pos: T.Vector3, fly: Fly) => void = () => {},
  scared: () => void = () => {},
) => F.update(dt, (clock += dt), spider, {airborne: false, speed: 0, mouth: spider, quat, ...how}, caught, scared)
function seeded<R>(n: number, run: () => R) {
  const was = Math.random
  let s = n
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647
  try {
    return run()
  } finally {
    Math.random = was
  }
}

test('flies fly round things, not through them', () =>
  seeded(5, () => {
    const F = createFlies(new T.Scene(), bvh, 12),
      last = F.flies.map(() => new V())
    F.reset()
    let trips = 0,
      through = 0,
      fastest = 0
    const was = F.flies.map(() => 1),
      bad = F.flies.map(() => false)
    for (let i = 0; i < 60 * 240; i++) {
      F.flies.forEach((f, k) => last[k].copy(f.pos))
      step(F)
      F.flies.forEach((f, k) => {
        const d = ray.direction.subVectors(f.pos, last[k]).length()
        fastest = Math.max(fastest, d / dt)
        if (d > 1e-7) {
          ray.origin.copy(last[k])
          ray.direction.divideScalar(d)
          const h = bvh.raycastFirst(ray, T.DoubleSide)
          if (h && h.distance < d) bad[k] = true
        }
        if (f.trip >= 1 && was[k] < 1) {
          trips++
          if (bad[k]) through++
          bad[k] = false
        }
        was[k] = f.trip
      })
    }
    assert.ok(trips > 150, 'only ' + trips + ' trips')
    assert.ok(through / trips < 0.04, `${through} of ${trips} trips go through something`)
    assert.ok(fastest < 3, 'a fly does ' + fastest.toFixed(1) + ' m/s')
  }))

test('in the real kitchen they do not cut through a rim either', async () => {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(await shape(), 3))
  const kitchen = new MeshBVH(g)
  seeded(9, () => {
    const F = createFlies(new T.Scene(), kitchen, 18),
      last = F.flies.map(() => new V()),
      was = F.flies.map(() => 1),
      bad = F.flies.map(() => false)
    F.reset()
    let trips = 0,
      through = 0
    for (let i = 0; i < 60 * 60 * 25; i++) {
      F.flies.forEach((f, k) => last[k].copy(f.pos))
      step(F)
      F.flies.forEach((f, k) => {
        const d = ray.direction.subVectors(f.pos, last[k]).length()
        if (d > 1e-7 && d < 0.1) {
          ray.origin.copy(last[k])
          ray.direction.divideScalar(d)
          const h = kitchen.raycastFirst(ray, T.DoubleSide)
          if (h && h.distance < d) bad[k] = true
        }
        if (f.trip >= 1 && was[k] < 1) {
          trips++
          if (bad[k]) through++
          bad[k] = false
        }
        was[k] = f.trip
      })
    }
    assert.ok(trips > 1500, 'only ' + trips + ' trips')
    assert.ok(through / trips < 0.005, `${through} of ${trips} trips go through a rim`)
  })
})

test('a new fly comes in from the room and does not grow out of the table', () =>
  seeded(7, () => {
    const F = createFlies(new T.Scene(), bvh, 4)
    F.reset()
    assert.ok(
      F.flies.every(f => f.pop === 1),
      'they grow at the start of a round',
    )
    const f = F.flies[0]
    let caught = 0
    step(F, f.pos.clone(), {}, () => caught++)
    assert.equal(caught, 1)
    assert.equal(f.alive, false)
    let wait = 0
    while (!f.alive && wait++ < 600) step(F)
    assert.ok(
      f.trip < 1 && Math.hypot(f.pos.x / 0.9, f.pos.z / 0.5) > 1.2 && f.pos.y > 0.25,
      'starts at ' + f.pos.toArray().map(x => x.toFixed(2)),
    )
    let size = 0
    while (f.trip < 1 && wait++ < 900) {
      step(F)
      if (f.pos.distanceTo(f.home) > 0.2) size = f.pop
    }
    assert.equal(size, 1, 'still growing near the table')
    assert.ok(wait * dt < 7, 'back after ' + (wait * dt).toFixed(1) + ' s')
  }))

test('with every way blocked a fly stays where it is', () =>
  seeded(11, () => {
    const all: T.BufferGeometry[] = [new T.PlaneGeometry(1.8, 1).rotateX(-Math.PI / 2)]
    for (const x of [-0.6, -0.2, 0.2, 0.6])
      for (const z of [-0.3, 0, 0.3]) all.push(new T.BoxGeometry(0.3, 0.28, 0.24).translate(x, 0.13, z))
    const jars = new T.BufferGeometry()
    jars.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        all.flatMap(g => [...g.toNonIndexed().attributes.position.array]),
        3,
      ),
    )
    const F = createFlies(new T.Scene(), new MeshBVH(jars), 1),
      f = F.flies[0]
    F.reset()
    f.pos.set(0.2, 0.0037, 0)
    f.home.copy(f.pos)
    f.up.set(0, 1, 0)
    f.stay = 0
    const was = f.pos.clone()
    for (let i = 0; i < 600; i++) step(F)
    assert.ok(
      f.pos.distanceTo(was) < UNIT * 4.5 && f.home.distanceTo(was) < 1e-9 && f.trip === 1 && f.up.y === 1,
      'it left through the glass',
    )
  }))

test('a startled fly gets away fast and never towards the spider', () => {
  for (let k = 1; k <= 12; k++)
    seeded(k * 97, () => {
      const F = createFlies(new T.Scene(), bvh, 6)
      F.reset()
      const f = F.flies[0],
        angle = k * 1.7,
        spider = f.pos.clone().add(new V(Math.sin(angle) * 0.06, 0, Math.cos(angle) * 0.06))
      let scares = 0,
        n = 0
      while (!scares && n++ < 120)
        step(
          F,
          spider,
          {speed: 0.19},
          () => assert.fail('caught'),
          () => scares++,
        )
      assert.ok(scares, 'never saw it')
      const start = f.pos.clone(),
        gap = start.distanceTo(spider)
      let least = 9
      for (let i = 0; i < 12; i++) {
        step(F, spider, {speed: 0}, () => assert.fail('caught'))
        least = Math.min(least, f.pos.distanceTo(spider))
      }
      assert.ok(
        f.pos.distanceTo(start) > 0.05,
        `only ${(f.pos.distanceTo(start) * 100).toFixed(1)} cm away after a fifth of a second`,
      )
      assert.ok(least > gap - 0.004, `came ${((gap - least) * 1000).toFixed(0)} mm closer`)
    })
})

test('cornered at the edge of the table a fly goes up first, not into the jaws', () => {
  let short = 0
  for (let k = 1; k <= 60; k++)
    seeded(k * 41, () => {
      const F = createFlies(new T.Scene(), bvh, 3),
        f = F.flies[0]
      F.reset()
      F.place(f, {home: [k % 2 ? 0.77 : -0.77, 0.004, k % 4 < 2 ? 0.41 : -0.41], up: [0, 1, 0]})
      const spider = f.pos.clone().multiplyScalar(0.93).setY(f.pos.y),
        gap = f.pos.distanceTo(spider)
      F.leave(f, spider, true)
      let least = 9
      for (let i = 0; i < 12; i++) {
        step(F, spider, {}, (p, o) => assert.notEqual(o, f, 'caught'))
        least = Math.min(least, f.pos.distanceTo(spider))
      }
      assert.ok(least > gap - 0.005, `came ${((gap - least) * 1000).toFixed(0)} mm closer`)
      assert.ok(f.arch <= 1)
      if (f.pos.distanceTo(spider) <= gap * 1.5) short++
    })
  assert.ok(short <= 2, short + ' of 60 did not get far enough')
})

test('flies are all drawn once, and then only where they can be seen', () =>
  seeded(3, () => {
    const F = createFlies(new T.Scene(), bvh, 3),
      meshes: T.Object3D[] = []
    F.flies.forEach(f => f.g.traverse((o: T.Object3D & {isMesh?: true}) => o.isMesh && meshes.push(o)))
    F.reset()
    step(F)
    assert.ok(
      meshes.every(m => !m.frustumCulled),
      'the first picture leaves one out',
    )
    step(F)
    assert.ok(
      meshes.every(m => m.frustumCulled),
      'still drawn behind your back',
    )
  }))

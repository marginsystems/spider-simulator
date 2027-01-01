import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import type {Fly, Flies, Hunter} from '../src/flies.ts'
import type {Act, Posed} from '../src/fly-moves.ts'

type Brush = Partial<CanvasRenderingContext2D>
interface Bench {
  createElement(name: 'canvas'): {getContext(kind: '2d'): Brush | null}
}
type Picture = T.SkinnedMesh & {
  onBeforeRender(renderer: null, scene: null, eye: T.Camera): void
  onBeforeShadow(): void
}
type Mark = T.Vector3 & {on?: boolean}
type Way = (F: Flies, f: Fly, home: number[]) => (d: number) => void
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
  {bottleFly, rigid, finish, blob, rod, JOINTS, LEGS, HEAD, HAUSTELLUM, BODY, WINGS, PARTS, FLOOR, UNIT} =
    await import('../src/bottle.ts'),
  {doing, createMoves, start, FRONT, HIND, FEED, WALK, SPELL} = await import('../src/fly-moves.ts')

const V = T.Vector3,
  FAR = new V(0, -9, 0),
  quat = new T.Quaternion(),
  dt = 1 / 60,
  lens = new T.PerspectiveCamera(34, 16 / 9, 0.001, 9),
  table = new MeshBVH(new T.PlaneGeometry(1.8, 1).rotateX(-Math.PI / 2))
const seeded = <R>(n: number, run: () => R) => {
  const was = Math.random
  let s = n
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647
  try {
    return run()
  } finally {
    Math.random = was
  }
}
function kitchen(count = 1, clock = 0) {
  const F = createFlies(new T.Scene(), table, count)
  F.reset()
  F.flies.forEach((f, i) => {
    F.place(f, {home: [-0.5 + i * 0.1, UNIT * 2, 0.1], up: [0, 1, 0]})
    f.stay = 1e9
  })
  return {
    F,
    get clock() {
      return clock
    },
    set clock(t) {
      clock = t
    },
    step(d = dt, spider = FAR, how: Partial<Hunter> = {}) {
      F.update(
        d,
        (clock += d),
        spider,
        {airborne: false, speed: 0, mouth: spider, quat, ...how},
        () => {},
        () => {},
      )
      return F.flies.map(f => {
        ;(f.g.children[0] as Picture).onBeforeRender(null, null, lens)
        return f.bones.boneMatrices
      })
    },
  }
}
const from = (m: Float32Array, n: number, to = new V()) => to.fromArray(m, n * 16 + 12),
  end = (m: Float32Array, n: number, long: number, to = new V()) =>
    to
      .fromArray(m, n * 16 + 8)
      .multiplyScalar(long)
      .add(new V().fromArray(m, n * 16 + 12))
const tip = (m: Float32Array, k: number, to?: T.Vector3) => end(m, LEGS + k * 4 + 3, JOINTS.legs[k >> 1].bone[3], to),
  when = (f: Pick<Fly, 'index' | 'phase'>, act: Act, t = 0) => {
    for (let n = 0; n < 60000; n++, t += 0.01) if (doing(f, t).act === act && doing(f, t).t < 0.02) return t
    assert.fail('it never does ' + act)
  }

test('the legs hold together, whatever a fly does', () =>
  seeded(3, () => {
    const K = kitchen(6)
    let least = 9,
      most = 0
    for (let i = 0; i < 60 * 40; i++) {
      if (i === 900) K.F.leave(K.F.flies[1], new V(-0.42, 0.004, 0.1), true)
      if (i === 1200) K.F.leave(K.F.flies[2], null)
      for (const m of K.step()) {
        for (const x of m) if (!Number.isFinite(x)) assert.fail('a part is nowhere')
        for (let k = 0; k < 6; k++) {
          const {bone, hip} = JOINTS.legs[k >> 1],
            at = hip
              .clone()
              .setX(hip.x * (k & 1 ? -1 : 1))
              .applyMatrix4(new T.Matrix4().fromArray(m, BODY * 16))
          assert.ok(from(m, LEGS + k * 4).distanceTo(at) < 1e-3, 'a leg is off its hip')
          for (let j = 0; j < 3; j++) {
            const gap = end(m, LEGS + k * 4 + j, bone[j]).distanceTo(from(m, LEGS + k * 4 + j + 1))
            assert.ok(gap < 0.06, `leg ${k} comes apart at joint ${j} by ${gap.toFixed(3)}`)
          }
        }
        for (let n = 0; n < PARTS - 1; n++) {
          const d = new T.Matrix4().fromArray(m, n * 16).determinant()
          least = Math.min(least, d)
          most = Math.max(most, d)
        }
      }
    }
    assert.ok(least > 0.7 && most < 2, `parts are squeezed: ${least.toFixed(2)} to ${most.toFixed(2)}`)
  }))

test('feet stand on the table and stay where they are until they step', () =>
  seeded(5, () => {
    const K = kitchen(6),
      at = K.F.flies.map(() => Array.from({length: 6}, (): Mark => new V()))
    let slid = 0,
      stood = 0,
      sunk = 0
    for (let i = 0; i < 60 * 40; i++)
      K.step().forEach((m, n) => {
        const f = K.F.flies[n]
        f.g.updateMatrixWorld(true)
        for (let k = 0; k < 6; k++) {
          const o = f.moves.feet[k],
            p = tip(m, k).applyMatrix4(f.g.matrixWorld),
            cleans = (k < 2 ? f.moves.front : k > 3 ? f.moves.hind : 0) > 0.01,
            still = o.held && o.t >= 1 && o.down >= 1 && !cleans && f.trip >= 1
          sunk = Math.min(sunk, p.y / UNIT)
          if (still && at[n][k].on) {
            stood++
            if (p.distanceTo(at[n][k]) > UNIT * 0.12) slid++
            assert.ok(Math.abs(p.y) < UNIT * 0.15, 'a foot stands ' + (p.y / UNIT).toFixed(2) + ' above the table')
          }
          at[n][k].copy(p).on = still
        }
      })
    assert.ok(stood > 20000, 'only ' + stood)
    assert.ok(slid / stood < 0.002, `${slid} of ${stood} times a standing foot slides`)
    assert.ok(sunk > -0.25, 'a foot goes ' + sunk.toFixed(2) + ' into the table')
  }))

test('nothing on a sitting fly jumps from one picture to the next', () =>
  seeded(7, () => {
    const K = kitchen(8),
      was: Float32Array[] = [],
      a = new V(),
      b = new V()
    let most = 0,
      body = 0,
      who = ''
    for (let i = 0; i < 60 * 60; i++)
      K.step().forEach((m, n) => {
        if (was[n])
          for (let p = 0; p < WINGS + 2; p++) {
            const d = end(m, p, 0.6, a).distanceTo(end(was[n], p, 0.6, b))
            if (p < LEGS || p >= WINGS) body = Math.max(body, d)
            if (d > most) {
              most = d
              who = `part ${p} of fly ${n} while it does ${doing(K.F.flies[n], K.clock).act}, ${doing(K.F.flies[n], K.clock).t.toFixed(2)} s in,`
            }
          }
        was[n] = m.slice()
      })
    assert.ok(most < 1.35, `${who} moves ${most.toFixed(2)} in one picture`)
    assert.ok(body < 0.4, `head, mouth, abdomen or a wing moves ${body.toFixed(2)} in one picture`)
  }))

test('it cleans its feet, its head and its wings, and drinks with its lips on the table', () => {
  const K = kitchen(1),
    [f] = K.F.flies,
    run = (act: Act, t: number) => {
      K.clock = when(f, act) - 0.5
      for (let i = 0; i < 30; i++) K.step()
      let m!: Float32Array
      for (let n = 0; n < 400; n++) {
        if (doing(f, K.clock).act === act && doing(f, K.clock).t >= t) return m
        ;[m] = K.step()
      }
      assert.fail(`it does not get to ${t} s of ${act}`)
    }
  let m = run(FRONT, 0.6)
  const right = tip(m, 0),
    left = tip(m, 1)
  assert.ok(
    right.z > 2.6 && left.z > 2.6 && right.x < 0.1 && left.x > -0.1 && right.distanceTo(left) < 1.1,
    'the front feet do not cross before the face',
  )
  m = run(FRONT, 1.3)
  assert.ok(Math.abs(m[HEAD * 16 + 1]) > 0.7, 'the head is not on its side')
  let high = -9
  for (let i = 0; i < 20; i++) {
    ;[m] = K.step()
    high = Math.max(high, tip(m, 0).y)
  }
  assert.ok(high > 0.5, 'the feet do not get over the head: ' + high.toFixed(2))
  m = run(HIND, 0.7)
  assert.ok(m[BODY * 16 + 9] < -0.25, 'the rear end is not up')
  assert.ok(tip(m, 4).z < -3 && tip(m, 5).z < -3 && tip(m, 4).distanceTo(tip(m, 5)) < 1.1, 'the hind feet do not rub')
  run(HIND, 1.2)
  high = -9
  for (let i = 0; i < 12; i++) {
    ;[m] = K.step()
    high = Math.max(high, tip(m, 4).y)
  }
  assert.ok(high > 0.2, 'the hind foot does not reach the wings: ' + high.toFixed(2))
  m = run(FEED, 1)
  const lips = end(m, HAUSTELLUM, 0.71).y
  assert.ok(Math.abs(lips - FLOOR) < 0.12, 'the lips are ' + (lips - FLOOR).toFixed(2) + ' above the table')
})

test('it takes a few steps now and then, never far, and the same ones for everybody', () => {
  const walk = (seed: number) =>
    seeded(seed, () => {
      const K = kitchen(4),
        way: string[] = []
      let far = 0,
        moved = 0
      for (let i = 0; i < 60 * 90; i++) {
        const was = K.F.flies.map(f => f.pos.clone())
        K.F.update(
          dt,
          (K.clock += dt),
          FAR,
          {airborne: false, speed: 0, mouth: FAR, quat},
          () => {},
          () => {},
        )
        K.F.flies.forEach((f, n) => {
          far = Math.max(far, f.pos.distanceTo(f.home))
          const d = f.pos.distanceTo(was[n])
          moved += d
          assert.ok(d < UNIT * 0.3, 'it slides')
        })
        if (i % 300 === 0)
          way.push(
            ...K.F.flies.map(f =>
              f.goal
                .toArray()
                .map(x => x.toFixed(6))
                .join(),
            ),
          )
      }
      return {far, moved, way}
    })
  const a = walk(1),
    b = walk(99)
  assert.ok(a.moved > UNIT * 60, 'they hardly walk: ' + (a.moved / UNIT).toFixed(0))
  assert.ok(a.far < UNIT * 4.5, 'one gets ' + (a.far * 1000).toFixed(1) + ' mm away')
  assert.deepEqual(a.way, b.way)
})

test('it lands on its feet with the wings still beating, and leaves the ground with its legs', () =>
  seeded(11, () => {
    const K = kitchen(1),
      [f] = K.F.flies,
      slow = 1 / 480
    f.pos.set(-0.3, 0.15, 0)
    K.F.leave(f, null, false, {home: [-0.5, UNIT * 2, 0.1], up: [0, 1, 0]})
    f.stay = 1e9
    let first = 0,
      spread = 0,
      all = 0,
      n = 0
    while (n++ < 4000 && !all) {
      K.step(slow)
      const on = f.moves.feet.filter(o => o.held).length
      if (on && !first && f.trip > 0.5) {
        first = K.clock
        spread = f.spread
        assert.ok(f.pos.y > UNIT * 2, 'it is down before it reaches out')
      }
      if (on === 6) all = K.clock
    }
    assert.ok(first && spread > 0.9, 'the wings stopped before it was down')
    assert.ok(all - first < 0.12, 'the last foot comes down ' + (all - first).toFixed(3) + ' s after the first')
    for (let i = 0; i < 480; i++) K.step(slow)
    assert.ok(f.spread < 0.05, 'the wings are not folded')
    K.F.leave(f, new V(-0.45, 0.004, 0.1), true)
    K.step(slow)
    assert.equal(f.moves.feet.filter(o => o.held).length, 6, 'it lets go before it jumps')
    let gone = 0
    while (gone < 1 && f.moves.feet.some(o => o.held)) {
      K.step(slow)
      gone += slow
    }
    assert.ok(gone > 0.008 && gone < 0.08, 'off after ' + gone.toFixed(3) + ' s')
  }))

test('a fly of one piece with two front legs, as in REMIX.md, still works', () => {
  const black = new T.Color(0, 0, 0),
    arm = (s: number) => finish(rod(new V(), new V(0.2 * s, -1, 1), 0.1, 0.05), black, 0, 0.4),
    model = rigid({
      body: finish(blob([0, 0, 0], [1, 1, 1]), black, 0, 0.4),
      fronts: [arm(1), arm(-1)],
      hips: [new V(0.4, -0.6, 0.6), new V(-0.4, -0.6, 0.6)],
    })
  assert.ok(model.body.attributes.skinIndex.count === model.body.attributes.position.count)
  const f: Posed = {
      index: 0,
      phase: 0,
      alive: true,
      trip: 1,
      time: 1,
      sat: 9,
      alarm: 0,
      held: 0,
      spread: 0,
      pop: 1,
      g: new T.Group(),
      up: new V(0, 1, 0),
      home: new V(),
      step: new V(),
      moves: start(),
    },
    out = new Float32Array(PARTS * 16),
    pose = createMoves(() => {})
  const t0 = when(f, FRONT)
  let low = 9,
    high = -9
  for (let t = 0; t < 0.8; t += dt) {
    pose(f, dt, t0 + t, model, out, 10)
    low = Math.min(low, out[LEGS * 16 + 9])
    high = Math.max(high, out[LEGS * 16 + 9])
  }
  assert.ok(high - low > 0.2, 'the front legs stand still')
  assert.ok(from(out, LEGS).distanceTo(model.hips[0]) < 0.1 && out.every(Number.isFinite))
})

test('a fly is one shape of a size the game can draw eighteen times', () => {
  const {body} = bottleFly(),
    n = body.index!.count / 3
  assert.ok(n > 15000 && n < 28000, n + ' triangles')
  assert.ok(body.attributes.skinIndex.array.every(x => x < PARTS))
  assert.ok(SPELL > 1 && WALK > 0)
})

test('its bristles are drawn from close by, and left out where they would be finer than the picture and in the shadow', () => {
  const k = kitchen(2),
    body = k.F.flies[0].g.children[0] as Picture,
    eye = new T.PerspectiveCamera(34, 16 / 9, 0.001, 9),
    all = body.geometry.index!.count
  k.step()
  const drawn = (far: number) => {
    eye.position.copy(body.parent!.position).y += far
    eye.updateMatrixWorld(true)
    body.onBeforeRender(null, null, eye)
    return Math.min(all, body.geometry.drawRange.count)
  }
  assert.equal(drawn(0.1), all)
  const bare = drawn(0.9)
  assert.ok(bare % 3 === 0 && bare < all * 0.8 && bare > all * 0.6, bare + ' of ' + all)
  assert.equal(drawn(0.1), all)
  body.onBeforeShadow()
  assert.equal(body.geometry.drawRange.count, bare)
  const {surf} = body.geometry.attributes,
    {index} = body.geometry
  for (let i = 0; i < bare; i++) assert.notEqual(surf.getZ(index!.getX(i)), 0.25, 'a bristle among the rest')
})

const ways: Record<string, Way> = {
  alone: (F, f, home) => {
    F.leave(f, null, false, {home, up: [0, 1, 0]})
    return () => {}
  },
  'in the shared kitchen': (F, f, home) => {
    f.from.copy(f.pos)
    f.home.fromArray(home)
    f.time = 1
    f.arch = 0.3
    f.trip = 0
    let t = 0
    return d => {
      f.trip = Math.min(1, Math.max(0, (t += d) - d))
    }
  },
}
for (const [how, set] of Object.entries(ways))
  test(`a fly lets go of the ground when it takes off, seen or not: ${how}`, () => {
    const k = kitchen(),
      {F} = k,
      f = F.flies[0],
      home = f.home.toArray(),
      d = 1 / 240
    for (let i = 0; i < 30; i++) k.step()
    for (const seen of [0, 0.3, 0.8]) {
      f.stay = 1e9
      f.pos.set(-0.2, 0.2, -0.3)
      if (!seen) {
        f.pos.copy(f.home)
        f.step.set(0, 0, 0)
      }
      f.prev.copy(f.pos)
      const on = set(F, f, seen ? home : [home[0] + 0.2, home[1], home[2]])
      f.stay = 1e9
      for (let n = 0; n < 3000 && f.trip < seen; n++) {
        on(d)
        F.update(
          d,
          (k.clock += d),
          FAR,
          {airborne: false, speed: 0, mouth: FAR, quat},
          () => {},
          () => {},
        )
      }
      for (let n = 0; n < 3000 && f.trip < 0.97; n++) {
        on(d)
        const [m] = k.step(d)
        if (f.trip * f.time > 0.2)
          for (let i = 0; i < 6; i++) {
            const y = from(m, LEGS + i * 4 + 3).y,
              {held} = f.moves.feet[i]
            assert.ok(
              held ? f.pos.distanceTo(f.home) < UNIT * 4 : y < -1,
              `foot ${i} ${held ? 'holds on' : 'is up'} at ${y.toFixed(1)}, ${n} pictures after the fly came into view at ${seen}`,
            )
          }
      }
      for (let n = 0; n < 200; n++) {
        on(d)
        k.step(d)
      }
      assert.ok(f.trip === 1 && f.moves.feet.every(o => o.held), 'it does not stand')
    }
  })

test('drawn only now and then, a fly still stands, walks, flies and hangs in the jaws in one piece', () =>
  seeded(99, () => {
    const k = kitchen(6),
      {F} = k,
      jaws = new V(),
      base = new V()
    let drawn = 0
    for (let i = 0; i < 9000; i++) {
      const d = 1 / 30 + Math.random() * 0.01
      if (Math.random() < 0.01) {
        const f = F.flies[i % 6]
        if (f.alive && f.trip === 1) F.leave(f, null, Math.random() < 0.5)
      }
      if (i % 1500 === 1499) {
        const f = F.flies.find(f => f.alive && f.trip === 1)
        if (f) jaws.copy(f.pos)
      } else jaws.copy(FAR)
      F.update(
        d,
        (k.clock += d),
        jaws,
        {airborne: false, speed: 0, mouth: jaws.y > -1 ? base.copy(jaws) : base, quat},
        () => {},
        () => {},
      )
      for (const f of F.flies)
        if ((f.alive || f.held > 0) && Math.random() < 0.12) {
          drawn++
          ;(f.g.children[0] as Picture).onBeforeRender(null, null, lens)
          const m = f.bones.boneMatrices
          assert.ok(m.every(Number.isFinite))
          const at = `picture ${i}, trip ${f.trip.toFixed(2)}, sat ${f.sat.toFixed(2)}, held ${f.held.toFixed(2)}`
          for (let j = 0; j < 6; j++) {
            const y = from(m, LEGS + j * 4 + 3).y
            assert.ok(y < 1.9 && y > FLOOR - 2.6, `foot ${j} at ${y.toFixed(1)}: ${at}`)
            for (let q = 0; q < 3; q++) {
              const a = LEGS + j * 4 + q,
                gap = end(m, a, JOINTS.legs[j >> 1].bone[q]).distanceTo(from(m, a + 1))
              assert.ok(gap < 0.12, `leg ${j} comes apart by ${gap.toFixed(2)}: ${at}`)
            }
          }
          if (f.trip < 0.75 && f.trip * f.time > 0.25 && f.alive)
            for (let j = 0; j < 6; j++)
              assert.ok(!f.moves.feet[j].held && from(m, LEGS + j * 4 + 3).y < -1, `foot ${j} is up in flight: ${at}`)
          if (f.trip > 0.6 && f.trip < 1 && f.alive && f.pos.distanceTo(f.home) > 0.15) assert.equal(f.pop, 1)
        }
    }
    assert.ok(drawn > 3000)
  }))

test('a model from a file works too, without colours, without an index and with a texture', () => {
  const box = new T.BoxGeometry(1, 1, 2).toNonIndexed()
  box.deleteAttribute('normal')
  const packed = new T.BoxGeometry(0.2, 1, 0.2),
    {position} = packed.attributes
  packed.setAttribute(
    'position',
    new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Float32Array(position.array), 3), 3, 0),
  )
  packed.deleteAttribute('uv')
  const {attributes: a, index} = rigid({
      body: box,
      fronts: [packed, packed],
      hips: [new V(1, 0, 0), new V(-1, 0, 0)],
    }).body,
    n = box.attributes.position.count + packed.attributes.position.count * 2
  for (const [k, size] of Object.entries({position: 3, normal: 3, uv: 2, color: 3, surf: 3}))
    assert.ok(a[k].count === n && a[k].itemSize === size && a[k].array.every(Number.isFinite), k)
  assert.ok(a.color.array.every(x => x === 1) && a.surf.array.every(x => x === 0))
  assert.equal(index!.count, 36 * 3)
  assert.ok(Math.max(...index!.array) === n - 1)
  assert.ok(a.normal.array.some(x => x))
  assert.deepEqual([a.uv.getX(1), a.uv.getY(1)], [box.attributes.uv.getX(1), box.attributes.uv.getY(1)])
})

test('a foot on its way is never sent off again from somewhere else', () =>
  seeded(5, () => {
    const f: Posed = {
        index: 0,
        phase: 0,
        alive: true,
        trip: 1,
        time: 1,
        sat: 9,
        alarm: 0,
        held: 0,
        spread: 0,
        pop: 1,
        g: new T.Group(),
        up: new V(0, 1, 0),
        home: new V(),
        step: new V(),
        moves: start(),
      },
      model = bottleFly(),
      out = new Float32Array(PARTS * 16),
      pose = createMoves(() => {})
    let turn = 0,
      worst = 0
    for (let i = 0; i < 6000; i++) {
      if (i % 9 === 0) turn = (Math.random() - 0.5) * 24
      f.g.rotation.y += turn * dt
      f.g.position.x += (Math.random() - 0.5) * 0.3
      f.g.updateMatrixWorld(true)
      const swings = f.moves.feet.map(o => (o.t < 1 && o.t > 0 ? o.from?.clone() : null)),
        t = f.moves.feet.map(o => o.t)
      pose(f, dt, i * dt, model, out, 10)
      f.moves.feet.forEach((o, k) => {
        if (swings[k] && o.t < 1 && t[k] > 0 && o.t <= t[k]) worst++
      })
    }
    assert.equal(worst, 0, worst + ' steps began again in the middle')
  }))

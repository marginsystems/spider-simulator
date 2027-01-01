import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {HALF, cloth, clothShape, lift, locate, rise} from './towel.ts'
import {createTrail} from './trail.ts'
import {createPlayer} from '../src/player.ts'
import {shape} from '../tools/table.ts'
import type {BVHOptions} from 'three-mesh-bvh'
import type {Player} from '../src/player.ts'
import type {Place} from './towel.ts'
import type {Edge, Gaze} from './trail.ts'

type Brush = Partial<CanvasRenderingContext2D>
type Bench = {createElement(name: 'canvas'): {getContext(kind: '2d'): Brush | null}}
type Keys = [x: number, y: number]
type Walk = [x: number, z: number, yaw: number, seconds: number]
type Case = [x: number, z: number, yaw: number, keys: (t: number) => Keys]
;(globalThis as {document?: Bench}).document ??= {
  createElement: () => ({
    getContext: () =>
      new Proxy<Brush>(
        {},
        {get: (_, k) => (k === 'createLinearGradient' ? () => ({addColorStop() {}}) : () => {}), set: () => true},
      ),
  }),
}
const {createFlies, SEAT} = await import('../src/flies.ts'),
  browser = globalThis.document
delete (globalThis as {document?: Document}).document
const V = T.Vector3,
  R = 0.0052,
  {PI} = Math
const bare = await shape(),
  laid = clothShape(),
  all = new Float32Array(bare.length + laid.length)
all.set(bare)
all.set(laid, bare.length)
const mesh = (a: Float32Array) =>
  new MeshBVH(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(a, 3)), {
    maxLeafTris: 8,
  } as BVHOptions)
const kitchen = mesh(all),
  cotton = mesh(laid)

function spider(x: number, z: number, yaw: number) {
  const count = {rescues: 0, climbs: 0}
  const p = createPlayer(kitchen, {
    land() {},
    jump() {},
    back() {},
    rescue() {
      count.rescues++
    },
  })
  p.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  p.pos.set(x, R + rise(x, z), z)
  for (const v of [p.safe, p.launch]) v.copy(p.pos)
  return Object.assign(p, {count})
}

test('The cloth is one closed sheet with its faces outwards', () => {
  const a = new V(),
    b = new V(),
    c = new V(),
    n = new V(),
    ray = new T.Ray(),
    at = new V(),
    f = {} as Place
  for (const [u, s] of [
    [0, 0.05],
    [0.06, 0.12],
    [-0.08, 0.19],
    [0.03, 0.4],
    [-0.05, 0.7],
    [0.09, 0.9],
    [0, 1],
  ]) {
    cloth(u, s, at)
    locate(at, f)
    ray.origin.copy(at).addScaledVector(f.normal, 0.004)
    ray.direction.copy(f.normal).negate()
    const [into, out] = cotton.raycast(ray, T.DoubleSide, 0, 0.008).sort((p, q) => p.distance - q.distance)
    assert.ok(
      Math.abs(into.distance - 0.004) < (s < 0.2 ? 0.00025 : 0.0007),
      `the picture and what is touched agree at ${u}, ${s}`,
    )
    assert.ok(
      into.face!.normal.dot(ray.direction) < 0 && out.face!.normal.dot(ray.direction) > 0,
      'in at the front, out at the back',
    )
    assert.ok(out.distance - into.distance < 0.0012, 'a thin wall for the view')
  }
  for (let i = 0; i < laid.length; i += 9 * 97) {
    a.fromArray(laid, i)
    b.fromArray(laid, i + 3)
    c.fromArray(laid, i + 6)
    assert.ok(Number.isFinite(n.crossVectors(b.sub(a), c.sub(a)).length()))
  }
})

test('A spider walks on the cloth and over the loose red thread from every side', () => {
  const input = new T.Vector2(0, 1),
    ways: Walk[] = []
  for (const x of [0.345, 0.36, 0.38, 0.4, 0.41, 0.42, 0.428, 0.44, 0.47, 0.5, 0.535]) ways.push([x, -0.255, 0, 0.95])
  for (const z of [-0.31, -0.35, -0.39, -0.44]) ways.push([0.57, z, PI / 2, 1.3], [0.31, z, -PI / 2, 1.3])
  ways.push([0.44, -0.36, PI / 2, 1], [0.44, -0.36, PI, 0.5], [0.36, -0.28, -0.7, 1])
  for (const fps of [20, 60, 120])
    for (const [x, z, yaw, seconds] of ways) {
      const p = spider(x, z, yaw),
        was = p.pos.clone(),
        start = p.pos.clone(),
        where = () => `${fps} Hz from ${x}, ${z}: at ${p.pos.toArray().map(v => v.toFixed(4))}`
      let still = 0
      for (let i = 0; i < seconds * fps; i++) {
        p.update(1 / fps, input, yaw)
        if (p.pos.z < -0.455) break
        const near = kitchen.closestPointToPoint(p.pos)
        if (!p.climb) assert.ok(near!.distance > R - 0.0004, 'in the cloth. ' + where())
        assert.ok(p.pos.y - rise(p.pos.x, p.pos.z) > R - 0.0009, 'under the cloth. ' + where())
        still = i > fps * 0.2 && p.pos.distanceTo(was) * fps < 0.03 ? still + 1 / fps : 0
        assert.ok(still < 0.25, 'stuck. ' + where())
        was.copy(p.pos)
      }
      assert.ok(p.pos.distanceTo(start) > seconds * 0.1, 'got nowhere. ' + where())
      assert.equal(p.count.rescues, 0)
    }
})

function scene(p: Player, yaw: number) {
  const camera = new T.PerspectiveCamera(60, 16 / 9, 0.001, 8),
    input = new T.Vector2(),
    cam: Gaze = {yaw, pitch: 0.27}
  const trail = createTrail({camera, player: p, bvh: kitchen, input, cam}),
    look = new V()
  const behind = () => {
    camera.position.copy(p.pos).add(look.set(Math.sin(cam.yaw) * 0.075, 0.03, Math.cos(cam.yaw) * 0.075))
    camera.lookAt(p.pos)
    camera.updateMatrixWorld()
  }
  behind()
  const frame = (dt: number) => {
    if (!trail.descending) {
      p.update(dt, input, cam.yaw + (cam.hold || 0))
      behind()
    }
    const edge = trail.update(dt)
    if (edge === 'table') {
      trail.reset()
      p.useGround(kitchen)
    }
    return edge
  }
  return {camera, input, cam, trail, frame}
}

for (const fps of [20, 60, 120])
  test(`The climb takes over wherever the spider goes past the edge, without a jump, at ${fps} Hz`, () => {
    const cases: Record<string, Case> = {
      'straight over': [0.44, -0.36, 0, () => [0, 1]],
      'along one selvage': [0.537, -0.36, 0, () => [0, 1]],
      'at a slant': [0.37, -0.37, -0.6, () => [0, 1]],
      'sidling over': [0.44, -0.4, PI / 2, () => [1, 0]],
      backwards: [0.44, -0.4, PI, () => [0, -1]],
      'round the side of the hanging part': [0.575, -0.455, 0, t => (t < 0.35 ? [0, 1] : [-1, 0])],
    }
    for (const [name, [x, z, yaw, keys]] of Object.entries(cases)) {
      const p = spider(x, z, yaw),
        {camera, input, trail, frame} = scene(p, yaw)
      const was = new V(),
        eye = new V(),
        turned = new T.Quaternion()
      let took = false,
        low = 0
      for (let i = 0; i < 2.4 * fps; i++) {
        input.set(...keys(i / fps))
        was.copy(p.pos)
        eye.copy(camera.position)
        turned.copy(p.orientation)
        const before = trail.descending
        frame(1 / fps)
        took ||= trail.descending
        if (i < fps * 0.1) continue
        const say = `${name}, frame ${i}, at ${p.pos.toArray().map(v => v.toFixed(4))}`
        assert.ok(p.pos.distanceTo(was) * fps < 0.34, 'the body jumped. ' + say)
        assert.ok(p.orientation.angleTo(turned) * fps < 14, 'it flipped. ' + say)
        if (trail.descending) {
          const seen = p.pos.clone().project(camera)
          assert.ok(seen.z < 1 && Math.hypot(seen.x, seen.y) < 0.5, 'out of the picture. ' + say)
        }
        if (before || trail.descending)
          assert.ok(eye.distanceTo(camera.position) * fps < 1.8, 'the view jumped. ' + say)
        if (trail.descending) {
          const at = locate(p.pos, {})
          assert.ok(at.high > R - 0.0022 && at.off < 0.004, 'not on the cloth. ' + say)
        }
        low = Math.min(low, p.pos.y)
      }
      assert.ok(took, name + ' never got on to the cloth')
      assert.equal(p.count.rescues, 0, name)
      if (name !== 'round the side of the hanging part') assert.ok(low < -0.12, name + ' got only to ' + low)
    }
  })

test('Beside the jug, where the view has swung round, a held key goes straight on over the edge', () => {
  for (const hold of [1.15, -1.15]) {
    const p = spider(0.44, -0.4, 0),
      {input, cam, trail, frame} = scene(p, -hold)
    cam.hold = hold
    input.set(0, 1)
    for (let i = 0; i < 100; i++) {
      frame(1 / 60)
      assert.ok(Math.abs(p.pos.x - 0.44) < 0.012, `off to the side at frame ${i}: ${p.pos.x}`)
    }
    assert.ok(trail.descending && p.pos.y < -0.1 && !cam.hold)
  }
})

test('On the tabletop the climb ends at a selvage, and a leap can start there', () => {
  const p = spider(0.5, -0.42, 0),
    {input, trail, frame} = scene(p, 0)
  input.set(0, 1)
  for (let i = 0; i < 60 && !trail.descending; i++) frame(1 / 60)
  assert.ok(trail.descending && trail.level)
  input.set(1, 0)
  let edge: Edge | null = null
  for (let i = 0; i < 90; i++) {
    const e = frame(1 / 60)
    edge ||= e || null
  }
  assert.equal(edge, 'table')
  assert.equal(trail.descending, false)
  assert.ok(p.pos.x > 0.55 && Math.abs(p.pos.y - R) < 0.0015, 'on the wood beside it: ' + p.pos.toArray())
  assert.equal(p.count.rescues, 0)
})

test('Left and right are what they are in the picture while it hangs there', () => {
  for (const yaw of [0, PI]) {
    const p = spider(0.44, -0.4, yaw),
      {camera, input, frame} = scene(p, yaw),
      k = yaw ? -1 : 1
    input.set(0, k)
    for (let i = 0; i < 150; i++) frame(1 / 60)
    assert.ok(p.pos.y < -0.15)
    input.set(0, 0)
    for (let i = 0; i < 20; i++) frame(1 / 60)
    const right = new V().setFromMatrixColumn(camera.matrixWorld, 0),
      was = p.pos.clone()
    input.set(1, 0)
    for (let i = 0; i < 20; i++) frame(1 / 60)
    assert.ok(p.pos.clone().sub(was).dot(right) > 0.02, 'right goes right, yaw ' + yaw)
    input.set(0, k)
    const from = p.pos.y
    for (let i = 0; i < 60; i++) frame(1 / 60)
    assert.ok(p.pos.y < from - 0.1)
  }
})

test('Turning the view on the towel never turns the way down', () => {
  const p = spider(0.44, -0.4, 0),
    {input, cam, trail, frame} = scene(p, 0)
  input.set(0, 1)
  for (let i = 0; i < 100; i++) frame(1 / 60)
  assert.ok(trail.descending)
  for (let i = 0; i < 120; i++) {
    cam.yaw += 0.05
    const y = p.pos.y
    frame(1 / 60)
    assert.ok(p.pos.y < y, 'it goes on down')
  }
  assert.ok(Math.abs(cam.yaw) < 1.2, 'the view stays outside: ' + cam.yaw)
})

test('The rescue thread goes round the outside of the towel and sets it down on top', () => {
  for (const [x, z] of [
    [0.44, -0.45],
    [0.52, -0.445],
    [0.36, -0.45],
    [0.6, -0.45],
  ]) {
    const p = spider(x, z, 0),
      idle = new T.Vector2()
    p.mode = 'air' as Player['mode']
    p.leaping = true
    p.tie.set(x, rise(x, z) + 0.0004, z)
    p.vel.set(0, 0.35, -0.5)
    let least = 1,
      back = false
    for (let i = 0; i < 60 * 8 && !back; i++) {
      p.update(1 / 60, idle, 0)
      if (p.mode === 'reel' && p.rope!.x > 0) least = Math.min(least, kitchen.closestPointToPoint(p.pos)!.distance)
      back = p.count.rescues > 0 && p.mode === 'ground'
    }
    assert.ok(back, 'never came back at ' + x)
    assert.ok(least > 0.0032, `through the cloth at ${x}: ${least}`)
    for (let i = 0; i < 20; i++) p.update(1 / 60, idle, 0)
    assert.ok(Math.abs(p.pos.y - rise(p.pos.x, p.pos.z) - R) < 0.0012, 'sits at ' + p.pos.toArray())
  }
})

test('Flies come down on the cotton, whoever sent them', () => {
  globalThis.document = browser
  const foot = new V(),
    flies = createFlies(new T.Scene(), kitchen, 5)
  let on = 0
  const {random} = Math
  let seed = +process.env.SEED! || 11
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  try {
    for (let n = 0; n < 260; n++) {
      flies.reset()
      for (const f of flies.flies) {
        foot.copy(f.home).addScaledVector(f.up, -SEAT)
        if (!rise(foot.x, foot.z) || Math.abs(foot.x - 0.44) > HALF - 0.001 || foot.z > -0.301 || foot.y > 0.012)
          continue
        on++
        assert.ok(
          Math.abs(cotton.closestPointToPoint(foot)!.distance) < 0.0003 || foot.y >= rise(foot.x, foot.z) - 0.0004,
          'in the cloth at ' + foot.toArray(),
        )
        assert.equal(lift(foot.x, foot.y, foot.z), 0, 'and it stays there')
      }
    }
  } finally {
    Math.random = random
  }
  assert.ok(on > 8, 'only ' + on + ' came down there')
  for (const [x, z] of [
    [0.44, -0.36],
    [0.53, -0.42],
    [0.35, -0.31],
  ])
    assert.ok(Math.abs(lift(x, 0, z) - rise(x, z)) < 1e-9 && rise(x, z) > 0.0005)
  assert.equal(lift(0.44, 0, -0.2), 0)
  assert.equal(lift(0.44 + HALF + 0.001, 0, -0.36), 0, 'nor who stands beside it')
  assert.equal(lift(0.44, 0.04, -0.36), 0, 'nor what sits on something else there')
  assert.equal(lift(0.44, -0.3, -0.49), 0)
})

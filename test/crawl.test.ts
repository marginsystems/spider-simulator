import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {createPlayer, takeoff, ballistics, START, EDGE, G} from '../src/player.ts'
import type {Mode, Player} from '../src/player.ts'

type Log = (string | symbol)[]

const nothing = new Proxy({}, {get: () => () => {}})
function world(...parts: T.BufferGeometry[]) {
  const all: number[] = []
  for (const g of parts) all.push(...(g.index ? g.toNonIndexed() : g).attributes.position.array)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(all, 3))
  return new MeshBVH(g)
}
const table = () => new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
const apple = () => new T.SphereGeometry(0.045, 40, 28).translate(-0.245, 0.043, 0.2)
const forward = Math.atan2(-START.look.x, -START.look.z),
  W = new T.Vector2(0, 1),
  idle = new T.Vector2()

test('climbs an apple from underneath without entering it', () => {
  const p = createPlayer(world(table(), apple()), nothing),
    c = new T.Vector3(-0.245, 0.043, 0.2)
  p.reset()
  let top = 0
  for (let i = 0; i < 900 && p.pos.z > -0.9; i++) {
    p.update(1 / 60, W, 0)
    assert.ok(p.pos.distanceTo(c) > 0.045, 'inside at frame ' + i)
    assert.ok(p.pos.y > 0.002, 'under the table at z ' + p.pos.z)
    top = Math.max(top, p.pos.y)
  }
  assert.ok(top > 0.085, 'reached ' + top)
})
test('random crawling stays outside', () => {
  const p = createPlayer(
      world(table(), apple(), new T.BoxGeometry(0.1, 0.06, 0.1, 4, 4, 4).translate(-0.36, 0.03, 0.3)),
      nothing,
    ),
    c = new T.Vector3(-0.245, 0.043, 0.2)
  p.reset()
  let seed = 3
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    input = new T.Vector2()
  let yaw = 0
  for (let i = 0; i < 4000; i++) {
    if (i % 40 === 0) {
      input.set(r() * 2 - 1, r() * 2 - 1)
      yaw = r() * 6.28
    }
    if (r() < 0.02) p.press()
    else if (r() < 0.1) p.release()
    p.plan(input, yaw)
    p.update(1 / 60, input, yaw)
    if (Math.abs(p.pos.x) > 0.9 || Math.abs(p.pos.z) > 0.9) p.reset()
    assert.ok(
      p.pos.distanceTo(c) > 0.0445 &&
        !(Math.abs(p.pos.x + 0.36) < 0.05 && p.pos.y < 0.06 && Math.abs(p.pos.z - 0.3) < 0.05),
      'inside at ' + i,
    )
    assert.ok(Number.isFinite(p.orientation.w))
  }
})
test('a pounce crouches, flies one arc and lands on the fly', () => {
  for (const [x, z] of [
    [-0.235, 0.245],
    [-0.22, 0.28],
    [-0.29, 0.3],
  ]) {
    const log: Log = [],
      p = createPlayer(world(table()), new Proxy({}, {get: (_, k) => () => log.push(k)})),
      fly = new T.Vector3(x, 0.0037, z)
    p.reset()
    const start = p.pos.clone()
    p.press()
    for (let i = 0; i < 12; i++) {
      p.plan(idle, forward, fly)
      p.update(1 / 60, idle, forward)
    }
    assert.equal(p.mode, 'ground')
    assert.ok(p.pos.distanceTo(start) < 0.001, 'moved while crouched')
    p.release()
    let near = 9,
      turns = 0,
      last = 1
    for (let i = 0; i < 60; i++) {
      if (p.mode === 'ground') p.plan(idle, forward, fly)
      p.update(1 / 60, idle, forward)
      near = Math.min(near, p.pos.distanceTo(fly))
      if ((p.mode as Mode) === 'air') {
        const up = Math.sign(p.vel.y)
        if (up !== last) {
          turns++
          last = up
        }
      }
    }
    assert.ok(near < 0.012, 'missed by ' + near)
    assert.ok(turns <= 1, 'changed direction in mid air')
    assert.equal(p.mode, 'ground')
    assert.deepEqual(log, ['jump', 'land'])
  }
})
test('the jump matches the published measurements', () => {
  const short = takeoff(0.03, 0)!,
    long = takeoff(0.06, 0)!,
    deg = (a: number) => (a * 180) / Math.PI
  assert.ok(Math.abs(short.speed - 0.573) < 0.049, 'short ' + short.speed)
  assert.ok(Math.abs(long.speed - 0.833) < 0.031, 'long ' + long.speed)
  assert.ok(deg(long.angle) > 20 && deg(long.angle) < 28.5, 'angle ' + deg(long.angle))
  assert.equal(ballistics(0.12, 0), null, 'nothing beyond the measured top speed')
  for (const [x, y] of [
    [0.03, 0],
    [0.06, 0],
    [0.09, 0],
    [0.05, 0.03],
    [0.1, -0.03],
  ]) {
    const {speed, angle, time} = ballistics(x, y)!
    assert.ok(Math.abs(speed * Math.sin(angle) * time - (G * time * time) / 2 - y) < 1e-6, 'arc misses ' + x + ',' + y)
  }
})
test('pausing in a crouch does not fire a leap', () => {
  const log: Log = [],
    p = createPlayer(
      world(new T.BoxGeometry(1.8, 0.03, 1).translate(0, -0.015, 0)),
      new Proxy({}, {get: (_, k) => () => log.push(k)}),
    )
  p.reset()
  const step = (n: number) => {
    for (let i = 0; i < n; i++) {
      p.plan(idle, 0, null)
      p.update(1 / 60, idle, 0)
    }
  }
  p.press()
  step(30)
  assert.ok(p.charging)
  p.calm()
  step(30)
  assert.deepEqual(log, [])
  assert.equal(p.mode, 'ground')
  p.press()
  step(30)
  p.release()
  step(30)
  assert.equal(log[0], 'jump')
})
const top = () => new T.BoxGeometry(EDGE[0] * 2, 0.035, EDGE[1] * 2).translate(0, -0.0175, 0)
test('falling off the table reels the spider back on', () => {
  const log: Log = [],
    p = createPlayer(world(top()), new Proxy({}, {get: (_, k) => () => log.push(k)}))
  p.reset()
  p.mode = 'air'
  p.airTime = 1
  p.pos.set(0.2, 0.05, 0.6)
  p.vel.set(0, 0, 0.3)
  const last = p.pos.clone()
  let jump = 0
  for (let i = 0; i < 240; i++) {
    p.update(1 / 60, idle, 0)
    jump = Math.max(jump, p.pos.distanceTo(last))
    last.copy(p.pos)
  }
  assert.ok(log.includes('rescue'))
  assert.equal(p.mode, 'ground')
  assert.ok(p.pos.y > 0 && p.pos.y < 0.01, 'at ' + p.pos.toArray())
  assert.ok(jump < 0.04, 'teleported ' + jump)
})
test('it hangs on its thread, then climbs it, and the thread is bent over the edge of the table', () => {
  const log: Log = [],
    p = createPlayer(world(top()), new Proxy({}, {get: (_, k) => () => log.push(k)}))
  p.reset()
  p.safe.set(0.2, 0.0052, 0.45)
  p.mode = 'air'
  p.airTime = 1
  p.pos.set(0.2, -0.02, 0.54)
  p.vel.set(0, -0.6, 0.3)
  const long = (q: T.Vector3) => {
    const lip = p.over(q)
    return lip ? lip.distanceTo(q) + lip.distanceTo(p.tie) : q.distanceTo(p.tie)
  }
  let still = 0,
    high = -9,
    rope = 0,
    turn = 0,
    before: T.Quaternion | null = null
  for (let i = 0; i < 300 && (p.mode as Mode) !== 'ground'; i++) {
    p.update(1 / 60, idle, 0)
    if (!p.rope) continue
    rope++
    assert.ok(p.pos.z > EDGE[1] || p.pos.y > 0.003, 'inside the table at ' + p.pos.toArray())
    if (p.pos.y < -0.03) assert.ok(p.over(p.pos), 'the thread goes through the table')
    if (p.rope.t > 0.7 && p.rope.t < 0.9) still = Math.max(still, p.vel.length())
    if (p.haul === 1) {
      assert.ok(long(p.pos) < high + 0.002 || high < 0, 'it slid back')
      high = long(p.pos)
    }
    if (before) turn = Math.max(turn, before.angleTo(p.orientation))
    before = p.orientation.clone()
  }
  assert.ok(p.tie.y > 0 && p.tie.y < 0.001, 'the thread is glued to the table')
  assert.ok(rope > 60, 'it hung for ' + rope + ' frames')
  assert.ok(still < 0.06, 'still swinging at ' + still)
  assert.ok(turn < 0.9, 'it flipped by ' + turn + ' in one frame')
  assert.equal(p.mode, 'ground')
  assert.ok(log.includes('back'))
  assert.equal(p.over(p.tie), null)
})
const drop = (p: Player, x: number, z: number) => {
    p.mode = 'air'
    p.airTime = 1
    p.pos.set(x, -0.2, z)
    p.vel.set(0, -1.5, 0)
  },
  inland = (x: number, z: number) =>
    new T.Vector3(Math.min(0.83, Math.max(-0.83, x)), 0.0052, Math.min(0.45, Math.max(-0.45, z)))
test('off any side of the table, or from under it, it never jumps to another place', () => {
  for (const [x, z] of [
    [0.2, 0.5],
    [0.2, -0.5],
    [0.87, 0.1],
    [-0.88, 0.1],
    [0.855, 0.1],
    [0.84, 0.46],
    [0.3, 0.4],
  ]) {
    const p = createPlayer(world(top()), nothing)
    p.reset()
    p.safe.copy(inland(x, z))
    drop(p, x, z)
    const last = p.pos.clone()
    let jump = 0,
      bare = 0
    for (let i = 0; i < 240; i++) {
      p.update(1 / 60, idle, 0)
      jump = Math.max(jump, p.pos.distanceTo(last))
      last.copy(p.pos)
      if (p.pos.y > -0.02 && p.closest(p.pos, new T.Vector3()).distanceTo(p.pos) > 0.02) bare++
    }
    assert.equal(p.mode, 'ground')
    assert.ok(p.pos.y > 0, 'at ' + p.pos.toArray())
    assert.ok(jump < 0.045, `jumped ${jump} from ${x}, ${z}`)
    assert.equal(bare, 0, 'climbed the air beside the table')
  }
})
test('back on the table it does not glide through what stands there, nor right across', () => {
  const box = new T.BoxGeometry(0.06, 0.05, 0.04).translate(0.2, 0.025, 0.42)
  for (const [safe, parts] of [
    [
      [0.2, 0.38],
      [top(), box],
    ],
    [[-0.6, -0.3], [top()]],
  ] as [safe: number[], parts: T.BufferGeometry[]][]) {
    const p = createPlayer(world(...parts), nothing)
    p.reset()
    p.safe.set(safe[0], 0.0052, safe[1])
    drop(p, 0.2, 0.5)
    for (let i = 0; i < 300; i++) {
      p.update(1 / 60, idle, 0)
      if (parts[1] && p.pos.y > 0.001) assert.ok(p.pos.z > 0.44, 'inside the box at ' + p.pos.toArray())
    }
    assert.equal(p.mode, 'ground')
    assert.ok(p.pos.distanceTo(new T.Vector3(0.2, 0.0052, 0.45)) < 0.03, 'at ' + p.pos.toArray())
  }
})
test('after a leap from under the table it hangs on the thread it glued on there, and climbs back to that place', () => {
  const log: Log = [],
    p = createPlayer(world(top()), new Proxy({}, {get: (_, k) => () => log.push(k)}))
  p.reset()
  p.pos.set(0.3, -0.0402, 0.1)
  p.up.set(0, -1, 0)
  for (let i = 0; i < 30; i++) p.update(1 / 60, idle, 0)
  assert.ok(p.up.y < -0.99, 'not under the table')
  const from = p.pos.clone(),
    last = from.clone()
  let jump = 0,
    low = 0,
    tilt: number | null = null
  log.length = 0
  p.press()
  for (let i = 0; i < 20; i++) {
    p.plan(idle, 0, null)
    p.update(1 / 60, idle, 0)
  }
  p.release()
  for (let i = 0; i < 300; i++) {
    if (p.mode === 'ground') p.plan(idle, 0, null)
    p.update(1 / 60, idle, 0)
    jump = Math.max(jump, p.pos.distanceTo(last))
    last.copy(p.pos)
    low = Math.min(low, p.pos.y)
    if (log.includes('back')) tilt ??= p.up.y
    if (p.rope) assert.equal(p.over(p.pos), null, 'its thread goes round the edge')
  }
  assert.deepEqual(log, ['jump', 'rescue', 'back'])
  assert.ok(tilt! < -0.93, 'arrives half turned, ' + tilt)
  assert.ok(low < -0.15)
  assert.ok(jump < 0.045, 'jumped ' + jump)
  assert.equal(p.mode, 'ground')
  assert.ok(p.pos.distanceTo(from) < 0.003, 'came back to ' + p.pos.toArray())
  assert.ok(p.up.y < -0.99 && p.tie.y < -0.03)
})
test('the edge is where the table in the game ends', async () => {
  await MeshoptDecoder.ready
  const root = (
      await new NodeIO()
        .registerExtensions(ALL_EXTENSIONS)
        .registerDependencies({'meshopt.decoder': MeshoptDecoder})
        .read('public/data/kitchen.glb')
    ).getRoot(),
    far = [0, 0],
    v = new T.Vector3(),
    m = new T.Matrix4()
  for (const n of root.listNodes())
    for (const p of n.getMesh()?.listPrimitives() ?? [])
      if (p.getMaterial()?.getName() === 'table wood') {
        m.fromArray(n.getWorldMatrix())
        const at = p.getAttribute('POSITION')!
        for (let i = 0; i < at.getCount(); i++) {
          v.fromArray(at.getElement(i, [])).applyMatrix4(m)
          far[0] = Math.max(far[0], Math.abs(v.x))
          far[1] = Math.max(far[1], Math.abs(v.z))
        }
      }
  far.forEach((d, i) => assert.ok(Math.abs(d - EDGE[i]) < 0.001, `${d}, not ${EDGE[i]}`))
})
test('struck on the very edge of the table, it comes to rest on top with its whole body', () => {
  const p = createPlayer(world(new T.BoxGeometry(1.8, 0.03, 1).translate(0, -0.015, 0)), nothing)
  for (const [y, z] of [
    [0.004, 0.503, 0.8],
    [0.0052, 0.496, 0],
    [-0.004, 0.505, 1],
  ]) {
    p.reset()
    p.pos.set(0.2, y, z)
    p.forward.set(0, 0, 1)
    p.pin()
    const up = new T.Vector3(0, 1, 0).applyQuaternion(p.orientation)
    assert.ok(up.y > 0.999, 'lies tilted, ' + up.toArray() + ' from ' + z)
    assert.ok(Math.abs(p.pos.y - 0.0052) < 1e-4)
    assert.ok(p.pos.z < 0.4945 && p.pos.z > 0.47, 'at ' + p.pos.z)
  }
})
test('under the table the stick goes where it points in the picture, whichever edge it came over and however the view turns', () => {
  const p = createPlayer(world(top()), nothing),
    stick = new T.Vector2(),
    way = new T.Vector3(),
    look = new T.Vector3(),
    aside = new T.Vector3(),
    cam = new T.PerspectiveCamera(60, 1, 0.01, 9)
  for (const [x, z, over] of [
    [0.3, 0.45, 0],
    [0.3, -0.45, Math.PI],
    [0.83, 0.1, Math.PI / 2],
    [-0.83, 0.1, -Math.PI / 2],
  ]) {
    p.reset()
    p.pos.set(x, 0.0052, z)
    stick.set(0, 1)
    const yaw = over + Math.PI
    let under = 0
    for (let i = 0; i < 400 && under < 40; i++) {
      p.update(1 / 60, stick, yaw)
      if (p.up.y < -0.98) under++
    }
    assert.ok(under === 40 && p.pos.y < -0.03, 'never got under the table from ' + [x, z])
    const depth = Math.max(Math.abs(p.pos.x) / EDGE[0], Math.abs(p.pos.z) / EDGE[1])
    assert.ok(depth < 0.97, 'it stays at the edge, ' + depth)
    for (let k = 0; k < 8; k++)
      for (const [sx, sy] of [
        [0, 1],
        [1, 0],
        [0, -1],
        [-0.7, 0.7],
      ]) {
        const turn = (k * Math.PI) / 4 + 0.2
        stick.set(0, 0)
        p.pos.set(x * 0.5, -0.0402, z * 0.5)
        for (let i = 0; i < 12; i++) p.update(1 / 60, stick, turn)
        stick.set(sx, sy)
        const from = p.pos.clone()
        for (let i = 0; i < 30; i++) p.update(1 / 60, stick, turn)
        cam.position.set(p.pos.x + Math.sin(turn) * 0.05, p.pos.y - 0.07, p.pos.z + Math.cos(turn) * 0.05)
        cam.lookAt(p.pos)
        cam.updateMatrixWorld()
        way.subVectors(p.pos, from)
        assert.ok(way.length() > 0.01, 'it does not move')
        aside.setFromMatrixColumn(cam.matrixWorld, 0)
        look.setFromMatrixColumn(cam.matrixWorld, 1)
        const off = Math.abs(
          Math.atan2(way.dot(aside), way.dot(look) / Math.hypot(look.x, look.z)) - Math.atan2(sx, sy),
        )
        assert.ok(
          Math.min(off, Math.PI * 2 - off) < 0.12,
          `came over ${[x, z]}, view at ${turn.toFixed(1)}, stick ${[sx, sy]}: goes ${off.toFixed(2)} rad off`,
        )
      }
  }
})
test('over an edge and back up with the stick held it goes straight on and does not get stuck there, from any side of the view', () => {
  for (const [sx, sy] of [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
    [0.7, 0.7],
  ]) {
    const p = createPlayer(world(top()), nothing),
      stick = new T.Vector2(sx, sy),
      yaw = Math.PI + Math.atan2(sx, sy)
    p.reset()
    p.pos.set(0.2, 0.0052, 0.4)
    let i = 0
    for (; i < 600 && !(p.up.y < -0.95 && p.pos.z < 0.3); i++) p.update(1 / 60, stick, yaw)
    assert.ok(i < 600, `stick ${[sx, sy]}: it stays at the edge, at ${p.pos.toArray()}`)
    assert.ok(Math.abs(p.pos.x - 0.2) < 0.06, 'it goes off to the side')
    stick.set(0, 0)
    for (let k = 0; k < 20; k++) p.update(1 / 60, stick, yaw)
    stick.set(sx, -sy)
    if (!sy) stick.x = sx
    for (i = 0; i < 600 && !(p.up.y > 0.95 && p.pos.z < 0.42); i++) p.update(1 / 60, stick, yaw)
    assert.ok(i < 600, `stick ${[sx, sy]}: it does not come back up, at ${p.pos.toArray()}`)
  }
})

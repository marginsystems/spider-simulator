import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createCamera} from '../src/camera.ts'
import type {FilmedGame} from '../src/camera.ts'
import {createOrbit} from '../src/orbit.ts'
import {createPlayer, EDGE} from '../src/player.ts'
import type {Mode} from '../src/player.ts'
import {createSpider} from '../src/spider.ts'
import {createView} from '../src/view.ts'
import {NOTES} from '../src/notes.ts'

const nothing = new Proxy({}, {get: () => () => {}}),
  flat = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)),
  spider = createSpider({density: 0.01}),
  STEP = 1 / 60
function set(aspect = 16 / 9, bvh = flat) {
  const camera = new T.PerspectiveCamera(58, aspect, 0.0035, 14),
    orbit = createOrbit(),
    cam = createCamera(camera, orbit),
    player = createPlayer(bvh, nothing),
    view = createView(bvh),
    game = {screen: 'menu', note: 0, over: 0, look: 0, shake: 0} as FilmedGame
  let clock = 0
  player.reset()
  player.pos.set(0, 0.0052, 0)
  spider.root.position.copy(player.pos)
  spider.root.quaternion.copy(player.orientation)
  spider.plant(player.surface)
  spider.root.updateMatrixWorld(true)
  const run = (seconds: number, each = () => {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      clock += STEP
      cam.frame(STEP, STEP, {game, player, spider, view, bvh, clock})
      each()
    }
  }
  return {
    camera,
    orbit,
    cam,
    player,
    game,
    run,
    away: () => camera.position.distanceTo(player.pos),
    shown: () => player.pos.clone().project(camera),
  }
}
for (const [name, aspect] of [
  ['wide', 16 / 9],
  ['tall', 9 / 19],
] as const)
  test('from page to page the lens never goes through the animal or the table: ' + name, () => {
    const s = set(aspect)
    s.run(1)
    let near = 9,
      low = 9
    const look = () => {
      near = Math.min(near, s.away())
      low = Math.min(low, s.camera.position.y)
    }
    s.game.screen = 'notes'
    for (const i of [...NOTES.keys(), 3, 0, 7, 1]) {
      s.game.note = i % NOTES.length
      s.cam.settle = s.cam.side = 0
      s.run(1.2, look)
    }
    s.game.screen = 'menu'
    s.cam.settle = 0
    s.run(2, look)
    assert.ok(near > 0.008, 'as near as ' + near)
    assert.ok(low > 0.001, 'as low as ' + low)
  })
test('the animal is in the picture in the menu, in play and at the end', () => {
  for (const aspect of [16 / 9, 9 / 19]) {
    const s = set(aspect)
    for (const screen of ['menu', 'play', 'over'] as const) {
      s.game.screen = screen
      s.run(2.5)
      const p = s.shown()
      assert.ok(Math.abs(p.x) < 0.8 && Math.abs(p.y) < 0.8 && p.z < 1, `${screen} at ${p.toArray()}`)
    }
  }
})
test('My spider shows the whole animal beside the words, and above them on a tall screen', () => {
  for (const [aspect, right, up, free] of [
    [16 / 9, true, false, 0.71],
    [844 / 390, true, false, 0.59],
    [366 / 229, true, false, 0.41],
    [4 / 3, true, false, 0.56],
    [9 / 19, false, true, 0.43],
    [760 / 900, false, true, 0.43],
  ] as [aspect: number, right: boolean, up: boolean, free: number][]) {
    const s = set(aspect)
    s.run(1)
    s.game.free = free
    s.game.screen = 'spider'
    s.cam.settle = 0
    let near = 9
    const last = s.camera.position.clone()
    let hop = 0
    s.run(44, () => {
      near = Math.min(near, s.away())
      hop = Math.max(hop, last.distanceTo(s.camera.position))
      last.copy(s.camera.position)
    })
    const p = s.shown()
    assert.ok(Math.abs(p.x - (right ? 1 - free : 0)) < 0.06, `${aspect} x ${p.x}`)
    assert.ok(up ? Math.abs(p.y - 1 + free) < 0.1 : Math.abs(p.y) < 0.15, `${aspect} y ${p.y}`)
    assert.ok(near > 0.03, 'as near as ' + near)
    assert.ok(hop < 0.004, 'the lens jumps ' + hop)
    const deep = s.player.pos.clone().sub(s.camera.position).dot(s.camera.getWorldDirection(new T.Vector3()))
    assert.ok(s.cam.near < deep - 0.01 && s.cam.far > deep + 0.01, 'all of it is sharp')
  }
})
test('a photo has the whole animal in the middle, from the side the view was on, and the view goes on as it was', () => {
  for (const [aspect, free] of [
    [16 / 9, 0.71],
    [366 / 229, 0.41],
    [9 / 19, 0.43],
  ])
    for (const [yaw, pitch, zoom] of [
      [0, 0, 0],
      [1.6, 0.5, 0],
      [3.1, 0, 0],
      [-1.2, 1, 0],
      [0.4, -0.2, 1],
    ]) {
      const s = set(aspect)
      s.run(0.5)
      s.game.free = free
      s.game.screen = 'spider'
      s.run(2)
      Object.assign(s.orbit.yaw, {x: yaw})
      Object.assign(s.orbit.pitch, {x: pitch})
      s.orbit.closer(zoom)
      s.run(0.6)
      const {camera, player} = s,
        side = () => camera.position.clone().sub(player.pos).setY(0).normalize(),
        was = side(),
        from = camera.position.clone(),
        fov = camera.fov
      camera.aspect = 0.8
      const sharp = s.cam.still({player, bvh: flat}),
        where = `${aspect} ${yaw} ${pitch} ${zoom}`
      assert.ok(side().dot(was) > 0.995, 'another side: ' + where)
      assert.ok(camera.position.y > 0.001, 'under the table: ' + where)
      const feet = spider.legs.map(l => l.foot.clone().applyMatrix4(spider.root.matrixWorld).project(camera))
      if (!zoom)
        for (const f of feet)
          assert.ok(Math.abs(f.x) < 0.97 && f.y > -0.62 && f.y < 0.9, `a foot is cut off at ${f.x}, ${f.y}: ${where}`)
      const middle = s.shown()
      assert.ok(Math.abs(middle.x) < 0.05 && middle.y > 0 && middle.y < 0.3, `${middle.x}, ${middle.y}: ${where}`)
      const deep = player.pos.clone().sub(camera.position).dot(camera.getWorldDirection(new T.Vector3()))
      assert.ok(sharp.near < deep - 0.01 && sharp.far > deep + 0.01, 'all of it is sharp')
      camera.aspect = aspect
      s.run(STEP / 2)
      assert.ok(camera.position.distanceTo(from) < 0.003, 'the view jumps: ' + where)
      assert.ok(Math.abs(camera.fov - fov) < 0.02)
    }
})
test('the way out of a close-up starts from the picture that was there', () => {
  for (const [aspect, free] of [
    [16 / 9, 0.71],
    [9 / 19, 0.43],
  ])
    for (const from of ['spider', 'coats', 'menu'] as const)
      for (const to of ['over', 'pause', 'play'] as const) {
        const s = set(aspect)
        s.game.free = free
        s.game.screen = to
        s.run(2)
        s.game.screen = from
        s.cam.settle = 0
        s.run(3)
        let last = s.shown(),
          hop = 0
        s.game.screen = to
        s.run(1, () => {
          const p = s.shown()
          hop = Math.max(hop, Math.hypot(p.x - last.x, p.y - last.y))
          last = p
        })
        assert.ok(hop < 0.12, `from ${from} to ${to} at ${aspect} the animal jumps by ${hop}`)
      }
})
test('stationary pointer-lock events keep the opening camera assist active', () => {
  const {cam} = set()
  for (let i = 0; i < 45; i++) cam.turn(0, 0, 0.0023)
  assert.equal(cam.free, 0)
  cam.turn(0, 1, 0.0023)
  assert.ok(cam.free > 0)
  cam.free = 0.1
  cam.turn(0, 0, 0.0023)
  assert.equal(cam.free, 0.1)
})
test('the hand turns the view one to one, but not over the top', () => {
  const {cam} = set(),
    was = cam.yaw
  cam.turn(100, 0, 0.002)
  assert.ok(Math.abs(cam.yaw - was + 0.2) < 1e-9)
  cam.turn(0, 1e5, 0.002)
  assert.equal(cam.pitch, 1.25)
  cam.turn(0, -1e5, 0.002)
  assert.equal(cam.pitch, -0.75)
  cam.hold = 0.3
  assert.equal(cam.heading(), cam.yaw + 0.3)
})
test('what is sharp includes the animal', () => {
  const s = set()
  s.game.screen = 'play'
  s.run(3)
  const deep = -s.player.pos.clone().applyMatrix4(s.camera.matrixWorldInverse).z
  assert.ok(s.cam.near < deep && s.cam.far > deep, `${s.cam.near} ${deep} ${s.cam.far}`)
})
test('with a hand on the view too, it comes back round the edge with the spider, not up through the table', () => {
  const table = new MeshBVH(new T.BoxGeometry(EDGE[0] * 2, 0.035, EDGE[1] * 2).translate(0, -0.0175, 0)),
    idle = new T.Vector2()
  for (const [x, z] of [
    [0.2, 0.45],
    [-0.3, -0.45],
    [0.83, 0.1],
    [-0.83, 0],
  ]) {
    const s = set(16 / 9, table),
      {player: p, cam, camera} = s,
      last = new T.Vector3()
    p.pos.set(x, 0.0052, z)
    p.safe.copy(p.pos)
    cam.yaw = Math.abs(x) > 0.8 ? Math.atan2(-x, 0) : Math.atan2(0, -z)
    s.game.screen = 'play'
    s.run(2)
    p.mode = 'air'
    p.airTime = 1
    p.vel.set(Math.abs(x) > 0.8 ? Math.sign(x) * 0.7 : 0, 0.5, Math.abs(x) > 0.8 ? 0 : Math.sign(z) * 0.7)
    last.copy(camera.position)
    let hop = 0,
      t = 0,
      back = false
    s.run(4, () => {
      back ||= p.mode === 'reel'
      p.update(STEP, idle, cam.yaw)
      cam.turn(Math.sin((t += STEP * 3)), 0, 0.004)
      hop = Math.max(hop, last.distanceTo(camera.position))
      last.copy(camera.position)
    })
    assert.ok(back && (p.mode as Mode) === 'ground', 'it never fell')
    assert.ok(hop < 0.05, `the lens jumps ${hop} at ${x}, ${z}`)
  }
})

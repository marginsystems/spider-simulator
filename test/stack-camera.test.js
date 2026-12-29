import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createCamera} from '../src/camera.js'
import {createView} from '../src/view.js'
import {createOrbit} from '../src/orbit.js'
import {RIDE} from '../src/spider.js'

const V = T.Vector3, floor = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2))
function scene(aspect, bvh = floor) {
  const camera = new T.PerspectiveCamera(60, aspect, .0035, 14)
  const cam = createCamera(camera, createOrbit()), view = createView(bvh)
  const game = {screen: 'play', over: 0, facing: true, look: 0}
  const player = {pos: new V(0, RIDE * .001, 0), up: new V(0, 1, 0), mode: 'ground', vel: new V()}
  const spider = {root: new T.Group()}
  spider.root.scale.setScalar(.001)
  cam.blend = 1
  function stack(count, level) {
    player.towerBase = new V(0, RIDE * .001, 0)
    player.towerTop = player.towerBase.clone().addScaledVector(new V(.002, .011, -.001), count - 1)
    player.pos.lerpVectors(player.towerBase, player.towerTop, level / (count - 1))
  }
  function frame(dt = 1 / 60) {
    spider.root.position.copy(player.pos); spider.root.updateMatrixWorld(true)
    cam.frame(dt, dt, {game, player, spider, view, bvh})
  }
  function inFrame() {
    for (const point of [player.pos, player.towerTop, player.towerBase]) {
      const p = point.clone().project(camera), d = -point.clone().applyMatrix4(camera.matrixWorldInverse).z
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y)) < .8 && p.z > -1 && p.z < 1, 'outside the frame at ' + p.toArray())
      assert.ok(cam.near < d - .005 && cam.far > d + .005, 'out of focus at ' + d)
    }
  }
  return {camera, cam, player, game, spider, stack, frame, inFrame}
}

for (const aspect of [16 / 9, 9 / 19]) test('base, middle and top see the whole moving stack at aspect ' + aspect, () => {
  for (const count of [3, 8]) for (const level of [0, 1, count - 1]) {
    const s = scene(aspect)
    s.stack(count, level)
    for (let i = 0; i < 90; i++) s.frame()
    s.inFrame()
    for (let i = 0; i < 60; i++) {
      for (const point of [s.player.pos, s.player.towerBase, s.player.towerTop]) point.x += .0006
      s.cam.turn(5, 2, .002)
      s.frame()
      s.inFrame()
    }
    assert.ok(Math.abs(s.cam.yaw + .6) < 1e-8 && Math.abs(s.cam.pitch - .48) < 1e-8)
  }
})

test('the view eases out as a tower grows and returns to the ordinary chase distance', () => {
  for (const hz of [30, 60, 144]) {
    const s = scene(16 / 9), dt = 1 / hz
    for (let i = 0; i < 3 * hz; i++) s.frame(dt)
    const normal = s.camera.position.clone()
    s.stack(8, 0)
    for (let i = 0; i < hz; i++) {
      const last = s.camera.position.clone()
      s.frame(dt)
      assert.ok(last.distanceTo(s.camera.position) < .55 * dt)
    }
    s.inFrame()
    assert.ok(s.cam.dist > .11)
    s.player.towerBase = s.player.towerTop = null
    for (let i = 0; i < 4 * hz; i++) s.frame(dt)
    assert.ok(normal.distanceTo(s.camera.position) < .001)
  }
})

test('a wall still comes between the requested camera position and the tower', () => {
  const wall = new MeshBVH(new T.BoxGeometry(.6, .6, .02).translate(0, 0, .09))
  const s = scene(16 / 9, wall)
  s.stack(8, 0)
  for (let i = 0; i < 120; i++) {
    s.frame()
    assert.ok(s.camera.position.z < .08, 'the camera went through the wall')
  }
})

test('spider vision stays at the local eyes, then returns to the whole tower', () => {
  const s = scene(9 / 19)
  s.stack(8, 7)
  s.game.look = 1
  for (let i = 0; i < 90; i++) s.frame()
  const eyes = new V(0, 2.2, 9.6).applyMatrix4(s.spider.root.matrixWorld)
  assert.ok(eyes.distanceTo(s.camera.position) < .0001)
  s.game.look = 0
  for (let i = 0; i < 90; i++) s.frame()
  s.inFrame()
})

import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSpider, RIDE} from '../src/spider.js'
import {createSilk} from '../src/silk.js'
import {disposeScene} from '../src/lifecycle.js'

const V = T.Vector3
test('a full room shares the same two draws, without joining adjacent lines', () => {
  const scene = new T.Scene(), silk = createSilk(scene)
  const lines = Array.from({length: 16}, (_, i) => ({
    points: Array.from({length: 48}, (_, j) => new V(i, Math.min(j, 20) * .005, Math.max(0, j - 20) * .005)),
    age: 2, left: 10, local: i === 0, grip: new V(i, .05, 0)
  }))
  lines[0].normals = [new V(0, 1, 0), new V(0, 0, -1)]
  silk.lines(lines); silk.update(.01, 2)
  const pins = scene.children.find(o => o.isInstancedMesh)
  const cords = scene.children.find(o => o.geometry.attributes.ply)
  const {index, attributes: {position, normal, ply}} = cords.geometry
  assert.equal(pins.count, 32)
  assert.equal(cords.geometry.drawRange.count, index.count)
  for (let i = 0; i < index.count; i += 3) {
    const x = position.getX(index.getX(i))
    assert.ok(Math.abs(x - position.getX(index.getX(i + 1))) < .001)
    assert.ok(Math.abs(x - position.getX(index.getX(i + 2))) < .001)
  }
  const n = new V()
  for (let i = 0; i < normal.count; i++) assert.ok(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < 1e-6)
  silk.lines([{...lines[0], left: 0}])
  assert.equal(ply.getW(0), 1, 'the last trip still has silk under the claws')
  lines[0].grip = null
  lines[0].left = .5
  silk.lines([lines[0]])
  assert.equal(pins.count, 2)
  assert.equal(cords.geometry.drawRange.count, index.count / lines.length)
  assert.ok(ply.getW(0) > 0 && ply.getW(0) < 1)
  silk.lines([{...lines[0], left: 0}])
  assert.ok(!pins.visible && !cords.visible)
  silk.lines(lines); silk.clear()
  assert.equal(pins.count, 0)
  assert.equal(cords.geometry.drawRange.count, 0)
  let disposed = 0
  pins.addEventListener('dispose', () => disposed++)
  disposeScene(scene)
  assert.equal(disposed, 1)
})

test('walking up to an anchor keeps both front feet on the floor', () => {
  const spider = createSpider({density: .01}), surface = (p, out) => out.copy(p).setY(0)
  spider.root.position.y = RIDE / 1000
  spider.plant(surface)
  const riding = {distance: 0, grip: new V(), blend: 0, t: 0}
  const velocity = new V()
  for (let i = 0; i < 20; i++) {
    spider.update(1 / 60, {riding, grounded: false, velocity, surface})
    for (const leg of spider.legs) assert.ok(Math.abs(leg.foot.y + RIDE) < .1)
  }
})

test('the claws pull hand over hand, stay planted under load and release smoothly', () => {
  const spider = createSpider({density: .01}), {root, legs} = spider
  root.rotation.set(.35, .61, Math.PI)
  const velocity = new V(0, 0, .22).applyQuaternion(root.quaternion)
  const riding = {grip: new V(), distance: 0, t: .5, blend: 0}
  const planted = legs.map(() => 0), side = new V(), previous = legs.map(() => new V())
  const centre = new V(.11, .15, -.3)
  for (let i = 0; i < 30; i++) spider.update(1 / 120, {grounded: false, velocity, flight: .4})
  for (let i = -30; i <= 310; i++) {
    riding.blend = T.MathUtils.smoothstep(Math.min(i + 30, 310 - i), 0, 30)
    riding.distance = T.MathUtils.clamp(i, 0, 280) * .0001
    root.position.copy(centre).addScaledVector(velocity, riding.distance / .22)
    riding.grip.set(0, -.009, 0).applyQuaternion(root.quaternion).add(root.position)
    spider.update(1 / 120, {grounded: false, velocity, riding, flight: .4})
    spider.body.updateMatrix()
    let contacts = 0
    legs.forEach((leg, j) => {
      const tip = side.set(0, leg.bone[2], 0).applyMatrix4(leg.bones[2].matrix).applyMatrix4(spider.body.matrix)
      assert.ok(tip.length() < 22 && (i === -30 || tip.distanceTo(previous[j]) < 2), 'discontinuity on leg ' + j + ' at ' + i)
      if (riding.blend === 1 && Math.hypot(tip.x, tip.y + 9) < .225) {
        if (i > 0 && Math.hypot(previous[j].x, previous[j].y + 9) < .225)
          assert.ok(Math.abs(previous[j].z - tip.z - .1) < .01, 'foot sliding along strand')
        contacts++; planted[j]++
      }
      previous[j].copy(tip)
    })
    if (riding.blend === 1) assert.ok(contacts >= 2, 'fewer than two claws holding the strand')
  }
  assert.ok(planted.every(n => n > 70 && n < 100), 'all legs take turns bearing the weight')
})

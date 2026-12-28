import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSpider, RIDE} from '../src/spider.js'
import {createLegs} from '../src/net/legs.js'
import {pack, unpack} from '../src/net/track.js'

const surface = (p, out) => out.copy(p).setY(0)
function posed() {
  const spider = createSpider({density: .01})
  spider.root.position.set(.17, RIDE * .001, -.23)
  spider.plant(surface)
  spider.update(1 / 60, {grounded: true, surface, velocity: new T.Vector3()})
  spider.root.updateMatrixWorld(true)
  return spider
}

test('all 24 sleeves and 16 pins follow the live bones during running and jumping', () => {
  const spider = posed(), scene = new T.Scene(), gear = createLegs(scene, 4)
  const [sleeves, pins] = scene.children[0].children
  const velocity = new T.Vector3(.25, 0, 0)
  const at = new T.Matrix4(), axis = new T.Vector3(), expected = new T.Vector3()
  function attached(mesh, index, bone, column) {
    mesh.getMatrixAt(index, at)
    assert.ok(at.determinant() > 0)
    assert.ok(axis.setFromMatrixPosition(at).distanceTo(expected.setFromMatrixPosition(bone.matrixWorld)) < 1e-7)
    axis.setFromMatrixColumn(at, column).normalize()
    expected.setFromMatrixColumn(bone.matrixWorld, column).normalize()
    assert.ok(axis.dot(expected) > .99999)
  }
  gear.update(1.2, spider, true, true)
  for (let frame = 0; frame < 24; frame++) {
    spider.root.position.addScaledVector(velocity, 1 / 60)
    spider.root.rotation.y += .04
    spider.update(1 / 60, {grounded: frame < 12, flight: (frame - 12) / 12, surface, velocity})
    spider.root.updateMatrixWorld(true)
    gear.update(1 / 60, spider, true, true)
    assert.equal(sleeves.count, 24)
    assert.equal(pins.count, 16)
    let s = 0, p = 0
    for (const leg of spider.legs) for (const [j, bone] of leg.bones.entries()) {
      attached(sleeves, s++, bone, 1)
      if (j) attached(pins, p++, bone, 0)
    }
  }
  gear.dispose()
})

test('paired deployment is frame-rate independent and reverses smoothly before completion', () => {
  const spider = posed()
  function sample(hz) {
    const scene = new T.Scene(), gear = createLegs(scene)
    const rig = scene.children[0], [sleeves, pins] = rig.children
    const pose = () => [sleeves, pins].map(m => Array.from(m.instanceMatrix.array.slice(0, m.count * 16), n => n.toFixed(8)))
    function advance(frames, armed) {
      for (let i = 0; i < frames; i++) {
        gear.update(1 / hz, spider, armed, true)
        assert.equal(sleeves.count % 2, 0)
        assert.equal(pins.count % 2, 0)
      }
    }
    advance(hz / 2, true)
    assert.ok(sleeves.count > 0 && sleeves.count < 24)
    const halfway = pose()
    gear.update(0, spider, false, true)
    assert.deepEqual(pose(), halfway)
    advance(hz / 10, false)
    assert.ok(sleeves.count * 16 < halfway[0].length)
    const retracted = pose()
    gear.update(0, spider, true, true)
    assert.deepEqual(pose(), retracted)
    advance(hz, true)
    assert.equal(sleeves.count, 24)
    advance(hz / 2, false)
    assert.equal(rig.visible, false)
    gear.dispose()
    return [halfway, retracted]
  }
  assert.deepEqual(sample(30), sample(120))
})

test('removing one rig preserves shared alloy maps until the last rig is gone', () => {
  const scene = new T.Scene(), mine = createLegs(scene), peer = createLegs(scene, 4)
  const [local, remote] = scene.children, material = local.children[0].material
  const maps = [material.map, material.normalMap, material.roughnessMap]
  const released = new Set()
  const pieces = [material, ...local.children, ...local.children.map(m => m.geometry)]
  for (const item of [...maps, ...pieces]) item.addEventListener('dispose', () => released.add(item))
  assert.equal(remote.children[0].material.map, material.map)
  mine.dispose()
  assert.equal(local.parent, null)
  assert.deepEqual(released, new Set(pieces))
  peer.dispose()
  assert.equal(scene.children.length, 0)
  assert.deepEqual(released, new Set([...pieces, ...maps]))
})

test('the leg drive survives a JSON relay without changing shell, combat or older pose fields', () => {
  const pose = {t: 123, at: [0, .005, .12], q: [0, 0, 0, 1], mode: 'air', flight: .4, crouch: 0, ready: .2,
    here: true, nerve: 2, hurt: true, signal: 4, level: 10, spring: 3, title: 9, stars: 3, score: 320, run: 2, caught: 4, colour: 8}
  for (const shield of [true, false]) {
    const legacy = pack({...pose, shield})
    const powered = JSON.parse(JSON.stringify(pack({...pose, shield, bionic: true})))
    assert.equal(powered.length, 16)
    assert.equal(powered[8], legacy[8] - 2 ** 31)
    const old = unpack(legacy, 123)
    assert.equal(old.bionic, false)
    assert.equal(old.shield, shield)
    assert.deepEqual(unpack(powered, 123), {...old, bionic: true})
  }
})

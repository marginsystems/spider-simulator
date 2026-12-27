import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer} from '../src/player.js'

const V = T.Vector3, idle = new T.Vector2(), ahead = new T.Vector2(0, 1), back = new T.Vector2(0, -1)
const floor = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2).toNonIndexed(), table = new MeshBVH(floor)
function spider(events = {}, bvh = table) {
  const p = createPlayer(bvh, events)
  p.reset(); p.pos.set(0, .0052, 0); p.forward.set(0, 0, -1)
  return p
}
const other = (z, side = 1) => ({pos: new V(0, .0052, z), forward: new V(0, 0, -1), side})

test('identical spawn poses separate in opposite directions without gaining momentum', () => {
  const a = spider(), b = spider(), left = other(0, -1), right = other(0, 1)
  a.crowd = [left]; b.crowd = [right]
  for (let i = 0; i < 30; i++) {
    left.pos.copy(b.pos); right.pos.copy(a.pos)
    a.update(1 / 120, idle, 0); b.update(1 / 120, idle, 0)
    if (!i) assert.ok(a.pos.x < 0 && a.pos.x >= -.00251 && b.pos.x > 0 && b.pos.x <= .00251)
  }
  assert.ok(Math.abs(a.pos.distanceTo(b.pos) - .015) < .0001)
  assert.equal(a.vel.length() + b.vel.length(), 0)
})

test('a runner stops at the same distance across frame rates, then backs away freely', () => {
  for (const hz of [20, 60, 144]) {
    const p = spider(), rival = other(-.031)
    p.crowd = [rival]; p.vel.z = -.28
    let bump = 0
    for (let i = 0; i < hz; i++) {
      p.update(1 / hz, ahead, 0)
      assert.ok(p.pos.z - rival.pos.z >= .02199)
      bump = Math.max(bump, p.touch)
    }
    assert.ok(bump > .5 && p.pos.z < -.0089)
    for (let i = 0; i < hz / 3; i++) p.update(1 / hz, back, 0)
    assert.ok(p.pos.z > .02)
  }
})

test('a walking rival displaces a crouched spider without breaking its charge or crossing its centre', () => {
  const p = spider(), rival = other(-.032)
  p.crowd = [rival]; p.press()
  for (let i = 0; i < 12; i++) {
    rival.pos.z += .01
    p.plan(ahead, 0, null); p.update(.05, idle, 0)
    assert.ok(p.pos.z - rival.pos.z >= .02199)
  }
  assert.ok(p.charging && p.charge > .99)
  assert.equal(p.vel.length(), 0)
})

test('a fresh approach limits movement, while a stale or crossing snapshot cannot block the way', () => {
  const p = spider(), rival = other(-.036)
  p.crowd = [rival]; rival.fresh = true; rival.latest = [0, .0052, -.024]
  p.vel.z = -.2; p.update(.05, ahead, 0)
  assert.ok(Math.abs(p.pos.z + .002) < .0001)
  rival.latest[2] = -.013; p.update(.05, idle, 0)
  assert.ok(Math.abs(p.pos.z + .002) < .0001, 'no shove from a position we cannot see yet')
  rival.fresh = false; p.update(.05, ahead, 0)
  assert.ok(p.pos.z < -.004)
  rival.fresh = true; rival.latest[2] = .001; p.update(.05, ahead, 0)
  assert.ok(p.pos.z < -.009)
})

test('a spider on the far side of thin furniture cannot push through it', () => {
  const wall = new T.PlaneGeometry(2, 2).translate(0, 0, -.009).toNonIndexed()
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([...floor.attributes.position.array, ...wall.attributes.position.array], 3))
  const p = spider({}, new MeshBVH(g))
  p.crowd = [other(-.018)]
  p.update(.05, idle, 0)
  assert.ok(Math.abs(p.pos.z) < .0001)
})

test('a pounce can rebound on its final segment before touching the floor, once per leap', () => {
  let hits = 0, lands = 0
  const p = spider({
    flight(from, to) {
      assert.ok(from.y > .0052 && to.y < .0052)
      hits++; p.bounce(new V(0, 0, 1))
    },
    land() { lands++ }
  })
  p.mode = 'air'; p.leaping = true; p.airTime = .1; p.pos.y = .0053; p.vel.y = -.4
  p.update(.02, idle, 0)
  assert.equal(hits, 1); assert.equal(lands, 0)
  assert.ok(p.thrown && !p.leaping && p.vel.y > 0)
  p.update(.15, idle, 0)
  assert.equal(hits, 1); assert.equal(lands, 1)
})

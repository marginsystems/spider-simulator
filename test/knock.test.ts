import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer} from '../src/player.ts'
import type {Player} from '../src/player.ts'
const V = T.Vector3,
  none = new T.Vector2(),
  ahead = new T.Vector2(0, 1),
  mute = new Proxy({}, {get: () => () => {}}),
  g = new T.BufferGeometry()
g.setAttribute(
  'position',
  new T.Float32BufferAttribute(
    new T.BoxGeometry(1.72, 0.02, 0.96).translate(0, -0.01, 0).toNonIndexed().attributes.position.array,
    3,
  ),
)
const bvh = new MeshBVH(g)
const at = (x = 0, z = 0, yaw = 0) => {
  const p = createPlayer(bvh, mute)
  p.reset()
  p.pos.x = x
  p.pos.z = z
  p.forward.set(Math.sin(yaw), 0, Math.cos(yaw))
  p.update(1 / 60, none, 0)
  return p
}
const back = (p: Player) => new V(0, 1, 0).applyQuaternion(p.orientation).y,
  run = (p: Player, seconds: number, input = none, yaw = 0, each: (t: number) => void = () => {}) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      p.update(1 / 60, input, yaw)
      each(t)
    }
  }

test('a hit throws it a few centimetres, it turns over once and lands on its feet, still facing the same way', () => {
  for (const [x, z] of [
    [0.5, 0],
    [-0.4, 0.3],
    [0, -0.5],
  ]) {
    const p = at(),
      face = p.forward.clone(),
      from = p.pos.clone()
    let over = 1,
      high = 0
    assert.ok(p.knock(new V(x, 0.4, z)))
    run(p, 0.5, none, 0, () => {
      over = Math.min(over, back(p))
      high = Math.max(high, p.pos.y)
    })
    assert.equal(p.mode, 'ground')
    assert.ok(over < -0.8, 'it turns over: ' + over)
    assert.ok(back(p) > 0.999, 'on its feet: ' + back(p))
    const d = p.pos.distanceTo(from)
    assert.ok(d > 0.025 && d < 0.09, (d * 100).toFixed(1) + ' cm')
    assert.ok(high > 0.01)
    assert.ok(p.forward.dot(face) > 0.99)
  }
})
test('one that is beaten stays on its back, whatever is pressed, until it starts anew', () => {
  const p = at()
  p.knock(new V(0.3, 0.5, 0), true)
  run(p, 0.6)
  assert.ok(back(p) < -0.99)
  const lies = p.pos.clone()
  run(p, 0.5, ahead)
  p.press()
  run(p, 0.3, ahead)
  assert.ok(p.pos.distanceTo(lies) < 0.004)
  assert.ok(back(p) < -0.99)
  p.reset()
  p.update(1 / 60, none, 0)
  assert.ok(back(p) > 0.999)
})
test('a hit takes the crouch away, and one that hangs on its thread cannot be hit', () => {
  const p = at()
  p.press()
  run(p, 0.3)
  assert.ok(p.charging)
  p.knock(new V(0.3, 0.3, 0))
  assert.ok(!p.charging)
  p.release()
  run(p, 0.5)
  assert.equal(p.mode, 'ground')
  assert.ok(!p.leaping)
  const q = at(0.84)
  q.knock(new V(0.8, 0.3, 0))
  run(q, 0.45)
  assert.equal(q.mode, 'reel')
  assert.equal(q.knock(new V(0.3, 0.3, 0)), false)
  run(q, 3)
  assert.equal(q.mode, 'ground')
  assert.ok(back(q) > 0.99, 'back on the table, on its feet')
})
test('after a pounce that finds somebody it springs back and goes on facing them', () => {
  const p = at(0, 0, 0)
  p.press()
  run(p, 0.3, ahead, Math.PI, () => p.plan(ahead, Math.PI, new V(0, 0.005, 0.06)))
  p.release()
  for (let i = 0; i < 30 && p.mode !== 'air'; i++) {
    p.plan(ahead, Math.PI, new V(0, 0.005, 0.06))
    p.update(1 / 240, none, Math.PI)
  }
  assert.equal(p.mode, 'air')
  for (let i = 0; i < 12; i++) p.update(1 / 240, none, Math.PI)
  const z = p.pos.z
  p.bounce(new V(0, 0, -1))
  run(p, 0.4)
  assert.equal(p.mode, 'ground')
  assert.ok(p.pos.z < z - 0.01)
  assert.ok(p.forward.z > 0.9)
})
test('two that walk into each other do not pass through, and slide past if they can', () => {
  const p = at(0, -0.05, 0),
    o = {pos: new V(0, p.pos.y, 0), forward: new V(1, 0, 0)}
  p.crowd = [o]
  let near = 9,
    touch = 0
  run(p, 1.2, ahead, Math.PI, () => {
    near = Math.min(near, p.pos.distanceTo(o.pos))
    touch = Math.max(touch, p.touch)
  })
  assert.ok(near > 0.012, 'as near as ' + (near * 1000).toFixed(1) + ' mm')
  assert.ok(p.pos.z < 0)
  assert.ok(touch > 0.5, 'touch ' + touch)
  const q = at(0.006, -0.05, 0)
  q.crowd = [o]
  run(q, 1.6, ahead, Math.PI, () => {
    near = Math.min(near, q.pos.distanceTo(o.pos))
  })
  assert.ok(q.pos.z > 0.02, 'it got past: ' + q.pos.z)
  assert.ok(near > 0.009, 'as near as ' + (near * 1000).toFixed(1) + ' mm')
})
test('two in the same place move apart, and then stand still', () => {
  const p = at(0, 0, 0),
    q = at(0.004, 0.002, 1.2)
  p.crowd = [q]
  q.crowd = [p]
  for (let i = 0; i < 90; i++) {
    p.update(1 / 60, none, 0)
    q.update(1 / 60, none, 0)
  }
  const d = p.pos.distanceTo(q.pos)
  assert.ok(d > 0.012 && d < 0.024, (d * 1000).toFixed(1) + ' mm')
  const was = p.pos.clone()
  run(p, 0.5)
  assert.ok(p.pos.distanceTo(was) < 0.001)
})
test('one that the swatter gets in the middle of its tumble lies the right way up', () => {
  const p = at()
  p.knock(new V(0.5, 0.42, 0))
  run(p, 0.05)
  assert.ok(back(p) < 0.5, 'it is turning over')
  p.pin()
  assert.ok(back(p) > 0.999)
  run(p, 0.2)
  assert.ok(back(p) > 0.999)
  assert.equal(p.mode, 'ground')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createArc, createCrumbs, createTufts} from '../src/effects.ts'
import {G} from '../src/player.ts'

const m = new T.Matrix4(),
  at = (mesh: T.InstancedMesh, i: number) => {
    mesh.getMatrixAt(i, m)
    return new T.Vector3().setFromMatrixPosition(m)
  }
test('the dots lie on the path of the leap, and go away after it', () => {
  const scene = new T.Scene(),
    arc = createArc(scene),
    dots = scene.children[0] as T.InstancedMesh,
    player = {
      pos: new T.Vector3(0.1, 0.02, 0),
      lift: new T.Vector3(0, 0.003, 0),
      leap: new T.Vector3(0.5, 0.6, -0.2),
      flight: 0.12,
      charging: true,
      leaping: false,
    }
  for (let i = 0; i < 30; i++) arc(1 / 60, player, true)
  assert.ok(dots.visible)
  for (let i = 0; i < dots.count; i++) {
    const t = (player.flight * (i + 1.5)) / (dots.count + 1),
      p = at(dots, i)
    assert.ok(
      Math.abs(p.x - 0.1 - 0.5 * t) < 1e-6 && Math.abs(p.y - 0.023 - 0.6 * t + (G * t * t) / 2) < 1e-6,
      'dot ' + i,
    )
  }
  player.charging = false
  for (let i = 0; i < 60; i++) arc(1 / 60, player, true)
  assert.ok(!dots.visible)
  player.charging = true
  for (let i = 0; i < 60; i++) arc(1 / 60, player, false)
  assert.ok(!dots.visible, 'dots outside a round')
})
test('crumbs draw only live instances and leave the GPU buffer alone between bursts', () => {
  const scene = new T.Scene(),
    crumbs = createCrumbs(scene),
    mesh = scene.children[0] as T.InstancedMesh,
    p = new T.Vector3()
  const idle = () => {
    const before = mesh.instanceMatrix.version
    crumbs.update(1 / 60)
    assert.equal(mesh.count, 0)
    assert.equal(mesh.instanceMatrix.version, before)
  }
  idle()
  for (const amount of [4, 60]) {
    crumbs.burst(p, 0, amount)
    crumbs.update(1 / 60)
    assert.equal(mesh.count, amount)
    crumbs.burst(p, 0, 40)
    crumbs.update(1 / 60)
    assert.equal(mesh.count, Math.min(amount + 40, 90))
    for (let i = 0; i < 400; i++) crumbs.update(1 / 60)
    idle()
  }
})

test('crumbs fly up and never fall through the table', () => {
  const scene = new T.Scene(),
    crumbs = createCrumbs(scene),
    mesh = scene.children[0] as T.InstancedMesh
  crumbs.burst(new T.Vector3(0.2, 0, 0.1), 0.05)
  let top = 0
  for (let k = 0; k < 120; k++) {
    crumbs.update(1 / 60)
    for (let i = 0; i < 60; i++) {
      const y = at(mesh, i).y
      top = Math.max(top, y)
      assert.ok(y > 0.05, 'crumb ' + i + ' at ' + y)
    }
  }
  assert.ok(top > 0.06)
})

test('hairs fly the way of the blow, fall, and are gone within 0.7 s', () => {
  const scene = new T.Scene(),
    tufts = createTufts(scene),
    mesh = scene.children[0] as T.InstancedMesh,
    pos = new T.Vector3(0.1, 0.02, 0),
    dir = new T.Vector3(3, 0, 0),
    mean = () => {
      const c = new T.Vector3()
      for (let i = 0; i < mesh.count; i++) c.add(at(mesh, i))
      return c.divideScalar(mesh.count)
    },
    tint = new T.Color()
  tufts.update(1 / 60)
  assert.equal(mesh.count, 0)
  tufts.burst(pos, dir, 0x2f8fff, 40)
  tufts.update(1 / 60)
  assert.equal(mesh.count, 40)
  assert.deepEqual([pos.x, dir.x], [0.1, 3], 'it changed what it was given')
  for (let i = 0; i < 40; i++) {
    mesh.getMatrixAt(i, m)
    const long = new T.Vector3().setFromMatrixScale(m).y
    assert.ok(long >= 0.00099 && long <= 0.003, 'a hair of ' + long)
    mesh.getColorAt(i, tint)
    assert.ok(tint.b > tint.r)
  }
  const first = mean()
  for (let i = 0; i < 6; i++) tufts.update(1 / 60)
  const then = mean()
  assert.ok(then.x > first.x + 0.01 && Math.abs(then.z) < 0.01, 'they went ' + then.toArray())
  for (let i = 0; i < 16; i++) tufts.update(1 / 60)
  assert.ok(mean().y < then.y, 'they do not fall')
  for (let i = 0; i < 20; i++) tufts.update(1 / 60)
  assert.equal(mesh.count, 0)
})
test('many hits at once never need more hairs than there are', () => {
  const scene = new T.Scene(),
    tufts = createTufts(scene),
    mesh = scene.children[0] as T.InstancedMesh
  for (let i = 0; i < 12; i++) tufts.burst(new T.Vector3(), new T.Vector3(), 0xffffff, 40)
  tufts.update(1 / 60)
  assert.equal(mesh.count, mesh.instanceMatrix.count)
  assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
  assert.equal(scene.children.length, 1)
})

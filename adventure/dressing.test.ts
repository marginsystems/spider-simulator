import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {dress, spare, waterFX, NEARBY} from './street/dressing.ts'

const box = () => new T.BoxGeometry(0.01, 0.01, 0.01)
function cast(mesh: T.InstancedMesh, eye: T.Camera) {
  const r = {} as T.WebGLRenderer,
    depth = new T.MeshDepthMaterial()
  const args = [r, new T.Scene(), eye, eye, mesh.geometry, depth, new T.Group()] as const
  mesh.onBeforeShadow(...args)
  const n = mesh.count
  mesh.onAfterShadow(...args)
  return n
}
const narrow = new T.OrthographicCamera(-0.132, 0.132, 0.132, -0.132, 0.02, 0.85),
  wide = new T.OrthographicCamera(-1.3, 1.3, 1, -1, -0.05, 5.2)

test('the close shadow map draws only the pieces around the spider, every other view all of them', () => {
  const stage = new T.Group(),
    whole = new T.InstancedMesh(box(), new T.MeshStandardMaterial(), 100)
  for (let i = 0; i < 100; i++) whole.setMatrixAt(i, new T.Matrix4().makeTranslation(0, 0, -i * 0.05))
  stage.add(whole)
  const follow = spare(stage, whole),
    few = stage.children[1] as T.InstancedMesh
  assert.equal(cast(whole, narrow), 100)
  assert.equal(cast(few, narrow), 0)
  for (const z of [0, -1, -1.09, -2.5]) {
    follow({x: 0, y: 0, z})
    assert.equal(cast(whole, narrow), 0)
    assert.equal(cast(whole, wide), 100)
    assert.equal(cast(few, wide), 0)
    assert.equal(whole.count, 100)
    assert.equal(few.count, 0)
    const seen = new Set<number>(),
      m = new T.Matrix4()
    for (let i = 0; i < cast(few, narrow); i++)
      seen.add(Math.round(-m.fromArray(few.instanceMatrix.array, i * 16).elements[14] / 0.05))
    for (let i = 0; i < 100; i++) if (Math.abs(-i * 0.05 - z) < NEARBY - 0.11) assert.ok(seen.has(i), `piece ${i}`)
    assert.ok(seen.size < 30)
  }
})

test('every kind of grit and litter spares the close shadow map', () => {
  const stage = new T.Group(),
    prop = () => new T.Group().add(new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial()))
  const follow = dress(stage, [prop(), prop(), prop(), prop()], () => new T.Object3D())
  follow({x: 0, y: 0, z: -1})
  const sets = stage.children.filter((o): o is T.InstancedMesh => (o as T.InstancedMesh).isInstancedMesh)
  const sum = (f: (o: T.InstancedMesh) => number) => sets.reduce((n, o) => n + f(o), 0)
  assert.equal(
    sum(o => o.count),
    3213,
  )
  assert.equal(
    sum(o => cast(o, wide)),
    3213,
  )
  const near = sum(o => cast(o, narrow))
  assert.ok(near > 20 && near < 400, `${near} pieces near the spider`)
})

test('waterFX skips instanceMatrix uploads while no splash drops are active', () => {
  const stage = new T.Group(),
    fx = waterFX(stage),
    drops = stage.children[0] as T.InstancedMesh,
    v0 = drops.instanceMatrix.version
  fx.tick(0.016)
  fx.tick(0.016)
  assert.equal(drops.count, 0)
  assert.equal(drops.instanceMatrix.version, v0)
  fx.burst(0, 0, false)
  fx.tick(0.016)
  assert.ok(drops.count > 0)
  assert.ok(drops.instanceMatrix.version > v0)
  for (let i = 0; i < 60; i++) fx.tick(0.1)
  assert.equal(drops.count, 0)
  const v1 = drops.instanceMatrix.version
  fx.tick(0.016)
  assert.equal(drops.instanceMatrix.version, v1)
})

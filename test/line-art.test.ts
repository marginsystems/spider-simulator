import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSilk} from '../src/silk.ts'
import type {DrawnLine} from '../src/line-art.ts'
import {createSway, DRAWN} from '../src/sway.ts'
import {disposeScene} from '../src/lifecycle.ts'
import {createDust} from '../src/effects.ts'

type Cords = T.Mesh<T.BufferGeometry<Record<'position' | 'normal' | 'ply', T.BufferAttribute>>, T.Material>

const V = T.Vector3
test('a full room shares the same two draws, without joining adjacent lines', () => {
  const scene = new T.Scene(),
    silk = createSilk(scene)
  const lines = Array.from({length: 16}, (_, i): DrawnLine => ({
    points: Array.from({length: DRAWN + 4}, (_, j) => new V(i, Math.min(j, 20) * 0.005, Math.max(0, j - 20) * 0.005)),
    age: 2,
    left: 10,
    local: i === 0,
    grip: new V(i, 0.05, 0),
  }))
  lines[0].normals = [new V(0, 1, 0), new V(0, 0, -1)]
  silk.lines(lines)
  silk.update(0.01, 2)
  const pins = (scene.children as T.InstancedMesh[]).find(o => o.isInstancedMesh)!
  const cords = (scene.children as Cords[]).find(o => o.geometry.attributes.ply)!
  const {
    index,
    attributes: {position, normal, ply},
  } = cords.geometry as Cords['geometry'] & {index: T.BufferAttribute}
  assert.equal(pins.count, 32)
  assert.equal(cords.geometry.drawRange.count, index.count)
  for (let i = 0; i < index.count; i += 3) {
    const x = position.getX(index.getX(i))
    assert.ok(Math.abs(x - position.getX(index.getX(i + 1))) < 0.001)
    assert.ok(Math.abs(x - position.getX(index.getX(i + 2))) < 0.001)
  }
  const n = new V()
  for (let i = 0; i < normal.count; i++) assert.ok(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < 1e-6)
  silk.lines([{...lines[0], left: 0}])
  assert.equal(ply.getW(0), 1, 'the last trip still has silk under the claws')
  lines[0].grip = null
  lines[0].left = 0.5
  silk.lines([lines[0]])
  assert.equal(pins.count, 2)
  assert.equal(cords.geometry.drawRange.count, index.count / lines.length)
  assert.ok(ply.getW(0) > 0 && ply.getW(0) < 1)
  silk.lines([{...lines[0], left: 0}])
  assert.ok(!pins.visible && !cords.visible)
  silk.lines(lines)
  silk.clear()
  assert.equal(pins.count, 0)
  assert.equal(cords.geometry.drawRange.count, 0)
  let disposed = 0
  pins.addEventListener('dispose', () => disposed++)
  disposeScene(scene)
  assert.equal(disposed, 1)
})

test('a strand in use is drawn through the claws, with its knots where they were tied, and lights up where it can be taken', () => {
  const scene = new T.Scene(),
    silk = createSilk(scene),
    points = Array.from({length: 48}, (_, i) => new V(i * 0.01, 0.3, 0)),
    sway = createSway({points, size: points.map(p => p.x), length: 0.47})
  const line: DrawnLine = {points, sway, age: 2, left: 10, local: true, grip: null, glow: 0, at: new V(0.2, 0.3, 0)},
    cords = (scene.children as Cords[]).find(o => o.geometry.attributes.ply)!,
    pins = (scene.children as T.InstancedMesh[]).find(o => o.isInstancedMesh)!,
    {position, ply} = cords.geometry.attributes,
    m = new T.Matrix4()
  const low = () => {
      let y = 9
      for (let i = 0; i < cords.geometry.drawRange.count; i++)
        y = Math.min(y, position.getY(cords.geometry.index!.getX(i)))
      return y
    },
    bright = () => {
      let k = 0
      for (let i = 0; i < cords.geometry.drawRange.count; i++) k = Math.max(k, ply.getZ(cords.geometry.index!.getX(i)))
      return k
    }
  silk.lines([line])
  assert.ok(low() > 0.2997)
  assert.equal(bright(), 0)
  sway.bear(0.2, new V(0, -0.012, 0))
  line.grip = sway.at(0.2, new V())
  silk.lines([line])
  assert.ok(low() < 0.2885 && low() > 0.287)
  assert.ok(bright() > 0.4)
  for (const i of [0, 1]) {
    pins.getMatrixAt(i, m)
    assert.ok(Math.abs(new V().setFromMatrixPosition(m).y - 0.3) < 1e-6)
  }
  line.grip = null
  sway.free()
  line.glow = 1
  silk.lines([line])
  assert.ok(bright() > 0.5)
  disposeScene(scene)
})

test('only silk leaves the mark that keeps it sharp in front of the lens', () => {
  const scene = new T.Scene()
  createSilk(scene)
  const threads = (scene.children as Cords[]).filter(o => o.material.blending === T.CustomBlending)
  assert.equal(threads.length, 2, 'the safety threads and the lines')
  for (const {material: m} of threads)
    assert.deepEqual(
      [m.transparent, m.blendSrc, m.blendDst, m.blendSrcAlpha, m.blendDstAlpha],
      [true, T.SrcAlphaFactor, T.OneMinusSrcAlphaFactor, T.OneFactor, T.OneFactor],
    )
  const air = new T.Scene()
  createDust(air)
  for (const {material: m} of air.children as Cords[])
    assert.deepEqual(
      [m.blendSrc, m.blendDst, m.blendSrcAlpha, m.blendDstAlpha],
      [T.SrcAlphaFactor, T.OneFactor, T.ZeroFactor, T.OneFactor],
    )
  disposeScene(scene)
  disposeScene(air)
})

test('createSilk skips dynamic buffer uploads when idle and resumes when threads are active', () => {
  const scene = new T.Scene(),
    silk = createSilk(scene),
    mesh = scene.children[0] as T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>,
    from = mesh.geometry.attributes.from as T.InstancedBufferAttribute,
    look = mesh.geometry.attributes.look as T.InstancedBufferAttribute
  const v0 = from.version,
    l0 = look.version
  silk.update(0.016, 1)
  silk.update(0.016, 2)
  assert.equal(from.version, v0)
  assert.equal(look.version, l0)
  assert.equal(mesh.visible, false)
  silk.leave(new V(0, 0, 0), new V(0, 0.1, 0), 0.001, 0.05)
  silk.update(0.016, 3)
  assert.equal(mesh.visible, true)
  assert.ok(from.version > v0 && look.version > l0)
  silk.update(0.1, 4)
  assert.equal(mesh.visible, false)
  const v1 = from.version,
    l1 = look.version
  silk.update(0.016, 5)
  assert.equal(from.version, v1)
  assert.equal(look.version, l1)
  disposeScene(scene)
})

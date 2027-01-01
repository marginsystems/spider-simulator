import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {batches, compileView, drawables, drawBatch} from '../src/warmup.ts'
import {createDawn} from '../src/stage.ts'

import type {Stage} from '../src/stage.ts'

type Wall = string & T.Texture

test('compile batches retain hidden variants of a shared material, without revisiting children', async t => {
  const root = new T.Group(),
    parent = new T.Mesh(),
    child = new T.InstancedMesh(parent.geometry, parent.material, 1)
  root.visible = false
  root.add(parent)
  parent.add(child)
  const extra = Array.from({length: 32}, () => new T.Mesh(parent.geometry, parent.material))
  root.add(...extra, new T.DirectionalLight())
  let clock = 0,
    pauses = 0
  t.mock.method(performance, 'now', () => clock)
  const compiled: T.Object3D[] = []
  await batches(
    drawables(root),
    async () => {
      pauses++
    },
    batch => {
      const view = compileView(batch)
      view.traverse(o => compiled.push(o))
      clock += 2
    },
  )
  assert.ok(pauses > 1 && pauses < compiled.length)
  assert.deepEqual(compiled, [parent, child, ...extra])
  assert.equal(child.parent, parent)
  assert.equal(root.visible, false)
})

test('an expensive first draw yields immediately and the next frame starts small', async t => {
  let clock = 0
  const events: (string | number)[] = []
  t.mock.method(performance, 'now', () => clock)
  await batches(
    [1, 2, 3, 4, 5, 6, 7, 8],
    async () => {
      events.push('pause')
    },
    batch => {
      events.push(batch.length)
      clock += batch[0] === 1 ? 9 : 1
    },
  )
  assert.deepEqual(events, [1, 'pause', 1, 2, 4])
})

test('one shadow for both targets, and full restoration even on a failed draw', () => {
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(),
    lamp = new T.DirectionalLight()
  const group = new T.Group(),
    mesh = new T.Mesh(),
    instances = new T.InstancedMesh(mesh.geometry, mesh.material, 1)
  mesh.geometry.setDrawRange(6, 90)
  eye.layers.set(5)
  lamp.layers.enable(5)
  mesh.layers.set(2)
  mesh.frustumCulled = false
  group.visible = mesh.visible = false
  instances.count = 0
  group.add(mesh, instances)
  scene.add(group, lamp)
  let target: string | null = 'live',
    calls: [target: string | null, shadows: boolean][],
    failure: string | undefined
  const renderer = {
    shadowMap: {autoUpdate: true},
    setRenderTarget(t: string | null) {
      target = t
    },
    getRenderTarget() {
      return target
    },
    render(room: T.Scene, camera: T.Camera) {
      assert.equal(room.background, 'sky')
      assert.equal(instances.count, 1)
      assert.deepEqual(instances.geometry.drawRange, {start: 6, count: 3})
      assert.ok(group.visible && mesh.visible && !instances.frustumCulled)
      for (const o of [mesh, instances, lamp]) assert.ok(camera.layers.test(o.layers))
      calls.push([target, this.shadowMap.autoUpdate])
      if (target === failure) throw new Error('draw failed')
    },
  }
  for (const [shadows, casts, fail] of [
    [true, true],
    [false, true],
    [true, false],
    [true, true, 'plain'],
    [true, true, 'spot'],
  ] as [shadows: boolean, casts: boolean, fail?: string][]) {
    calls = []
    failure = fail
    instances.castShadow = casts
    const run = () =>
      drawBatch(renderer, scene, eye, [lamp], 'sky' as Wall, 'spot', 'plain', [mesh, instances], shadows)
    if (fail) assert.throws(run, /draw failed/)
    else {
      run()
      assert.deepEqual(calls, [
        ['spot', casts && shadows],
        ['plain', false],
      ])
    }
    assert.equal(target, 'live')
    assert.equal(renderer.shadowMap.autoUpdate, true)
    assert.equal(scene.background, null)
    assert.equal(group.visible, false)
    assert.equal(mesh.visible, false)
    assert.equal(instances.visible, true)
    assert.equal(mesh.layers.mask, 4)
    assert.equal(instances.layers.mask, 1)
    assert.equal(lamp.layers.mask, 33)
    assert.equal(mesh.frustumCulled, false)
    assert.equal(instances.frustumCulled, true)
    assert.equal(instances.count, 0)
    assert.deepEqual(mesh.geometry.drawRange, {start: 6, count: 90})
  }
})

test('a slow renderer finishes the loading fade in wall time, independent of the simulation cap', async t => {
  let clock = 50
  t.mock.method(performance, 'now', () => clock)
  const scene = new T.Scene(),
    dawn = createDawn(scene, new T.DirectionalLight(), {fade: {}} as Stage)
  const ready = dawn.close()
  clock += 140
  dawn.step(0.05, 1)
  assert.equal(scene.environmentIntensity, 0.5)
  clock += 140
  dawn.step(0.05, 1)
  assert.equal(scene.environmentIntensity, 0)
  await ready
})

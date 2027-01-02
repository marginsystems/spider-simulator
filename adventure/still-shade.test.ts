import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createStillShade, castersIn, DRIFT} from './still-shade.ts'
import type {ShadeRenderer} from './still-shade.ts'

function rig() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(),
    sun = new T.DirectionalLight(),
    close = new T.DirectionalLight(),
    garden = new T.Group(),
    box = (name: string) => Object.assign(new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial()), {name})
  const tree = box('tree'),
    walker = box('walker')
  tree.castShadow = walker.castShadow = true
  garden.add(tree, box('plain'))
  scene.add(garden, walker)
  sun.shadow.map = new T.WebGLRenderTarget(8, 8)
  sun.shadow.autoUpdate = false
  const passes: string[] = []
  let target: T.WebGLRenderTarget | null = null,
    copies = 0
  const draw: T.WebGLShadowMap['render'] = (lights, world) => {
    if (!renderer.shadowMap.autoUpdate && !renderer.shadowMap.needsUpdate) return
    for (const l of lights) {
      if (!l.shadow!.autoUpdate && !l.shadow!.needsUpdate) continue
      const names: string[] = []
      const visit = (o: T.Object3D) => {
        if (!o.visible) return
        if (o.castShadow) names.push(o.name || 'kept')
        o.children.forEach(visit)
      }
      visit(world)
      passes.push((l === sun ? 'sun ' : 'close ') + names.join(','))
      l.shadow!.needsUpdate = false
    }
    renderer.shadowMap.needsUpdate = false
  }
  const canvas = new EventTarget()
  const renderer: ShadeRenderer = {
    domElement: canvas,
    shadowMap: {enabled: true, autoUpdate: true, needsUpdate: false, render: draw},
    getRenderTarget: () => target,
    setRenderTarget: t => {
      target = t
    },
    copyFramebufferToTexture: () => {
      assert.equal(target, sun.shadow.map)
      copies++
    },
  }
  const shade = createStillShade(renderer, scene, camera, sun, [garden])
  const light = new T.Vector3(0, 1, 0.5).normalize()
  const frame = (x: number, steady = true, eye: T.Camera = camera) => {
    shade.settle(sun.target.position.set(x, 0, 0), light, steady)
    sun.position.copy(sun.target.position).addScaledVector(light, 2)
    sun.shadow.needsUpdate = true
    passes.length = 0
    renderer.shadowMap.render([sun, close], scene, eye)
    assert.ok(tree.castShadow && walker.castShadow)
    assert.equal(scene.children.length, 2)
    return passes.join(' | ')
  }
  return {shade, frame, garden, light, renderer, draw, canvas, copies: () => copies}
}

test('only what casts a shadow is kept', () => {
  const g = new T.Group(),
    m = new T.Mesh()
  m.castShadow = true
  g.add(m, new T.Mesh())
  assert.deepEqual(castersIn([g]), [m])
})

test('what stands still is drawn once, what moves every frame', () => {
  const {frame, copies, garden, light} = rig()
  assert.equal(frame(0), 'sun tree,walker | close tree,walker')
  assert.equal(frame(0), 'sun tree | sun kept,walker | close tree,walker')
  assert.equal(frame(DRIFT / 2), 'sun kept,walker | close tree,walker')
  assert.equal(copies(), 1)
  assert.equal(frame(DRIFT * 1.5), 'sun tree | sun kept,walker | close tree,walker')
  garden.visible = false
  assert.equal(frame(DRIFT * 1.5), 'sun  | sun kept,walker | close walker')
  garden.visible = true
  light.set(0.2, 1, 0.5).normalize()
  assert.equal(frame(DRIFT * 1.5), 'sun tree,walker | close tree,walker')
  assert.equal(frame(DRIFT * 1.5), 'sun tree | sun kept,walker | close tree,walker')
  assert.equal(frame(DRIFT * 1.5, false), 'sun tree,walker | close tree,walker')
})

test('other cameras and a disposed cache draw as before', () => {
  const {frame, shade, renderer, draw} = rig()
  frame(0)
  frame(0)
  assert.equal(frame(0, true, new T.PerspectiveCamera()), 'sun tree,walker | close tree,walker')
  shade.rest()
  assert.equal(frame(0), 'sun tree | sun kept,walker | close tree,walker')
  shade.dispose()
  assert.equal(renderer.shadowMap.render, draw)
})

test('the kept picture is drawn again after the graphics card lost it', () => {
  const {frame, canvas, copies, shade} = rig()
  frame(0)
  frame(0)
  frame(0)
  assert.equal(copies(), 1)
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(frame(0), 'sun tree | sun kept,walker | close tree,walker')
  assert.equal(copies(), 2)
  shade.dispose()
})

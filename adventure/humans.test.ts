import test from 'node:test'
import type {TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {crowd} from './street/crowd.ts'
import {footfalls, sampleWalker} from './street/footfalls.ts'
import {itinerary} from './street/traffic.ts'
import {standStill} from './standstill.ts'
import soles from './street/soles.json' with {type: 'json'}
import {ORIGIN} from './world.ts'
import type {WalkerSample, WalkerShape} from './street/footfalls.ts'
import type {Part, Skinned, Solid} from './street/skin.ts'

async function data(name: string) {
  const b = await readFile(new URL('static/street/' + name, import.meta.url))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
async function fixtures(t: TestContext) {
  for (const [key, value] of Object.entries({
    self: globalThis,
    createImageBitmap: async () => ({width: 1024, height: 1024, close() {}}),
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else delete (globalThis as Record<string, unknown>)[key]
    })
    ;(globalThis as Record<string, unknown>)[key] = value
  }
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const load = async (name: string) => (await loader.parseAsync(await data(name + '.glb'), '')).scene
  return Promise.all([load('civilians'), load('footwear')])
}
const point = new T.Vector3(),
  expected = new T.Vector3()
const rest = new T.Vector3(),
  weighted = new T.Vector3(),
  transform = new T.Matrix4()

type Patched = {vertexShader: string; fragmentShader: string; uniforms: {walkPose?: T.IUniform<Float32Array>}}

function paletteFor(part: Solid) {
  const read = (material: T.Material, source: {vertexShader: string; fragmentShader: string}) => {
    const shader: Patched = {vertexShader: source.vertexShader, fragmentShader: source.fragmentShader, uniforms: {}}
    ;(material.onBeforeCompile as (shader: Patched) => void)(shader)
    assert.match(shader.vertexShader, /mat4 pose=/)
    assert.match(shader.vertexShader, /transformed=\(pose\*vec4\(transformed,1\.\)\)\.xyz/)
    return shader.uniforms.walkPose!.value
  }
  const palette = read(part.material, T.ShaderLib.standard)
  assert.equal(palette, read(part.customDepthMaterial!, T.ShaderLib.depth))
  assert.ok(palette.length <= 39 * 16)
  return palette
}

test('walkers draw both shoes and a complete posed body on the translated street', async t => {
  const [cast, shoes] = await fixtures(t)
  const stage = new T.Group(),
    scene = new T.Scene(),
    eye = new T.PerspectiveCamera(58, 1.8, 0.001, 100)
  const walkers = await crowd(stage, cast, await data('walk.bin'), null, {splash() {}}, shoes)
  stage.position.copy(ORIGIN)
  scene.add(stage)
  standStill(scene)
  const seen = new Set<string>()
  for (const time of [0, 0.182, 1.32, 3.09, 6.9, 12.2]) {
    eye.position.copy(ORIGIN).add(new T.Vector3(0, 0.05, 0.3))
    eye.lookAt(ORIGIN.clone().add(new T.Vector3(0, 0.015, -1)))
    walkers.advance(time, new T.Vector3())
    walkers.present(eye)
    scene.updateMatrixWorld(true)
    let count = 0
    for (const actor of stage.children.filter(k => k.name === 'man' || k.name === 'woman')) {
      count++
      seen.add(actor.name)
      let low = Infinity,
        high = -Infinity,
        soles = 0,
        contacts = 0
      const parts = new Set<string>()
      actor.traverseVisible((o: Part) => {
        if (o.name === 'Sole contact') {
          contacts++
          assert.ok(Math.abs(o.getWorldPosition(point).y - ORIGIN.y - 0.00018) < 1e-6)
        }
        if (!o.isMesh || !o.name.endsWith(' posed')) return
        assert.ok(!o.isSkinnedMesh && o.castShadow && o.receiveShadow)
        const name = o.name.slice(0, -6),
          source = actor.getObjectByName(name) as Skinned
        parts.add(name)
        const {attributes, index, drawRange} = o.geometry
        const palette = attributes.walkJoints && paletteFor(o)
        assert.equal((attributes.position as T.BufferAttribute).usage, T.StaticDrawUsage)
        if (name === 'Footwear') soles++
        const end = Math.min(index!.count, drawRange.start + drawRange.count)
        for (let j = drawRange.start; j < end; j += name === 'Footwear' ? 1 : 31) {
          const i = index!.getX(j)
          point.fromBufferAttribute(attributes.position, i)
          if (palette) {
            rest.copy(point)
            point.set(0, 0, 0)
            for (let k = 0; k < 4; k++) {
              const slot = attributes.walkJoints.getComponent(i, k)
              const weight = attributes.walkWeights.getComponent(i, k)
              transform.fromArray(palette, slot * 16)
              point.addScaledVector(weighted.copy(rest).applyMatrix4(transform), weight)
            }
          }
          point.applyMatrix4(o.matrixWorld)
          if (name === 'Footwear') low = Math.min(low, point.y - ORIGIN.y)
          if (name === 'Head') high = Math.max(high, point.y - ORIGIN.y)
          if (j % 31 === 0) {
            source.getVertexPosition(i, expected).applyMatrix4(source.matrixWorld)
            if (point.distanceTo(expected) > 1e-5) assert.fail('Pose mismatch on ' + name)
          }
        }
      })
      for (const name of ['Head', 'Eyes', 'Hands', 'Shirt', 'Trousers']) assert.ok(parts.has(name), name)
      assert.equal(soles, 2)
      assert.equal(contacts, 2)
      assert.ok(high > 1.45 && high < 2.1, 'head height ' + high)
      assert.ok(Math.abs(low) < 0.001, 'sole gap ' + low)
    }
    assert.ok(count >= 2)
  }
  assert.equal(seen.size, 2)
})

test('a planted scan hits once across a dropped frame, while jumping and respawning remain safe', () => {
  const actor = {
    walker: 0,
    style: 1,
    size: 0.89,
    route: itinerary(0, 0, 0.89),
    poses: soles.woman[1],
    feet: [{}, {}],
  } as WalkerShape & WalkerSample
  const steps = footfalls([actor])
  const at = (t: number, x: number, z: number, y = 0.0052) => {
    sampleWalker(actor, actor, t)
    return steps.advance(t, {x, y, z})
  }
  let mid = 0
  for (; mid < 8; mid += 0.01) {
    sampleWalker(actor, actor, mid)
    if (actor.feet[0].length > 0.09 && actor.feet[0].lift < 0.001) break
  }
  assert.ok(mid < 8)
  const {x, z} = actor.feet[0]
  assert.equal(at(mid - 0.06, x, z - 0.09), false)
  const swept = at(mid + 0.06, x, z + 0.09)
  assert.ok(swept && swept.impactTime < mid + 0.06 && swept.impactTime > mid - 0.06)
  assert.equal(swept.foot, 0)
  assert.equal(swept.lane, 0)
  assert.ok(swept.lift < 0.01)
  assert.equal(at(mid + 0.12, x, z), false)
  steps.resetContacts()
  assert.equal(at(mid - 0.06, x, z - 0.09, 0.03), false)
  assert.equal(at(mid + 0.06, x, z + 0.09, 0.03), false)
  steps.resetContacts()
  assert.equal(at(mid - 0.06, x, z - 0.09), false)
  steps.resetContacts()
  assert.equal(at(mid + 0.06, x, z + 0.09), false)
  steps.resetContacts()
  assert.ok(at(mid, x, z))
  assert.equal(at(mid + 0.01, x, z), false)
})

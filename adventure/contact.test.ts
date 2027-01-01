import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {CENTER, SCALE, createGait} from './roach-gait.ts'
import {createSpiderContact} from './contact.ts'
import {createSpider} from '../src/spider.ts'

interface Model {
  materials: Record<string, never>[]
  images?: {name?: string; mimeType?: string; bufferView: number}[]
  textures?: {source: number}[]
}

test('the shipped CK mesh keeps its six feet on the street when idle and three planted in motion', async () => {
  const bytes = await readFile(new URL('./static/street/roach.glb', import.meta.url))
  const end = 20 + bytes.readUInt32LE(12),
    doc = JSON.parse(bytes.toString('utf8', 20, end)) as Model
  doc.materials = [{}]
  delete doc.images
  delete doc.textures
  bytes.fill(32, 20, end)
  bytes.write(JSON.stringify(doc), 20)
  const {scene, animations} = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
  const root = new T.Group(),
    mesh = scene.getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh
  root.add(scene)
  scene.scale.setScalar(SCALE)
  scene.position.z = CENTER * SCALE
  const gait = createGait(scene, mesh, animations[0], 0)
  const p = new T.Vector3(),
    sample = (id: number) => mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld)
  const {skinIndex, skinWeight} = mesh.geometry.attributes
  const legs = Array.from({length: 6}, (): number[] => [])
  for (let i = 0; i < skinIndex.count; i++) {
    let top = 0
    for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, top)) top = j
    const bone = skinIndex.getComponent(i, top)
    if (bone >= 7) legs[Math.floor((bone - 7) / 4)].push(i)
  }
  const component = Array.from({length: skinIndex.count}, (_, i) => i)
  function find(i: number) {
    while (i !== component[i]) i = component[i]
    return i
  }
  const faces = mesh.geometry.index!.array
  for (let i = 0; i < faces.length; i += 3) {
    const r = find(faces[i])
    component[find(faces[i + 1])] = r
    component[find(faces[i + 2])] = r
  }
  const shell = [129, 3654, 4152].map(find)
  const surface = component.map((_, i) => i).filter(i => shell.includes(find(i)))
  let shortest = Infinity,
    longest = 0,
    maxError = 0
  for (let frame = 0; frame < 241; frame++) {
    const speed = frame === 0 ? 0 : 0.02475
    root.position.z += speed / 120
    gait.update(1 / 120, speed, 0)
    let contacts = 0
    for (const group of legs) {
      let low = Infinity
      for (const i of group) low = Math.min(low, sample(i).y)
      assert.ok(low > -0.00004, 'no knee or toe below the road')
      if (Math.abs(low) < 0.00004) {
        contacts++
        maxError = Math.max(maxError, Math.abs(low))
      }
    }
    assert.ok(contacts >= (frame === 0 ? 6 : 3), 'a full tripod touches in every pose')
    const box = new T.Box3()
    for (const i of surface) box.expandByPoint(sample(i))
    const length = box.max.z - box.min.z
    shortest = Math.min(shortest, length)
    longest = Math.max(longest, length)
  }
  assert.ok(shortest > 0.035 && longest < 0.037)
  console.log('Wing to head in mm', shortest * 1000, longest * 1000, 'ground tolerance in mm', maxError * 1000)
  gait.dispose()
})

test('spider contacts follow the posed feet, including when it waves, and fade as it jumps', () => {
  const scene = new T.Scene(),
    s = createSpider({density: 0.05}),
    shadow = createSpiderContact(scene)
  const velocity = new T.Vector3(),
    surface = (p: T.Vector3, out: T.Vector3) => out.set(p.x, 0, p.z)
  scene.add(s.root)
  s.root.position.set(0.13, 0.0052, -0.25)
  s.root.rotation.y = 1.5
  s.plant(surface)
  for (const wave of [0, 1]) {
    for (let i = 0; i < 60; i++) s.update(1 / 60, {grounded: true, velocity, wave, surface})
    shadow.update(s)
    assert.equal(shadow.mesh.count, wave ? 8 : 10)
  }
  s.root.position.y += 0.05
  s.update(1 / 60, {grounded: false, flight: 0.5, velocity, surface})
  shadow.update(s)
  assert.equal(shadow.visible, false)
  shadow.dispose()
  assert.equal(shadow.mesh.parent, null)
})

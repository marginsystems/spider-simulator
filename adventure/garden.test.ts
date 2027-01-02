import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {createGarden} from './garden.ts'
import type {Bare, Patch, Piece} from './garden.ts'

type Scan = {model: {sha256: string}}
type View = [name: string, x: number, y: number, z: number, atX: number, atY: number, atZ: number]

test('shipped garden geometry clears the path, Pip and the walker lanes', async t => {
  const fetchBlob = globalThis.fetch
  const globals = {
    self: globalThis,
    document: {baseURI: 'https://garden.invalid/'},
    createImageBitmap: async () => ({width: 1024, height: 1024, close() {}}),
    ProgressEvent: class {},
    async fetch(request: Request | string) {
      const url = new URL((request as Request).url || (request as string))
      if (url.protocol === 'blob:') return fetchBlob(request)
      assert.equal(url.hostname, 'garden.invalid')
      const asset = new URL('./static' + url.pathname, import.meta.url)
      const data = await readFile(asset)
      const scan = JSON.parse(await readFile(new URL('scan.json', asset), 'utf8')) as Scan
      assert.equal(createHash('sha256').update(data).digest('hex'), scan.model.sha256)
      return new Response(data)
    },
  }
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else delete (globalThis as Record<string, unknown>)[key]
    })
    ;(globalThis as Record<string, unknown>)[key] = value
  }
  const scene = new T.Scene(),
    garden = await createGarden(scene)
  const m = new T.Matrix4(),
    p = new T.Vector3()
  garden.updateMatrixWorld(true)
  let edge = Infinity,
    near = -Infinity,
    far = Infinity
  const totals = new Map<string, number>(),
    scans: {o: Piece | Patch; tris: number}[] = []
  garden.traverse((o: Bare | Piece | Patch) => {
    if (!o.isMesh) return
    const {attributes, index, drawRange, boundingSphere} = o.geometry
    const {start} = drawRange,
      end = Math.min(index!.count, start + drawRange.count)
    const tree = o.material.name.startsWith('tree_small_02') && Number.isFinite(drawRange.count)
    if (o.isInstancedMesh || tree) {
      assert.equal(o.material.map!.colorSpace, T.SRGBColorSpace)
      assert.ok(o.material.normalMap && o.material.roughnessMap)
      assert.ok(o.frustumCulled && o.castShadow && o.receiveShadow)
      const tris = ((end - start) / 3) * (o.isInstancedMesh ? o.count : 1)
      const name = o.material.name
      totals.set(name, (totals.get(name) || 0) + tris)
      scans.push({o, tris})
    }
    for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) {
      if (o.isInstancedMesh) o.getMatrixAt(i, m)
      else m.identity()
      m.premultiply(o.matrixWorld)
      for (let j = start; j < end; j++) {
        p.fromBufferAttribute(attributes.position, index!.getX(j))
        if (tree && !boundingSphere!.containsPoint(p)) assert.fail('Tree cell omitted a triangle corner')
        p.applyMatrix4(m)
        if (!Number.isFinite(p.lengthSq())) assert.fail('Invalid vertex in ' + o.name)
        if (p.y > 0 && p.y < 0.035 && p.z >= 0.115 && p.z <= 0.45) edge = Math.min(edge, Math.abs(p.x))
        if (p.y < 0.2 && p.z < -0.3 && o.isInstancedMesh && m.elements[12] < -0.1 && m.elements[13] > 0.06) {
          if (p.z > -2.06 || p.z < -2.32 || p.y < 0.06) assert.fail('Kerb planting out of bounds ' + p.toArray())
        } else if (p.y < 0.2 && p.z < -0.3) {
          if (p.x > 0.275) {
            if (p.z >= -1.65 || p.z <= -2.25) assert.fail('Gutter planting out of bounds ' + p.toArray())
          } else {
            near = Math.max(near, p.z)
            far = Math.min(far, p.z)
          }
        }
      }
    }
  })
  assert.ok(edge >= 0.15 && edge < 0.225)
  assert.ok(near < -1.835 && far > -2 && near > far)
  assert.equal(totals.get('tree_small_02_leaves'), 2 * 1939380)
  assert.equal(totals.get('tree_small_02_branches'), 2 * 94814)
  assert.equal(totals.get('tree_small_02_trunk'), 2 * 28293)
  assert.equal(totals.get('rock_07'), 46 * 14844)

  for (const [name, x, y, z, tx, ty, tz] of [
    ['grille', 0, 0.027, 0.68, 0, 0.027, 0.3],
    ['path', 0, 0.04, 0.3, 0, 0.005, 0.184],
    ['reflection', 0, -0.04, 0.3, 0, 0.005, 0.184],
    ['street', 0, 0.07, -0.4, 0, 0.005, -0.556],
    ['home', 0.145, 0.05, -1.72, 0.145, 0.005, -1.836],
    ['shadow', 0.38, 1.5, 1, 0, 0, 0.3],
  ] as View[]) {
    const camera =
      name === 'shadow'
        ? new T.OrthographicCamera(-0.115, 0.115, 0.115, -0.115, 0.001, 5)
        : new T.PerspectiveCamera(58, 16 / 9, 0.001, 10)
    camera.position.set(x, y, z)
    camera.lookAt(tx, ty, tz)
    camera.updateMatrixWorld()
    const frustum = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    const visible = scans.filter(({o}) => frustum.intersectsObject(o))
    const triangles = visible.reduce((n, {tris}) => n + tris, 0)
    assert.ok(triangles > 0 && triangles < 600000, name + ' must cull distant scan groups')
    if (name === 'home') {
      const entrance = visible
        .filter(({o}) => o.material.name === 'rock_07' && (o as Patch).boundingSphere!.center.x > 0.275)
        .reduce((sum, {tris}) => sum + tris, 0)
      assert.ok(entrance <= 2 * 14844 && triangles - entrance < 60000, JSON.stringify({entrance, triangles}))
    }
  }
  assert.ok(garden.getObjectByName('Two silk retreats'))
  garden.dispose()
  assert.equal(scene.children.length, 0)
  assert.equal(garden.children.length, 0)
})

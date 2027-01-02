import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshBVH} from 'three-mesh-bvh'
import type {Bare, Piece} from './garden.ts'

const REPEAT = 0.55

test('The garden path is one surface from the street to the grille, and its picture runs on', async () => {
  const file = await readFile(new URL('./static/path/route.glb', import.meta.url))
  const {scene} = await new GLTFLoader().parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    '',
  )
  scene.updateMatrixWorld(true)
  const stones: Piece[] = []
  scene.traverse((o: Bare | Piece) => {
    if (o.isMesh && o.material.name === 'wall') stones.push(o)
  })
  assert.equal(stones.length, 1)
  const path = new MeshBVH(stones[0].geometry.applyMatrix4(stones[0].matrixWorld)),
    ray = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0))
  for (const x of [-0.15, -0.07, 0.003, 0.08, 0.15]) {
    let light: T.Vector2 | undefined,
      patches = 1
    for (let i = 0; i <= 7440; i++) {
      const z = 0.119 + i * 0.00005,
        at = ` at x ${x}, z ${z.toFixed(5)}`
      ray.origin.set(x, 0.01, z)
      const hit = path.raycastFirst(ray, T.DoubleSide)
      assert.ok(hit && Math.abs(hit.point.y) < 1e-6, 'a gap' + at)
      assert.ok(hit.normal!.y > 0.999, 'a slope' + at)
      assert.ok(Math.abs(hit.uv!.x - x / REPEAT) < 1e-3 && Math.abs(hit.uv!.y - 1 - z / REPEAT) < 1e-3, 'a break' + at)
      if (light && light.distanceTo(hit.uv1!) > 0.001) patches++
      light = hit.uv1!
    }
    assert.ok(patches <= 5, `${patches} patches of light at x ${x}`)
  }
})

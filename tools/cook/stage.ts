import {readFileSync} from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js'
import type {Tool} from '../../src/cook/actor.ts'
import type {Swatter} from '../../src/swatter.ts'

export type LoadedCook = GLTF & {kept?: T.Object3D}
export interface Surface {
  raycastFirst(ray: {origin: T.Vector3Like}): T.Intersection
}

;(globalThis as {self?: typeof globalThis}).self ??= globalThis
;(globalThis as {document?: Pick<Document, 'baseURI'>}).document ??= {baseURI: 'http://x/'}
const {createSwatter} = await import('../../src/swatter.ts'),
  {createActor} = await import('../../src/cook/actor.ts')
const {heights, CELL, WIDE, DEEP} = await import('../../src/cook/table.ts')
export async function loadCook(file = 'public/data/cook/cook.glb'): Promise<LoadedCook> {
  const b = readFileSync(file)
  return new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
}
export const kitchen: Surface = {
  raycastFirst: ({origin: {x, z}}) => {
    const i = Math.round((x + 0.86) / CELL),
      j = Math.round((z + 0.48) / CELL),
      on = i >= 0 && j >= 0 && i < WIDE && j < DEEP
    return {point: new T.Vector3(x, on ? heights[j * WIDE + i] : -0.76, z)} as T.Intersection
  },
}
export const bare: Surface = {
  raycastFirst: ({origin: {x, z}}) =>
    ({
      point: new T.Vector3(x, Math.abs(x) <= 0.86 && Math.abs(z) <= 0.48 ? 0 : -0.76, z),
    }) as T.Intersection,
}
export const quiet = {lock() {}, swing() {}, hit() {}},
  still = new T.Vector3()
export function stage(
  gltf: LoadedCook,
  bvh = bare,
  random = () => 0.5,
  roll?: number,
  wrap: (tool: Swatter) => Tool = t => t,
) {
  gltf.scene.add((gltf.kept ??= gltf.scene.getObjectByName('cook')!))
  const scene = new T.Scene(),
    swatter = createSwatter(scene, bvh),
    actor = createActor(gltf, wrap(swatter), {random, roll, high: bvh === bare ? () => 0 : undefined})
  scene.add(actor.body.root)
  return {scene, swatter, actor}
}

export type Stage = ReturnType<typeof stage>
export {T}

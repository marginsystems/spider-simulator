// @ts-nocheck
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
globalThis.self ??= globalThis
globalThis.document ??= {baseURI: 'http://x/'}
const {createSwatter} = await import('../../src/swatter.ts'),
  {createActor} = await import('../../src/cook/actor.ts')
const {heights, CELL, WIDE, DEEP} = await import('../../src/cook/table.ts')
export async function loadCook(file = 'public/data/cook/cook.glb') {
  const b = readFileSync(file)
  return new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
}
export const kitchen = {
  raycastFirst: ({origin: {x, z}}) => {
    const i = Math.round((x + 0.86) / CELL),
      j = Math.round((z + 0.48) / CELL),
      on = i >= 0 && j >= 0 && i < WIDE && j < DEEP
    return {point: new T.Vector3(x, on ? heights[j * WIDE + i] : -0.76, z)}
  },
}
export const bare = {
  raycastFirst: ({origin: {x, z}}) => ({
    point: new T.Vector3(x, Math.abs(x) <= 0.86 && Math.abs(z) <= 0.48 ? 0 : -0.76, z),
  }),
}
export const quiet = {lock() {}, swing() {}, hit() {}},
  still = new T.Vector3()
export function stage(gltf, bvh = bare, random = () => 0.5, roll, wrap = t => t) {
  gltf.scene.add((gltf.kept ??= gltf.scene.getObjectByName('cook')))
  const scene = new T.Scene(),
    swatter = createSwatter(scene, bvh),
    actor = createActor(gltf, wrap(swatter), {random, roll, high: bvh === bare ? () => 0 : undefined})
  scene.add(actor.body.root)
  return {scene, swatter, actor}
}
export {T}

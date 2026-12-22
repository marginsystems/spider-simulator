import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {MeshBVH} from 'three-mesh-bvh'
import {arrives, baked, lit, setProbes} from './light.js'

const at = name => new URL(name, document.baseURI).href
async function get(name, onBytes) {
  const r = await fetch(at(name))
  if (!r.ok) throw new Error('Missing ' + name)
  const reader = r.body.getReader(), parts = []; let size = 0
  for (;;) { const {done, value} = await reader.read(); if (done) break; parts.push(value); size += value.length; onBytes(value.length) }
  const all = new Uint8Array(size); let o = 0
  for (const p of parts) { all.set(p, o); o += p.length }
  return all.buffer
}
const picture = async (buffer, type) => createImageBitmap(new Blob([buffer], {type}), {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})

export const loadLevel = async () => JSON.parse(new TextDecoder().decode(await get('data/level.json', () => {})))
// Long jobs are cut into pieces, so the spider keeps moving while they are done.
const breathe = () => new Promise(r => setTimeout(r))

// Everything the kitchen is made of. It is not in the scene yet: the caller decides when.
export async function loadWorld(level, renderer, onProgress) {
  let bytes = 0
  const tick = n => onProgress(bytes += n)
  const [glb, light, sky, probes] = await Promise.all(['data/world.glb', 'data/light.webp', 'data/sky.webp', 'data/probes.bin'].map(n => get(n, tick)))
  setProbes(probes, level.probes)

  MeshoptDecoder.useWorkers?.(2)
  const ktx = new KTX2Loader().setTranscoderPath(at('basis/')).detectSupport(renderer)
  const loader = new GLTFLoader().setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder)
  const [gltf, lightBitmap, skyBitmap] = await Promise.all([loader.parseAsync(glb, ''), picture(light, 'image/webp'), picture(sky, 'image/webp')])
  ktx.dispose()

  const atlas = new T.Texture(lightBitmap)
  Object.assign(atlas, {flipY: false, colorSpace: T.SRGBColorSpace, channel: 1, anisotropy: 4, needsUpdate: true})
  // Bitmaps cannot be flipped on upload, so the panorama is flipped by its matrix.
  const canvas = document.createElement('canvas'); canvas.width = skyBitmap.width; canvas.height = skyBitmap.height
  canvas.getContext('2d').drawImage(skyBitmap, 0, 0)
  const panorama = new T.CanvasTexture(canvas)
  Object.assign(panorama, {mapping: T.EquirectangularReflectionMapping, colorSpace: T.SRGBColorSpace})
  await breathe()

  const anis = Math.min(16, renderer.capabilities.getMaxAnisotropy()), seen = new Set(), solids = []
  const bulbs = [], settled = []
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse(o => {
    if (!o.isMesh) return
    const name = (o.name + ' ' + (o.parent?.name || ''))
    const light = /light/.test(name.split(' ').find(s => /^(light|table|prop|back|room)/.test(s)) || '')
    solids.push(o); o.castShadow = o.receiveShadow = true
    const m = o.material
    if (!seen.has(m)) {
      seen.add(m)
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) m[k].anisotropy = anis
      if (light) {
        if (m.emissiveIntensity > 1 || m.name === 'bulb') { bulbs.push(m); m.emissive.setRGB(1, .5, .17); m.emissiveIntensity = 7; m.color.setRGB(.5, .3, .12) }
        lit(m)
      } else baked(m, atlas, level.lightRange)
      if (/curtain|linen/.test(m.name)) m.side = T.DoubleSide
      arrives(m)
    }
    if (m.name === 'bulb') o.castShadow = false
  })
  // Three props were packed a little above what carries them, by this many metres. At this scale it shows.
  const HOVER = {'prop:cup': .00115, 'prop:cup.001': .00115, 'prop:carrot_cake': .00165}
  gltf.scene.traverse(o => { const gap = HOVER[o.userData.name || o.name]; if (gap) { o.position.y -= gap; settled.push(o.name) } }); gltf.scene.updateMatrixWorld(true)

  // One collision mesh for everything the spider can touch.
  let total = 0
  for (const o of solids) total += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count
  const flat = new Float32Array(total * 3), v = new T.Vector3(); let w = 0, start = performance.now()
  for (const o of solids) {
    if (performance.now() - start > 8) { await breathe(); start = performance.now() }
    const {index, attributes: {position}} = o.geometry, n = index ? index.count : position.count
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld); flat[w++] = v.x; flat[w++] = v.y; flat[w++] = v.z }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(flat, 3))
  await breathe()
  const bvh = new MeshBVH(g, {maxLeafTris: 8})
  const pictures = new Set([atlas, panorama]); for (const m of seen) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k]) pictures.add(m[k])
  return {level, bvh, settled, pictures: [...pictures], sky: panorama,
    show(scene) { scene.background = panorama; scene.userData.sky = 6 * level.skyStrength * .55; scene.backgroundIntensity = 0; scene.backgroundRotation.y = Math.PI + level.skyYaw; scene.add(gltf.scene) }, scene: gltf.scene, bulbs, anchors: level.bulbs.map(a => new T.Vector3(...a)), sunDir: new T.Vector3(...level.sun).normalize()}
}

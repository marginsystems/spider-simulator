import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {MeshBVH} from 'three-mesh-bvh'
import {get, getPieces} from './fetch.js'
import {LOOK, files} from './phone.js'
import {createSky} from './sky.js'
import {createPictures, empty, later, owner, packed, plain, split} from './pictures.js'
import {arrives, baked, lit, setProbes} from './light.js'

const at = name => new URL(name, document.baseURI).href

export const loadLevel = async () => JSON.parse(new TextDecoder().decode(await get(at('data/level.json'))))
// Long jobs are cut into pieces, so the spider keeps moving while they are done.
const breathe = () => new Promise(r => setTimeout(r))

// Everything the kitchen is made of. It is not in the scene yet: the caller decides when.
export async function loadWorld(level, renderer, onProgress, onWait) {
  let bytes = 0; const late = new Set()
  // The texture decoder is asked for now, not when it is needed. If that fails, reading the textures says so.
  const ktx = new KTX2Loader().setTranscoderPath(at('basis/')).detectSupport(renderer); ktx.init().catch(() => {})
  const load = n => (n.endsWith('.glb') ? getPieces : get)(at('data/' + n), {whole: __SIZES__[n], onBytes: b => onProgress(bytes += b), onWait: w => { late[w ? 'add' : 'delete'](n); onWait(late.size > 0) }})
  const [glb, light, sky, probes] = await Promise.all(files(LOOK).map(load)).catch(e => { ktx.dispose(); throw e })
  setProbes(probes, level.probes)

  MeshoptDecoder.useWorkers?.(2)
  const loader = new GLTFLoader().setKTX2Loader(later).setMeshoptDecoder(MeshoptDecoder)
  const [lightFile, skyFile] = [light, sky].map(b => new Blob([b], {type: 'image/webp'}))
  // From here on the browser keeps the packed pictures, not this page.
  const {rest, cuts} = split(glb), file = new Blob([glb]); empty(glb)
  const gltf = await loader.parseAsync(rest, '')

  const atlas = new T.Texture()
  Object.assign(atlas, {flipY: false, colorSpace: T.SRGBColorSpace, channel: 1, anisotropy: 4})
  const outside = createSky(renderer, skyFile)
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
  const kitchen = gltf.scene, used = new Set(), whose = owner(gltf.parser)
  for (const m of seen) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k]) used.add(m[k])
  const decode = async buffer => new Promise((done, fail) => ktx.parse(buffer, done, fail))
  const send = createPictures([plain(atlas, lightFile), ...[...used].map(t => packed(t, file.slice(...cuts[whose(t)]), decode))], t => renderer.initTexture(t))
  return {level, bvh, settled, sky: outside,
    // Sends every picture to the graphics card, the first time and after a reset. The decoder starts new workers when it is needed again.
    async send(pause, tell) {
      let over = true; try { over = await send(pause, tell) } finally { if (over) ktx.workerPool.dispose() }
      if (over) await outside.fill()
    },
    show(scene) { scene.background = outside.texture; scene.userData.sky = 6 * level.skyStrength * .55; scene.backgroundIntensity = 0; scene.backgroundRotation.y = Math.PI + level.skyYaw; scene.add(kitchen) }, scene: kitchen, bulbs, anchors: level.bulbs.map(a => new T.Vector3(...a)), sunDir: new T.Vector3(...level.sun).normalize()}
}

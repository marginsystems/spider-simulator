import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {MeshBVH} from 'three-mesh-bvh'
import {downloads, get, getPieces} from './fetch.js'
import {LOOK, PARTS, files, more} from './phone.js'
import {taller, where} from './ktx.js'
import {createSky} from './sky.js'
import {createPictures, later, owner, packed, plain} from './pictures.js'
import {arrives, baked, lit, setProbes} from './light.js'
import {REMIX} from './remix.config.js'

const at = name => new URL(name, document.baseURI).href

export const loadLevel = async () => JSON.parse(new TextDecoder().decode(await get(at('data/level.json'))))
// Long jobs are cut into pieces, so the spider keeps moving while they are done.
const breathe = () => new Promise(r => setTimeout(r))

export function createWorldDisposer({atlas, ktx, meshopt = MeshoptDecoder, getSky, getBuilt, getProbes, onCleanup} = {}) {
  let disposed = false, ktxDisposed = false
  const disposeKtx = () => { if (ktxDisposed) return; ktxDisposed = true; ktx?.dispose?.() }
  const disposeMeshopt = () => { try { meshopt?.useWorkers?.(0) } catch {} }
  function dispose() {
    if (disposed) return
    disposed = true
    onCleanup?.()
    getSky?.()?.dispose?.()
    const built = getBuilt?.()
    built?.bvh?.geometry?.dispose?.()
    if (built?.pictures) for (const tex of built.pictures.keys()) tex?.dispose?.()
    for (const tex of getProbes?.() || []) tex?.dispose?.()
    atlas?.dispose?.()
    disposeKtx()
    disposeMeshopt()
  }
  return {get disposed() { return disposed }, dispose, disposeKtx, disposeMeshopt}
}

// The kitchen comes in parts, each as a promise. `shape` is everything but the pictures, so it can be made ready while
// those are still on their way. It is not in the scene yet: the caller decides when. `looks` is the pictures and the light.
// `sky` comes by itself, a little earlier. `laid` gives the corners of what else lies in the kitchen and can be walked on.
export function loadWorld(level, renderer, onProgress, onWait, laid = null) {
  let bytes = 0, built = null, skyRef = null, dressed = null
  const late = new Set(), atlas = new T.Texture()
  Object.assign(atlas, {flipY: false, colorSpace: T.SRGBColorSpace, channel: 1, anisotropy: 4})
  // The texture decoder is asked for now, not when it is needed. If that fails, reading the textures says so.
  const ktx = new KTX2Loader().setTranscoderPath(at('basis/')).detectSupport(renderer); ktx.init().catch(() => {})
  const own = createWorldDisposer({
    atlas,
    ktx,
    getSky: () => skyRef,
    getBuilt: () => built,
    getProbes: () => dressed?.probes,
    onCleanup: () => dressed?.cleanup?.()
  })
  // Geometry and the three lighting files get the first six slots. Feed the texture
  // batches into the same queue, preserving the file order expected by dress().
  const [first, ...others] = files(LOOK), download = downloads(6)
  const load = n => (PARTS.test(n) ? getPieces : download)(at('data/' + n), {
    download,
    whole: __SIZES__[n], priority: n === first ? 'high' : 'auto',
    onBytes: b => { if (!own.disposed) onProgress(bytes += b) },
    onWait: w => { if (own.disposed) return; late[w ? 'add' : 'delete'](n); onWait(late.size > 0) }
  })
  const glb = load(first), lighting = new Map(others.filter(n => !PARTS.test(n)).map(n => [n, load(n)]))
  const rest = others.map(n => lighting.get(n) ?? load(n))
  const shape = glb.then(async file => {
    if (own.disposed) return null
    const out = await build(level, renderer, atlas, file, laid)
    built = out
    if (own.disposed) {
      out.bvh?.geometry?.dispose?.()
      for (const tex of out.pictures.keys()) tex.dispose?.()
      own.disposeMeshopt()
      return null
    }
    return {...out, dispose: own.dispose}
  })
  const sky = lighting.get('sky.webp').then(b => {
    const s = createSky(renderer, new Blob([b], {type: 'image/webp'}))
    skyRef = s
    if (own.disposed) s.dispose()
    return s
  })
  const looks = Promise.all([shape, sky, ...rest]).then(parts => {
    if (own.disposed || !parts[0]) return {sky: parts[1], async send() { return false }, async sharpen() {}, show() {}, dispose: own.dispose}
    const out = dress(level, renderer, atlas, ktx, own, ...parts)
    dressed = out
    if (own.disposed) out.cleanup()
    return out.api
  })
  looks.catch(() => own.disposeKtx())
  for (const p of [shape, sky]) p.catch(() => {})
  return {shape, sky, looks, dispose: own.dispose}
}

async function build(level, renderer, atlas, glb, laid) {
  MeshoptDecoder.useWorkers?.(2)
  const loader = new GLTFLoader().setKTX2Loader(later).setMeshoptDecoder(MeshoptDecoder), gltf = await loader.parseAsync(glb, '')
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
        if (m.emissiveIntensity > 1 || m.name === 'bulb') { bulbs.push(m); m.emissive.setRGB(...REMIX.light.bulbs); m.emissiveIntensity = 7; m.color.setRGB(.5, .3, .12) }
        lit(m, {still: true}); m.defines = {...m.defines, INDOORS: ''}
      } else baked(m, atlas, level.lightRange, true)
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
  const more = laid?.() || []; await breathe()
  const flat = new Float32Array(total * 3 + more.length), v = new T.Vector3(); let w = 0, start = performance.now()
  for (const o of solids) {
    if (performance.now() - start > 8) { await breathe(); start = performance.now() }
    const {index, attributes: {position}} = o.geometry, n = index ? index.count : position.count
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld); flat[w++] = v.x; flat[w++] = v.y; flat[w++] = v.z }
  }
  flat.set(more, w)
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(flat, 3))
  await breathe()
  const bvh = new MeshBVH(g, {maxLeafTris: 8})
  // Nothing here may hold on to `gltf`: it carries the whole file with it.
  const kitchen = gltf.scene, number = owner(gltf.parser), pictures = new Map()
  for (const m of seen) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k] && m[k] !== atlas) pictures.set(m[k], number(m[k]))
  return {level, bvh, settled, scene: kitchen, pictures, bulbs, anchors: level.bulbs.map(a => new T.Vector3(...a)), sunDir: new T.Vector3(...level.sun).normalize()}
}

function dress(level, renderer, atlas, ktx, own, {scene: kitchen, pictures}, sky, ...parts) {
  const [light, , probesData] = parts.splice(-3), lightFile = new Blob([light], {type: 'image/webp'}), probes = setProbes(probesData, level.probes)
  // What there is of each picture: the small one, and the larger sizes that have arrived since.
  const steps = [], add = file => { const blob = new Blob([file]), places = where(file); steps.push(n => blob.slice(...places[n]).arrayBuffer()); return places.map(([from, to]) => to - from) }
  parts.forEach(add); const file = n => { const have = steps.slice(); return {async arrayBuffer() { let whole = await have[0](n); for (const step of have.slice(1)) whole = taller(whole, await step(n)); return whole.buffer ?? whole } } }
  const decode = async buffer => new Promise((done, fail) => ktx.parse(buffer, done, fail))
  const list = [...pictures].map(([t, n]) => Object.assign(packed(t, file(n), decode), {number: n})), send = createPictures([plain(atlas, lightFile), ...list], t => renderer.initTexture(t))
  let shownScene = null
  // The decoder starts new workers when it is needed again.
  const all = async (...how) => {
    if (own.disposed) return false
    let over = true
    try { over = await send(...how) } finally { if (over && !own.disposed) ktx.workerPool.dispose() }
    return over && !own.disposed
  }
  function cleanup() {
    steps.length = 0
    list.length = 0
    if (shownScene && shownScene.background === sky.texture) shownScene.background = null
    shownScene = null
  }
  const api = {
    sky,
    dispose: own.dispose,
    // Sends every picture to the graphics card, the first time and after a reset.
    async send(pause, tell) { if (own.disposed) return false; if (await all(pause, tell) && !own.disposed) await sky.fill() },
    // Then the larger sizes come, while the game already runs. If they do not, it stays as it is.
    async sharpen(pause) {
      for (const f of more(LOOK)) {
        if (own.disposed) return
        const fetched = await getPieces(at('data/' + f), {whole: __SIZES__[f]})
        if (own.disposed) return
        const size = add(fetched), larger = list.filter(p => size[p.number]).sort((a, b) => size[b.number] - size[a.number])
        for (const p of larger) p.file = file(p.number)
        await all(pause, undefined, larger)
      }
    },
    show(scene) {
      if (own.disposed) return
      shownScene = scene
      scene.background = sky.texture; scene.userData.sky = 6 * level.skyStrength * .55; scene.backgroundIntensity = 0; scene.backgroundRotation.y = Math.PI + level.skyYaw; scene.add(kitchen)
    }
  }
  return {probes, cleanup, api}
}

import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {MeshBVH} from 'three-mesh-bvh'
import {downloads, get, getPieces} from './fetch.ts'
import {LOOK, PARTS, files, more} from './phone.ts'
import {taller, where} from './ktx.ts'
import {createSky} from './sky.ts'
import {createPictures, later, owner, packed, plain} from './pictures.ts'
import {arrives, baked, lit, setProbes} from './light.ts'
import {REMIX} from './remix.config.ts'
import type {BVHOptions} from 'three-mesh-bvh'
import type {GLTFParser} from 'three/addons/loaders/GLTFLoader.js'
import type {Defines, ProbeGrid, Rgb, Triple} from './light.ts'
import type {KtxFile} from './ktx.ts'
import type {GltfTextures, PackedFile, Pause, Picture, Tell} from './pictures.ts'
import type {Sky} from './sky.ts'

export interface Level {
  probes: ProbeGrid
  lightRange: number
  sun: Triple
  sunEnergy: number
  skyYaw: number
  skyStrength: number
  bulbs: Triple[]
}
type Coating = T.MeshStandardMaterial & Defines
type Solid = T.Mesh<T.BufferGeometry, Coating>
interface Built {
  level: Level
  bvh: MeshBVH
  settled: string[]
  scene: T.Group
  pictures: Map<T.CompressedTexture, number>
  bulbs: Coating[]
  anchors: T.Vector3[]
  sunDir: T.Vector3
}
export interface World extends Built {
  dispose(): void
}
export interface Looks {
  sky: Sky
  send(pause?: Pause, tell?: Tell): Promise<false | void>
  sharpen(pause?: Pause): Promise<void>
  show(scene: T.Scene): void
  dispose(): void
}
interface Dressed {
  probes: T.Data3DTexture[]
  cleanup(): void
  api: Looks
}
interface Owned {
  dispose?(): void
}
interface Belongings {
  atlas?: Owned
  ktx?: Owned
  meshopt?: {useWorkers?(count: number): void}
  getSky?: () => Owned | null
  getBuilt?: () => {bvh?: {geometry?: Owned}; pictures?: {keys(): Iterable<Owned>}} | null
  getProbes?: () => Owned[] | null | undefined
  onCleanup?: () => void
}
type Painted = Picture<T.Texture> & {file: PackedFile<ArrayBuffer>; number: number}

const at = (name: string) => new URL(name, document.baseURI).href

let meshoptUsers = 0
export async function withMeshopt<X>(
  work: () => Promise<X>,
  workers = 2,
  meshopt: {useWorkers?(count: number): void} = MeshoptDecoder,
) {
  if (meshoptUsers++ === 0) {
    try {
      meshopt.useWorkers?.(workers)
    } catch {}
  }
  try {
    return await work()
  } finally {
    if (--meshoptUsers === 0) {
      try {
        meshopt.useWorkers?.(0)
      } catch {}
    }
  }
}

export const loadLevel = async () => JSON.parse(new TextDecoder().decode(await get(at('data/level.json')))) as Level
const breathe = () => new Promise<void>(r => setTimeout(r))

export function createWorldDisposer({
  atlas,
  ktx,
  meshopt = MeshoptDecoder,
  getSky,
  getBuilt,
  getProbes,
  onCleanup,
}: Belongings = {}) {
  let disposed = false,
    ktxDisposed = false
  const disposeKtx = () => {
    if (ktxDisposed) return
    ktxDisposed = true
    ktx?.dispose?.()
  }
  const disposeMeshopt = () => {
    try {
      meshopt?.useWorkers?.(0)
    } catch {}
  }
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
  return {
    get disposed() {
      return disposed
    },
    dispose,
    disposeKtx,
    disposeMeshopt,
  }
}

export function loadWorld(
  level: Level,
  renderer: T.WebGLRenderer,
  onProgress: (bytes: number) => void,
  onWait: (waits: boolean) => void,
  laid: (() => ArrayLike<number>) | null = null,
) {
  let bytes = 0,
    built: Built | null = null,
    skyRef: Sky | null = null,
    dressed: Dressed | null = null
  const late = new Set<string>(),
    atlas = new T.Texture()
  Object.assign(atlas, {flipY: false, colorSpace: T.SRGBColorSpace, channel: 1, anisotropy: 4})
  const ktx = new KTX2Loader().setTranscoderPath(at('basis/')).detectSupport(renderer)
  ktx.init().catch(() => {})
  const own = createWorldDisposer({
    atlas,
    ktx,
    getSky: () => skyRef,
    getBuilt: () => built,
    getProbes: () => dressed?.probes,
    onCleanup: () => dressed?.cleanup?.(),
  })
  const [first, ...others] = files(LOOK),
    download = downloads(6)
  const load = (n: string) =>
    (PARTS.test(n) ? getPieces : download)(at('data/' + n), {
      download,
      whole: __SIZES__[n],
      priority: n === first ? 'high' : 'auto',
      onBytes: (b: number) => {
        if (!own.disposed) onProgress((bytes += b))
      },
      onWait: (w: boolean) => {
        if (own.disposed) return
        late[w ? 'add' : 'delete'](n)
        onWait(late.size > 0)
      },
    })
  const glb = load(first),
    lighting = new Map(others.filter(n => !PARTS.test(n)).map(n => [n, load(n)]))
  const rest = others.map(n => lighting.get(n) ?? load(n))
  const shape = glb.then(async (file): Promise<World | null> => {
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
  const sky = lighting.get('sky.webp')!.then(b => {
    const s = createSky(renderer, new Blob([b], {type: 'image/webp'}))
    skyRef = s
    if (own.disposed) s.dispose()
    return s
  })
  const looks = Promise.all([shape, sky, ...rest]).then((parts): Looks => {
    if (own.disposed || !parts[0])
      return {
        sky: parts[1],
        async send() {
          return false
        },
        async sharpen() {},
        show() {},
        dispose: own.dispose,
      }
    const out = dress(level, renderer, atlas, ktx, own, ...(parts as [World, Sky, ...ArrayBuffer[]]))
    dressed = out
    if (own.disposed) out.cleanup()
    return out.api
  })
  looks.catch(() => own.disposeKtx())
  for (const p of [shape, sky]) p.catch(() => {})
  return {shape, sky, looks, dispose: own.dispose}
}

async function build(
  level: Level,
  renderer: T.WebGLRenderer,
  atlas: T.Texture,
  glb: ArrayBuffer,
  laid: (() => ArrayLike<number>) | null,
): Promise<Built> {
  const loader = new GLTFLoader().setKTX2Loader(later as KTX2Loader).setMeshoptDecoder(MeshoptDecoder),
    gltf = await withMeshopt(() => loader.parseAsync(glb, ''))
  await breathe()

  const anis = Math.min(16, renderer.capabilities.getMaxAnisotropy()),
    seen = new Set<Coating>(),
    solids: Solid[] = []
  const bulbs: Coating[] = [],
    settled: string[] = []
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse((o: T.Object3D & {isMesh?: boolean; material?: Coating}) => {
    if (!o.isMesh) return
    const name = o.name + ' ' + (o.parent?.name || '')
    const light = /light/.test(name.split(' ').find(s => /^(light|table|prop|back|room)/.test(s)) || '')
    solids.push(o as Solid)
    o.castShadow = o.receiveShadow = true
    const m = o.material!
    if (!seen.has(m)) {
      seen.add(m)
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const)
        if (m[k]) m[k].anisotropy = anis
      if (light) {
        if (m.emissiveIntensity > 1 || m.name === 'bulb') {
          bulbs.push(m)
          m.emissive.setRGB(...(REMIX.light.bulbs as Rgb))
          m.emissiveIntensity = 7
          m.color.setRGB(0.5, 0.3, 0.12)
        }
        lit(m, {still: true})
        m.defines = {...m.defines, INDOORS: ''}
      } else baked(m, atlas, level.lightRange, true)
      if (/curtain|linen/.test(m.name)) m.side = T.DoubleSide
      arrives(m)
    }
    if (m.name === 'bulb') o.castShadow = false
  })
  const HOVER = {'prop:cup': 0.00115, 'prop:cup.001': 0.00115, 'prop:carrot_cake': 0.00165}
  gltf.scene.traverse(o => {
    const gap = HOVER[(o.userData.name || o.name) as keyof typeof HOVER]
    if (gap) {
      o.position.y -= gap
      settled.push(o.name)
    }
  })
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse(o => {
    if (o !== gltf.scene) {
      o.matrixAutoUpdate = false
      o.matrixWorldAutoUpdate = false
    }
  })

  let total = 0
  for (const o of solids) total += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count
  const more = laid?.() || []
  await breathe()
  const flat = new Float32Array(total * 3 + more.length),
    v = new T.Vector3()
  let w = 0,
    start = performance.now()
  for (const o of solids) {
    if (performance.now() - start > 8) {
      await breathe()
      start = performance.now()
    }
    const {
        index,
        attributes: {position},
      } = o.geometry,
      n = index ? index.count : position.count
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld)
      flat[w++] = v.x
      flat[w++] = v.y
      flat[w++] = v.z
    }
  }
  flat.set(more, w)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(flat, 3))
  await breathe()
  const bvh = new MeshBVH(g, {maxLeafTris: 8} as BVHOptions)
  const kitchen = gltf.scene,
    number = owner(gltf.parser as GLTFParser & {json: GltfTextures}),
    pictures = new Map<T.CompressedTexture, number>()
  for (const m of seen)
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'] as const)
      if (m[k] && m[k] !== atlas) pictures.set(m[k] as T.CompressedTexture, number(m[k])!)
  return {
    level,
    bvh,
    settled,
    scene: kitchen,
    pictures,
    bulbs,
    anchors: level.bulbs.map(a => new T.Vector3(...a)),
    sunDir: new T.Vector3(...level.sun).normalize(),
  }
}

function dress(
  level: Level,
  renderer: T.WebGLRenderer,
  atlas: T.Texture,
  ktx: KTX2Loader,
  own: WorldDisposer,
  {scene: kitchen, pictures}: World,
  sky: Sky,
  ...parts: ArrayBuffer[]
): Dressed {
  const [light, , probesData] = parts.splice(-3),
    lightFile = new Blob([light], {type: 'image/webp'}),
    probes = setProbes(probesData, level.probes)
  const steps: ((n: number) => Promise<ArrayBuffer>)[] = [],
    add = (file: ArrayBuffer) => {
      const blob = new Blob([file]),
        places = where(file)
      steps.push(n => blob.slice(...places[n]).arrayBuffer())
      return places.map(([from, to]) => to - from)
    }
  parts.forEach(add)
  const file = (n: number): PackedFile<ArrayBuffer> => {
    const have = steps.slice()
    return {
      async arrayBuffer() {
        let whole: KtxFile = await have[0](n)
        for (const step of have.slice(1)) whole = taller(whole, await step(n))
        return (whole as Uint8Array<ArrayBuffer>).buffer ?? whole
      },
    }
  }
  const decode = async (buffer: ArrayBuffer) =>
    new Promise<T.CompressedTexture>((done, fail) => ktx.parse(buffer, done, fail))
  const list = [...pictures].map(([t, n]): Painted => Object.assign(packed(t, file(n), decode), {number: n})),
    send = createPictures<T.Texture>([plain(atlas, lightFile), ...list], t => renderer.initTexture(t))
  let shownScene: T.Scene | null = null
  const all = async (...how: Parameters<typeof send>) => {
    if (own.disposed) return false
    let over = true
    try {
      over = await send(...how)
    } finally {
      if (over && !own.disposed) ktx.workerPool.dispose()
    }
    return over && !own.disposed
  }
  function cleanup() {
    steps.length = 0
    list.length = 0
    if (shownScene && shownScene.background === sky.texture) shownScene.background = null
    shownScene = null
  }
  const api: Looks = {
    sky,
    dispose: own.dispose,
    async send(pause, tell) {
      if (own.disposed) return false
      if ((await all(pause, tell)) && !own.disposed) await sky.fill()
    },
    async sharpen(pause) {
      for (const f of more(LOOK)) {
        if (own.disposed) return
        const fetched = await getPieces(at('data/' + f), {whole: __SIZES__[f]})
        if (own.disposed) return
        const size = add(fetched),
          larger = list.filter(p => size[p.number]).sort((a, b) => size[b.number] - size[a.number])
        for (const p of larger) p.file = file(p.number)
        await all(pause, undefined, larger)
      }
    },
    show(scene) {
      if (own.disposed) return
      shownScene = scene
      scene.background = sky.texture
      scene.userData.sky = 6 * level.skyStrength * 0.55
      scene.backgroundIntensity = 0
      scene.backgroundRotation.y = Math.PI + level.skyYaw
      scene.add(kitchen)
    },
  }
  return {probes, cleanup, api}
}

export type WorldDisposer = ReturnType<typeof createWorldDisposer>

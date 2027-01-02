import * as T from 'three'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {get} from '../fetch.ts'
import {field, lit} from '../light.ts'
import {fourBones} from './bones.ts'
import type {Emptiable} from '../fetch.ts'
import type {Rgb} from '../light.ts'
import type {Probes} from './probes.ts'
import type {ToolMaterial} from './prop.ts'
import type {Shade} from './shade.ts'

export type Garment =
  'shirt' | 'tee' | 'trousers' | 'arms' | 'head' | 'hair' | 'felt' | 'cuff' | 'sock' | 'sole' | 'mug' | 'coffee'
interface Look {
  sun?: number
  folds?: number
  cloth?: boolean
  color?: Rgb
  pictures?: string
  map?: string
  weave?: string
  tile?: [across: number, down: number]
  depth?: number
  rub?: number
  rough?: number
  fuzz?: [strength: number, falloff: number]
  skin?: number
  cut?: number
}
type Pictures = Record<string, T.Texture>
type Blank = Record<'white' | 'flat' | 'full', T.Texture>
type Shader = T.WebGLProgramParametersWithUniforms
type Shared = {shown: T.IUniform<number>; toSun: T.IUniform<T.Vector3>} & Lighting['self'] & Lighting['probes']
interface Loading {
  renderer: T.WebGLRenderer
  from: string
  alive: () => boolean
  breathe: () => Promise<void>
}
interface Restoring extends Loading {
  pictures: Record<string, T.CompressedTexture>
  goesOn?: () => void
}
interface Lighting {
  toSun: T.Vector3
  self: Partial<Shade['uniforms']>
  probes: Partial<Probes['uniforms']>
}

const u = <V>(value: V) => ({value})
const LINEN = 0.2707,
  DENIM = 0.2702,
  PORES = 0.024
export const LOOKS: Record<Garment, Look> = {
  shirt: {
    sun: 0.08,
    folds: 1.5,
    cloth: true,
    pictures: 'body',
    weave: 'rough_linen_weave',
    tile: [2.276 / LINEN, 2.39 / LINEN],
    depth: 0.8,
    rub: 0.3,
    fuzz: [0.1, 3],
  },
  tee: {cloth: true, pictures: 'body', weave: 'rough_linen_weave', tile: [5, 5], depth: 0.4, rub: 0.2, fuzz: [0.08, 3]},
  trousers: {
    sun: 0.16,
    folds: 1.5,
    cloth: true,
    color: [1.7, 1.7, 1.75],
    pictures: 'body',
    weave: 'denim_fabric_05_weave',
    tile: [2.036 / DENIM, 2.787 / DENIM],
    depth: 0.9,
    rub: 0.3,
    fuzz: [0.06, 3],
  },
  arms: {pictures: 'arms', weave: 'skin_weave', tile: [0.805 / PORES, 0.442 / PORES], depth: 0.42, rub: 0.34, skin: 1},
  head: {pictures: 'head', weave: 'skin_weave', tile: [0.64 / PORES, 0.628 / PORES], depth: 0.3, rub: 0.25, skin: 1},
  hair: {map: 'hair_color', rough: 0.62, cut: 0.3, fuzz: [0.05, 4]},
  felt: {
    map: 'wool_boucle_color',
    weave: 'wool_boucle_weave',
    tile: [1, 1],
    depth: 1,
    rub: 0.3,
    rough: 0.86,
    fuzz: [0.22, 2.4],
  },
  cuff: {
    color: [0.62, 0.55, 0.44],
    weave: 'polar_fleece_weave',
    tile: [0.83, 1],
    depth: 1.3,
    rub: 0.3,
    rough: 0.95,
    fuzz: [0.4, 2],
  },
  sock: {
    color: [0.055, 0.06, 0.075],
    weave: 'rough_linen_weave',
    tile: [1.2, 1.1],
    depth: 0.9,
    rub: 0.2,
    rough: 0.92,
    fuzz: [0.25, 2.4],
  },
  sole: {color: [0.028, 0.026, 0.025], weave: 'skin_weave', tile: [4.4, 60], depth: 0.25, rub: 0.2, rough: 0.78},
  mug: {color: [0.6, 0.55, 0.46], rough: 0.17},
  coffee: {color: [0.022, 0.009, 0.004], rough: 0.07},
}
const names = [
  ...new Set(
    Object.values(LOOKS).flatMap(
      l =>
        [...(l.pictures ? ['color', 'normal', 'rough'].map(k => l.pictures + '_' + k) : []), l.map, l.weave].filter(
          Boolean,
        ) as string[],
    ),
  ),
]

function one(r: number, g: number, b: number, space?: T.ColorSpace) {
  const t = new T.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1)
  if (space) t.colorSpace = space
  t.needsUpdate = true
  return t
}

const SUN = `
uniform float shown; uniform highp sampler2DShadow selfMap; uniform mat4 selfMatrix; uniform float selfOn; uniform vec3 toSun;
float bar(float d, float w, float soft) { return smoothstep(w - soft, w + soft, abs(d)); }
float window(vec3 p) {
  float t = (-1.05 - p.z) / toSun.z; if (t <= 0.) return 1.; vec2 q = p.xy + toSun.xy * t; float s = .004 + t * .0050, c = p.x + toSun.x * (-.925 - p.z) / toSun.z;
  return smoothstep(-.85 - s, -.85 + s, c) * smoothstep(.75 + s, .75 - s, c) * smoothstep(-.02 - s, -.02 + s, q.y) * smoothstep(1.2 + s, 1.2 - s, q.y) * bar(q.x + .38, .02, s) * bar(q.x - .28, .02, s) * bar(q.y - .66, .02, s);
}
float itself(vec3 p, vec3 n) {
  if (selfOn < .5) return 1.;
  vec3 c = (selfMatrix * vec4(p + n * .006, 1.)).xyz; if (any(lessThan(c, vec3(.004))) || any(greaterThan(c, vec3(.996)))) return 1.;
  float a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), sum = 0.; vec2 texel = 1. / vec2(textureSize(selfMap, 0));
  for (int i = 0; i < 6; i++) { float k = float(i) * 2.399963 + a; sum += texture(selfMap, vec3(c.xy + vec2(cos(k), sin(k)) * sqrt((float(i) + .5) / 6.) * 2.2 * texel, c.z - .0012)); }
  return sum / 6.;
}`,
  CLOTH =
    'uniform sampler2D weave; uniform vec2 weaveTile; uniform float weaveDepth, weaveRub, skin, sunny, inner; uniform vec2 fuzz; varying float open;'
const FADE = `#include <clipping_planes_fragment>
      if (shown < 1. && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) >= shown) discard;`
const swapper = (shader: Shader) => (a: string, b: string) => {
  if (!shader.fragmentShader.includes(a)) throw new Error('Three.js changed: ' + a)
  shader.fragmentShader = shader.fragmentShader.replace(a, b)
}
function shaded(like: ToolMaterial, shared: Shared) {
  const {color, roughness, metalness, clearcoat, clearcoatRoughness} = like,
    m = lit(
      like.isMeshPhysicalMaterial
        ? new T.MeshPhysicalMaterial({color, roughness, metalness, clearcoat, clearcoatRoughness})
        : new T.MeshStandardMaterial({color, roughness, metalness}),
    ),
    before = m.onBeforeCompile,
    key = m.customProgramCacheKey?.() ?? ''
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    Object.assign(shader.uniforms, shared)
    const swap = swapper(shader)
    swap('void main() {', SUN + '\nvoid main() {')
    swap('#include <clipping_planes_fragment>', FADE)
    swap(
      '#include <lights_fragment_begin>',
      `#include <lights_fragment_begin>
      { vec3 spot = cameraPosition - vViewPosition * mat3(viewMatrix); float clear = window(spot); if (clear > 0.) clear *= itself(spot, geometryNormal * mat3(viewMatrix)); reflectedLight.directDiffuse *= clear; reflectedLight.directSpecular *= clear;
        #ifdef USE_CLEARCOAT
        clearcoatSpecularDirect *= clear;
        #endif
      }`,
    )
  }
  m.customProgramCacheKey = () => 'cook tool' + key
  return m
}
function dress(name: string, look: Look, pictures: Pictures, blank: Blank, shared: Shared) {
  const map = pictures[look.pictures ? look.pictures + '_color' : look.map!] ?? blank.white,
    m = lit(
      new T.MeshStandardMaterial({
        map,
        normalMap: pictures[look.pictures + '_normal'] ?? blank.flat,
        roughnessMap: pictures[look.pictures + '_rough'] ?? blank.full,
        roughness: look.rough ?? 1,
        metalness: 0,
        normalScale: new T.Vector2(look.folds ?? 1, look.folds ?? 1),
        color: new T.Color(...(look.color ?? [1, 1, 1])),
        side: T.DoubleSide,
        shadowSide: T.DoubleSide,
        ...(look.cut && {alphaTest: look.cut}),
      }),
    ),
    before = m.onBeforeCompile,
    own = {
      weave: u(pictures[look.weave!] ?? blank.flat),
      weaveTile: u(new T.Vector2(...(look.tile ?? [1, 1]))),
      weaveDepth: u(look.weave ? look.depth : 0),
      weaveRub: u(look.weave ? look.rub : 0),
      skin: u(look.skin ?? 0),
      sunny: u(look.sun ?? 1),
      inner: u(look.cloth ? 0.12 : 1),
      fuzz: u(new T.Vector2(...(look.fuzz ?? [0, 3]))),
    }
  m.name = 'cook ' + name
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    Object.assign(shader.uniforms, own, shared)
    const swap = swapper(shader)
    swap('void main() {', SUN + CLOTH + '\nvoid main() {')
    shader.vertexShader = shader.vertexShader.replace(
      'void main() {',
      'attribute float _shade; varying float open;\nvoid main() { open = _shade;',
    )
    swap('#include <clipping_planes_fragment>', FADE)
    swap(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      vec3 threads = texture2D(weave, vMapUv * weaveTile).xyz; roughnessFactor = clamp(roughnessFactor + (threads.z - .7) * weaveRub * step(.0001, weaveDepth), .05, 1.);`,
    )
    swap(
      '#include <normal_fragment_maps>',
      T.ShaderChunk.normal_fragment_maps.replace(
        'mapN.xy *= normalScale;',
        'mapN.xy = mapN.xy * normalScale + (threads.xy * 2. - 1.) * weaveDepth;',
      ),
    )
    swap(
      '#include <lights_fragment_begin>',
      `#include <lights_fragment_begin>
      vec3 spot = cameraPosition - vViewPosition * mat3(viewMatrix), wn = geometryNormal * mat3(viewMatrix), seen = normalize(cameraPosition - spot);
      { float lit = window(spot) * mix(1., sunny, smoothstep(-.71, -.62, spot.y)), clear = lit > 0. ? lit * itself(spot, normalize(nonPerturbedNormal * mat3(viewMatrix)) * (dot(nonPerturbedNormal * mat3(viewMatrix), toSun) < 0. ? 0. : 1.)) : 0.;
        reflectedLight.directDiffuse *= clear; reflectedLight.directSpecular *= clear;
        // Light goes a few millimetres round the edge in flesh, and comes out red.
        #if NUM_DIR_LIGHTS > 0
        float facing = dot(wn, toSun); reflectedLight.directDiffuse += skin * lit * mix(.25, 1., clear) * RECIPROCAL_PI * directionalLights[0].color * material.diffuseColor * vec3(.42, .10, .045) * max(0., (facing + .38) / 1.38 - max(facing, 0.)) * smoothstep(-.38, -.05, facing);
        #endif
      }`,
    )
    swap(
      '#include <aomap_fragment>',
      `{ // Nothing under a table mirrors the window. And the loose hairs of cloth catch the light along the edge.
        vec3 to = reflect(-seen, wn); reflectedLight.indirectSpecular *= clamp(dot(bounce(spot, to), vec3(.2126, .7152, .0722)) * 1.5, .03, 1.);
        reflectedLight.indirectDiffuse += fuzz.x * pow(1. - clamp(dot(wn, seen), 0., 1.), fuzz.y) * mix(material.diffuseColor, vec3(.5), .25) * bounce(spot, normalize(wn - seen * .6));
        // How closed in this point is, from build.py. A bright surface lights its own corners a little (Jimenez 2016), and inside a shirt it is dark.
        float air = open * (gl_FrontFacing ? 1. : inner); vec3 c = material.diffuseColor;
        reflectedLight.indirectDiffuse *= max(vec3(air), ((air * (2.0404 * c - .3324) - 4.7951 * c + .6417) * air + 2.7552 * c + .6903) * air); reflectedLight.indirectSpecular *= air * air; }
      #include <aomap_fragment>`,
    )
  }
  return fourBones(m, 'cook' + (look.cut ? 'cut' : ''))
}

export function dropMipmaps(texture: Pick<T.CompressedTexture, 'mipmaps'>) {
  for (const m of texture.mipmaps as {data: {buffer?: Emptiable} | null}[]) {
    if (m.data?.buffer?.byteLength) m.data.buffer.transfer?.(0)
    m.data = null
  }
}

export async function loadLooks({renderer, from, alive, breathe}: Loading) {
  const at = (p: string) => new URL(p, document.baseURI).href,
    ktx = new KTX2Loader().setTranscoderPath(at('basis/')).detectSupport(renderer),
    pictures: Record<string, T.CompressedTexture> = {},
    anis = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  let failed = false,
    line = Promise.resolve()
  const on = () => alive() && !failed
  try {
    const queue = names.slice()
    await Promise.all(
      [0, 1, 2].map(async () => {
        while (queue.length && on()) {
          const n = queue.shift()!,
            file = await get(at(from + n + '.ktx2'), {priority: 'low'})
          if (!on()) return
          const t = await new Promise<T.CompressedTexture>((ok, no) => ktx.parse(file, ok, no))
          if (!on()) {
            dropMipmaps(t)
            t.dispose()
            return
          }
          t.name = n
          t.colorSpace = /_color$/.test(n) ? T.SRGBColorSpace : T.NoColorSpace
          t.anisotropy = anis
          t.wrapS = t.wrapT = T.RepeatWrapping
          t.needsUpdate = true
          pictures[n] = t
          await (line = line.then(async () => {
            if (!on()) return
            renderer.initTexture(t)
            dropMipmaps(t)
            await breathe()
          }))
        }
      }),
    )
    await line
    return pictures
  } catch (e) {
    failed = true
    for (const t of Object.values(pictures)) {
      dropMipmaps(t)
      t.dispose()
    }
    throw e
  } finally {
    ktx.dispose()
  }
}

export async function restoreLooks({renderer, from, pictures, alive, breathe, goesOn}: Restoring) {
  const at = (p: string) => new URL(p, document.baseURI).href,
    ktx = new KTX2Loader().setTranscoderPath(at('basis/')).detectSupport(renderer),
    queue = Object.entries(pictures)
  let line = Promise.resolve()
  try {
    await Promise.all(
      [0, 1, 2].map(async () => {
        while (queue.length && alive()) {
          const [n, target] = queue.shift()!,
            file = await get(at(from + n + '.ktx2'), {priority: 'auto'})
          if (!alive()) return
          const fresh = await new Promise<T.CompressedTexture>((ok, no) => ktx.parse(file, ok, no))
          if (!alive()) {
            dropMipmaps(fresh)
            fresh.dispose()
            return
          }
          await (line = line.then(async () => {
            if (!alive()) {
              dropMipmaps(fresh)
              fresh.dispose()
              return
            }
            Object.assign(target, {
              image: fresh.image,
              mipmaps: fresh.mipmaps,
              format: fresh.format,
              type: fresh.type,
              needsUpdate: true,
            })
            renderer.initTexture(target)
            dropMipmaps(target)
            goesOn?.()
            await breathe()
          }))
        }
      }),
    )
    await line
  } finally {
    ktx.dispose()
  }
}
export function createLooks(pictures: Pictures, {toSun, self, probes}: Lighting) {
  const blank: Blank = {
      white: one(255, 255, 255, T.SRGBColorSpace),
      flat: one(128, 128, 255),
      full: one(255, 255, 255),
    },
    shared: Shared = {shown: u(0), toSun: u(toSun), ...self, ...probes},
    materials = {} as Record<Garment, T.MeshStandardMaterial>
  for (const [n, l] of Object.entries(LOOKS)) materials[n as Garment] = dress(n, l, pictures, blank, shared)
  const tools: ToolMaterial[] = []
  return {
    materials,
    shown: shared.shown,
    tool(like: ToolMaterial) {
      const m = shaded(like, shared)
      tools.push(m)
      return m
    },
    dispose() {
      for (const m of [...Object.values(materials), ...tools]) m.dispose()
      for (const t of [...Object.values(blank), ...Object.values(pictures)]) t.dispose()
    },
  }
}
export {field}

export type Looks = ReturnType<typeof createLooks>

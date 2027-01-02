import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshBVH} from 'three-mesh-bvh'
import {baked, field, cutaway, passageOpening} from '../src/light.ts'
import {ORIGIN} from './world.ts'
import {crossThread} from './sling.ts'
import {aside} from './aside.ts'
import {jobs} from './heavy.ts'
import {picture} from './picture.ts'
import {dressPassage, wetEdge, waterSurfaces} from './details.ts'
import type {SerializedBVH} from 'three-mesh-bvh'
import type {ProbeGrid} from '../src/light.ts'
import type {Maps, Scan, Scans} from './details.ts'
import type {Bare, Patch, Piece} from './garden.ts'
import type {Floor, Part, Terrain} from './heavy.ts'
import type {Rest, Tally} from './picture.ts'

type Stuff = 'floor' | 'leg' | 'beam' | 'sill' | 'copper' | 'band' | 'steel' | 'brass' | 'wall' | 'soil' | 'sage'
type Paint = [tint: number, roughness: number, strength: number, metalness?: number]
type Grids = [a: T.Data3DTexture, b: T.Data3DTexture]
export type Level = {grid: ProbeGrid; span: number; samples: number}
type Attribute = T.BufferAttribute | T.InterleavedBufferAttribute
const V = T.Vector3
const floorMaps: Record<Stuff, Scan> = {
  floor: 'oak_wood_planks',
  leg: 'oak_wood_planks',
  beam: 'rough_wood',
  sill: 'wood_peeling_paint_weathered',
  copper: 'rusty_metal_02',
  band: 'rusty_metal_02',
  steel: 'rusty_metal_02',
  brass: 'rusty_metal_02',
  wall: 'rustic_stone_wall',
  soil: 'forest_floor',
  sage: 'wood_peeling_paint_weathered',
}
const paint: Record<Stuff, Paint> = {
  floor: [0xa89686, 0.74, 0.72],
  leg: [0x966a49, 0.54, 0.76],
  beam: [0xb6977f, 0.94, 1.42],
  sill: [0xffedcf, 0.84, 1.2],
  copper: [0xc38261, 0.76, 0.85, 0.7],
  band: [0xa2a393, 0.57, 0.63, 0.68],
  brass: [0xdca458, 0.42, 0.31, 0.79],
  steel: [0xe5e6ef, 0.29, 0.06, 0.91],
  wall: [0xb1a597, 0.91, 1.2],
  soil: [0xb5a77f, 0.92, 1],
  sage: [0x8ba087, 0.62, 0.16],
}
function corners(attr: Attribute): Part[0] {
  if (!(attr as T.InterleavedBufferAttribute).isInterleavedBufferAttribute && !attr.normalized && attr.itemSize === 3)
    return attr.array
  const out = new Float32Array(attr.count * 3),
    v = new V()
  for (let i = 0; i < attr.count; i++) v.fromBufferAttribute(attr, i).toArray(out, i * 3)
  return out
}
function underfoot(
  spoon: T.Mesh,
  offset: T.Vector3 | null = null,
  garden: T.Object3D | null = null,
  crumbs: T.Mesh | null = null,
): Terrain {
  const stones: Part[] = [],
    matrix = new T.Matrix4(),
    flat = new Map<Attribute, Part[0]>()
  garden?.traverse((o: Bare | Piece | Patch) => {
    if (o.isInstancedMesh && /rock/i.test(o.name + ' ' + o.material.name)) {
      const at = o.geometry.attributes.position
      if (!flat.has(at)) flat.set(at, corners(at))
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, matrix)
        stones.push([flat.get(at)!, matrix.toArray()])
      }
    }
  })
  return {
    stones,
    offset: offset?.toArray(),
    spoon: [corners(spoon.geometry.attributes.position), spoon.matrixWorld.toArray()],
    crumbs: crumbs && [corners(crumbs.geometry.attributes.position), new T.Matrix4().toArray()],
  }
}
function walkable({corners, index, roots}: Floor) {
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.BufferAttribute(corners, 3))
  return MeshBVH.deserialize({version: 1, roots, index, indirectBuffer: null} as SerializedBVH, geom)
}
export const walkway = (...parts: Parameters<typeof underfoot>) => walkable(jobs.ground(underfoot(...parts))[0])
const walkwayAside = async (...parts: Parameters<typeof underfoot>) =>
  walkable(await aside('ground', underfoot(...parts)))
function gridTextures(data: ArrayBuffer, {counts: [x, y, z]}: ProbeGrid) {
  const n = x * y * z * 4
  if (data.byteLength !== n * 2) throw Error('Unexpected crawlspace light probe count')
  return [0, n].map(start => {
    const tex = new T.Data3DTexture(new Uint8Array(data, start, n), x, y, z)
    tex.minFilter = tex.magFilter = T.LinearFilter
    tex.needsUpdate = true
    return tex
  }) as Grids
}
export function illuminate(
  a: T.Data3DTexture,
  b: T.Data3DTexture,
  origin: number[],
  spacing: number[],
  counts: number[],
  range: number,
) {
  field.probeA.value = a
  field.probeB.value = b
  field.probeOrigin.value.fromArray(origin)
  field.probeStep.value.fromArray(spacing)
  field.probeCount.value.fromArray(counts)
  field.probeRange.value = range
}

function silk(scene: T.Object3D, points: T.Vector3Tuple[], radius = 0.00014, color = 0xffe8c4) {
  const strand = new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new V(...p))), 96, radius, 8),
    new T.MeshStandardMaterial({color, emissive: color, emissiveIntensity: 0.19, roughness: 0.41}),
  )
  strand.matrixAutoUpdate = false
  scene.add(strand)
  return strand
}
export async function createPassage(
  scene: T.Object3D,
  renderer: Pick<T.WebGLRenderer, 'capabilities'>,
  reflection: {texture: T.Texture},
  {rest = () => {}, tally}: {rest?: Rest; tally?: Tally} = {},
) {
  const asset = (n: string) => new URL('path/' + n, document.baseURI).href
  const get = async (n: string) => {
    const r = await fetch(asset(n))
    if (!r.ok) throw Error('Missing ' + n)
    return r
  }
  const load = (n: string, most?: number) => picture(asset(n), {most, tally})
  const textures = {} as Scans
  const [model, atlas, probes, level] = await Promise.all([
    new GLTFLoader().loadAsync(asset('route.glb'), tally?.('route.glb')),
    load('light.webp'),
    get('probes.bin').then(r => r.arrayBuffer()),
    get('route.json').then(r => r.json() as Promise<Level>),
    ...Array.from(new Set(Object.values(floorMaps)), async name => {
      const maps = (textures[name] = (await Promise.all(
        ['Diffuse', 'nor_gl', 'arm'].map(k => load(name + '/' + k + '.avif', k === 'Diffuse' ? 2048 : 1024)),
      )) as Maps)
      maps[0].colorSpace = T.SRGBColorSpace
      for (const t of maps) {
        t.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy())
        t.wrapS = t.wrapT = T.RepeatWrapping
        t.flipY = false
      }
    }),
  ])
  await rest()
  const grids = gridTextures(probes, level.grid)
  Object.assign(atlas, {flipY: false, colorSpace: T.SRGBColorSpace, channel: 1, anisotropy: 8})
  const structure = model.scene,
    hidden: T.Object3D[] = []
  structure.updateMatrixWorld(true)
  let spoon: Piece | undefined
  structure.traverse((o: Bare | Piece) => {
    o.matrixAutoUpdate = false
    if (!o.isMesh) return
    const m = o.material,
      id = m.name as Stuff
    if (id === 'steel') spoon = o
    if (['floor', 'beam', 'soil'].includes(id)) hidden.push(o)
    const [albedo, normal, arm] = textures[floorMaps[id]]
    const [tint, roughness, strength, metalness = 0] = paint[id]
    m.color.setHex(tint)
    if (metalness > 0.5) m.color.multiplyScalar(1.78)
    if (id === 'copper' || id === 'steel' || id === 'brass') {
      m.map = albedo
      m.userData.patina = id
    } else m.map = albedo
    Object.assign(m, {
      normalMap: normal,
      normalScale: new T.Vector2(strength, strength),
      roughnessMap: arm,
      roughness,
      metalness,
    })
    o.castShadow = o.receiveShadow = true
    baked(m, atlas, level.span)
    const compile = m.onBeforeCompile,
      program = m.customProgramCacheKey()
    const blocks = ['sill', 'sage', 'leg', 'band', 'copper'].includes(id)
    m.onBeforeCompile = (shader, r) => {
      compile.call(m, shader, r)
      shader.uniforms.routeOrigin = {value: ORIGIN}
      shader.fragmentShader =
        'uniform vec3 routeOrigin;\n' +
        shader.fragmentShader.replace(
          'if (cutaway.w > 0.)',
          blocks
            ? 'if (cutaway.w > 0. && cameraPosition.y > routeOrigin.y && vViewPosition.z < .78 * -cutaway.z)'
            : 'if (false)',
        )
      if (id === 'beam' || id === 'floor' || id === 'wall') wetEdge(shader, id)
      if (id === 'sill' || id === 'sage') {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
          vec3 raw=texture2D(map,vMapUv).rgb;
          float worn=smoothstep(.045,.165,raw.r-raw.b*.83);
          vec3 pigment=diffuseColor.rgb * (.67+.51*sqrt(raw.g));
          diffuseColor.rgb=mix(pigment,raw*1.39,worn);
        `,
        )
      }
    }
    m.customProgramCacheKey = () => program + '-passage-' + id
    if (m.userData.patina) {
      const before = m.onBeforeCompile,
        key = m.customProgramCacheKey()
      m.onBeforeCompile = (s, r) => {
        before.call(m, s, r)
        s.fragmentShader = s.fragmentShader.replace(
          '#include <map_fragment>',
          `
          vec3 stain=texture2D(map,vMapUv).rgb;
          diffuseColor.rgb*=.33+1.02*sqrt(stain.r);
          ${id === 'copper' ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.17,.117),.78*(1.-smoothstep(.045,.19,stain.r)));' : ''}
        `,
        )
      }
      m.customProgramCacheKey = () => key + id
    }
  })
  let ground!: MeshBVH
  await rest()
  scene.add(structure)
  const water = waterSurfaces(scene, reflection, textures)
  for (const surface of water.surfaces) surface.matrixAutoUpdate = false
  hidden.push(...water.surfaces)
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 16, 12),
    new T.MeshPhysicalMaterial({
      color: 0xb9d6e4,
      ior: 1.333,
      roughness: 0.07,
      clearcoat: 1,
      opacity: 0.62,
      transparent: true,
      depthWrite: false,
    }),
    75,
  )
  const group = new T.Object3D()
  for (let i = 0; i < 75; i++) {
    const r = 0.0008 + 0.0021 * (((i * 37) % 73) / 73)
    const x = 0.217 * Math.sin(2.399963 * i),
      z = 0.081 * Math.cos(47.565 * i) - 0.023 * Math.sin(x * 28)
    group.position.set(x, 0, 1.965 + z)
    group.scale.set(r, r * 0.42, r)
    group.updateMatrix()
    drops.setMatrixAt(i, group.matrix)
  }
  drops.matrixAutoUpdate = false
  scene.add(drops)

  for (let i = 0; i < 6; i++) silk(scene, crossThread(i), 0.000105)

  const beam = new T.Points(
    new T.BufferGeometry().setAttribute(
      'position',
      new T.Float32BufferAttribute(
        Array.from({length: 2100}, (_, i) =>
          i % 3 === 0
            ? 0.22 * Math.sin(i * 79)
            : i % 3 === 1
              ? 0.091 * (1 + Math.cos(i * 3))
              : 0.52 + 1.8 * ((i % 211) / 211),
        ),
        3,
      ),
    ),
    new T.PointsMaterial({color: 0xffdea0, size: 0.0007, opacity: 0.52, transparent: true, depthWrite: false}),
  )
  beam.material.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `diffuseColor.a*=1.-smoothstep(.18,.5,length(gl_PointCoord-.5));\n#include <opaque_fragment>`,
    )
  }
  scene.add(beam)
  const {origin, spacing, counts, range} = level.grid
  const probeOrigin = new V().fromArray(origin).add(ORIGIN).toArray(),
    viewPoint = new V()
  return {
    get ground() {
      return ground
    },
    hidden,
    surfaces: water.surfaces,
    structure,
    grids,
    async decorate(kitchen: T.Object3D, garden: T.Object3D) {
      const shadows = await dressPassage(scene, kitchen, garden, textures, rest)
      hidden.push(shadows)
      await rest()
      ground = await walkwayAside(
        spoon!,
        ORIGIN,
        garden,
        scene.getObjectByName('Torn croissant crumbs') as T.Mesh | undefined,
      )
    },
    installed(visible: boolean) {
      passageOpening.value.set(ORIGIN.x, ORIGIN.y, ORIGIN.z, visible ? 1 : 0)
    },
    activate() {
      illuminate(...grids, probeOrigin, spacing, counts, range)
    },
    update(t: number, p: T.Vector3Like, camera: T.Camera) {
      beam.position.y = 0.006 * Math.sin(t * 0.47)
      water.update(t, p)
      const {x, y, z} = viewPoint.copy(p).add(ORIGIN).applyMatrix4(camera.matrixWorldInverse)
      cutaway.value.set(x, y, z, 0.029)
    },
  }
}

export type Passage = Awaited<ReturnType<typeof createPassage>>

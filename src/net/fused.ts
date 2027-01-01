import * as T from 'three'
import {fusedLook, fusedCast, plainLook, shaded} from '../hair.ts'
import type {FurGeometry} from '../hair.ts'
import type {Spider} from '../spider.ts'

export const LAYER = 4

type HairField = 'root' | 'normalDir' | 'lean' | 'under' | 'shape'
type HairMesh = T.Mesh<FurGeometry, T.ShaderMaterial>
type FusedHair = T.SkinnedMesh<T.InstancedBufferGeometry, T.ShaderMaterial>

interface Lined extends T.BufferGeometry {
  attributes: Record<string, T.BufferAttribute>
  index: T.BufferAttribute
  userData: {line: number}
}
export interface Netted extends T.BufferGeometry {
  attributes: Record<string, T.BufferAttribute>
  index: T.BufferAttribute
  userData: {all: number; few: number}
}
interface Found {
  mesh: T.Mesh
  n: number
  at: T.Matrix4
}
interface FoundShape extends Found {
  mesh: T.Mesh<Lined, T.Material>
}
interface FoundHair extends Found {
  mesh: HairMesh
}
interface Combed {
  hairs: Record<HairField, T.InstancedBufferAttribute>
  strand: FurGeometry
  from: Uint8Array
  i: Uint32Array
  at: Float64Array
}
type Melted = ReturnType<typeof melt>

export interface Mould {
  fused?: Melted
}
export interface Detail {
  share: number
  thick: number
  simple: boolean
}
export interface Fused {
  group: T.Group
  squash(on: boolean): void
  pose(): void
  dye(): void
  show(how: Detail, close: boolean): number
}
export interface Double {
  group: T.Group
  own(now: boolean, coat?: number): void
}

Object.assign(T.ShaderChunk, {
  skinbase_vertex: '#ifdef USE_SKINNING\n  mat4 bone = getBoneMatrix( skinIndex.x );\n#endif',
  skinnormal_vertex:
    '#ifdef USE_SKINNING\n  mat3 way = mat3( bone );\n  objectNormal = way * ( objectNormal / max( vec3( dot( way[ 0 ], way[ 0 ] ), dot( way[ 1 ], way[ 1 ] ), dot( way[ 2 ], way[ 2 ] ) ), 1e-20 ) );\n#endif',
  skinning_vertex: '#ifdef USE_SKINNING\n  transformed = ( bone * vec4( transformed, 1. ) ).xyz;\n#endif',
})

const deep = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking})
const M4 = T.Matrix4,
  V = T.Vector3,
  BODY = 26
const COLOURS = 32,
  wears = (s: Pick<Spider, 'hide' | 'pale' | 'jaw'>) => [s.hide, s.pale, s.jaw]
function dressed(from: T.MeshStandardMaterial, n: number) {
  const m = new (from.constructor as new () => T.MeshStandardMaterial)().copy(from),
    before = from.onBeforeCompile,
    more = '\nflat varying vec4 vWorn; flat varying float vMetal;\n'
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r)
    s.vertexShader = s.vertexShader
      .replace('#include <skinning_pars_vertex>', '#include <skinning_pars_vertex>' + more)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n  mat4 worn = getBoneMatrix( ${COLOURS}. ); vWorn = worn[ ${n} ]; vMetal = worn[ 3 ][ ${n} ];`,
      )
    s.fragmentShader =
      more +
      s.fragmentShader
        .replace('vec4( diffuse, opacity )', 'vec4( vWorn.rgb, opacity )')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vWorn.a;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMetal;')
  }
  m.customProgramCacheKey = () => 'worn' + n + from.customProgramCacheKey()
  return m
}
const half = (n: number) => {
  const list: number[] = []
  for (let i = 0; i < n - 1; i += 2) list.push(i)
  return [...list, n - 1]
}
function sparse({index, attributes: {position, normal}, userData: {line}}: Lined) {
  const out: number[] = [],
    down = half(position.count / line),
    along = half(line),
    [a, b, c, n] = [new V(), new V(), new V(), new V()]
  const put = (...three: [a: number, b: number, c: number]) => {
    ;[a, b, c].forEach((v, i) => v.fromBufferAttribute(position, three[i]))
    if (b.sub(a).cross(c.sub(a)).lengthSq() < 1e-14) return
    n.set(0, 0, 0)
    for (const i of three) n.add(c.fromBufferAttribute(normal, i))
    out.push(...(b.dot(n) < 0 ? three.reverse() : three))
  }
  for (let j = 1; j < down.length; j++)
    for (let i = 1; i < along.length; i++) {
      const p = down[j - 1] * line,
        q = down[j] * line,
        l = along[i - 1],
        r = along[i]
      put(p + l, p + r, q + l)
      put(q + l, p + r, q + r)
    }
  return out
}
const both = (g: T.BufferGeometry, few: number[]) => {
  const all = [...g.index!.array]
  g.setIndex([...all, ...few])
  g.userData = {all: all.length, few: few.length}
  return g as Netted
}
const choose = ({geometry: g}: {geometry: Netted}, few: boolean) =>
  few ? g.setDrawRange(g.userData.all, g.userData.few) : g.setDrawRange(0, g.userData.all)
const numbered = (s: Spider): T.Object3D[] => [
  s.head,
  s.tail,
  ...s.legs.flatMap(l => l.bones),
  ...s.palps.flatMap(p => p.bones),
  ...s.jaws,
]

function weld(list: FoundShape[], more: string[] = []) {
  const shapes = list.map(({mesh, at}) => new T.BufferGeometry().copy(mesh.geometry).applyMatrix4(at) as Lined),
    out = new T.BufferGeometry(),
    index: number[] = [],
    few: number[] = [],
    count = (g: Lined) => g.attributes.position.count
  let from = 0
  for (const g of shapes) {
    for (const i of g.index.array) index.push(i + from)
    for (const i of sparse(g)) few.push(i + from)
    from += count(g)
  }
  const gather = <A extends Float32Array | Uint8Array>(
    size: number,
    Kind: new (length: number) => A,
    fill: (all: A, i: number, g: Lined, k: number) => void,
  ) => {
    const all = new Kind(from * size)
    let i = 0
    shapes.forEach((g, k) => {
      fill(all, i, g, k)
      i += count(g) * size
    })
    return new T.BufferAttribute(all, size)
  }
  for (const k of ['position', 'normal', ...more])
    out.setAttribute(
      k,
      gather(shapes[0].attributes[k].itemSize, Float32Array, (all, i, g) => all.set(g.attributes[k].array, i)),
    )
  if (list[0].n >= 0)
    out.setAttribute(
      'skinIndex',
      gather(4, Uint8Array, (all, i, g, k) => all.fill(list[k].n, i, i + count(g) * 4)),
    )
  return both(out.setIndex(index), few)
}
function comb(list: FoundHair[], coats: FurGeometry[]): Combed {
  const M = 2 ** 20,
    pieces = list.map(({mesh: {geometry: g, position}, n}) => ({
      g,
      n,
      by: position,
      m: g.userData.lots.length,
      from: coats.indexOf(g),
    })),
    most = pieces.reduce((n, p) => n + p.m, 0)
  const order = new Float64Array(most),
    whose = new Uint8Array(most),
    place = new Uint32Array(most)
  let next = 0
  pieces.forEach(({m}, l) => {
    for (let i = 0; i < m; i++) {
      order[next] = Math.floor((i / m) * 2 ** 26) * M + next
      whose[next] = l
      place[next++] = i
    }
  })
  order.sort()
  const own: Record<HairField, number> = {root: 3, normalDir: 3, lean: 3, under: 3, shape: 4},
    all = Object.fromEntries(Object.entries(own).map(([k, size]) => [k, new Float32Array(most * size)])) as Record<
      HairField,
      Float32Array
    >,
    from = new Uint8Array(most),
    nth = new Uint32Array(most),
    at = new Float64Array(most)
  for (let to = 0; to < most; to++) {
    const k = order[to] % M,
      p = pieces[whose[k]]
    nth[to] = place[k]
    from[to] = p.from
    at[to] = nth[to] / p.m
    order[to] = whose[k]
  }
  for (const k in own) {
    const size = own[k as HairField],
      out = all[k as HairField],
      arrays = pieces.map(p => p.g.attributes[k].array)
    for (let to = 0; to < most; to++) {
      const a = arrays[order[to]],
        i = nth[to] * 3,
        o = to * size
      out[o] = a[i]
      out[o + 1] = a[i + 1]
      out[o + 2] = a[i + 2]
    }
  }
  for (let to = 0; to < most; to++) {
    const {n, by} = pieces[order[to]],
      o = to * 3
    all.root[o] += by.x
    all.root[o + 1] += by.y
    all.root[o + 2] += by.z
    all.shape[to * 4 + 3] = n
  }
  return {
    hairs: Object.fromEntries(
      Object.entries(own).map(([k, size]) => [k, new T.InstancedBufferAttribute(all[k as HairField], size)]),
    ) as Record<HairField, T.InstancedBufferAttribute>,
    strand: list[0].mesh.geometry,
    from,
    i: nth,
    at,
  }
}
function melt(spider: Spider, parts: T.Object3D[], coats: FurGeometry[]) {
  const found: {
      skin: FoundShape[]
      pale: FoundShape[]
      body: FoundHair[]
      fine: FoundHair[]
      rims: FoundShape[]
      jaws: FoundShape[]
      fangs: FoundShape[]
      lenses: FoundShape[]
    } = {skin: [], pale: [], body: [], fine: [], rims: [], jaws: [], fangs: [], lenses: []},
    {head} = spider
  const add = (to: keyof typeof found, mesh: T.Mesh, n: number, on?: T.Object3D) => {
      mesh.updateMatrix()
      ;(found[to] as Found[]).push({mesh, n, at: on ? new M4().multiplyMatrices(on.matrix, mesh.matrix) : mesh.matrix})
    },
    hairy = (o: T.Object3D): o is HairMesh => !!(o as Partial<HairMesh>).geometry?.isInstancedBufferGeometry
  parts.forEach((part, n) => {
    for (const o of part.children)
      if (hairy(o)) add(n < BODY ? 'body' : 'fine', o, n)
      else if ((o as T.Mesh).material === spider.hide) add('skin', o as T.Mesh, n)
      else if ((o as T.Mesh).material === spider.pale) add('pale', o as T.Mesh, n)
  })
  for (const jaw of spider.jaws) {
    add('jaws', jaw, 0)
    for (const o of jaw.children) if (!hairy(o)) add('fangs', o as T.Mesh, -1, jaw)
  }
  for (const eye of head.children)
    if (eye.children.some(o => (o as T.Mesh).material === spider.eyes)) {
      eye.updateMatrix()
      for (const o of eye.children)
        add((o as T.Mesh).material === spider.eyes ? 'lenses' : 'rims', o as T.Mesh, -1, eye)
    }
  const ball: T.BufferGeometry = new T.SphereGeometry(1, 40, 28)
  ball.userData.line = 41
  both(ball, sparse(ball as Lined))
  const places = new Float32Array(found.lenses.length * 16),
    size = ({mesh}: Found) => mesh.geometry.attributes.position.getY(0)
  found.lenses
    .sort((a, b) => size(b) - size(a))
    .forEach((lens, i) =>
      new M4()
        .copy(lens.at)
        .scale(new V().setScalar(size(lens)))
        .toArray(places, i * 16),
    )
  return {
    skin: weld(found.skin),
    pale: weld(found.pale),
    jaws: weld(found.jaws, ['uv', 'color']),
    rims: weld(found.rims),
    fangs: weld(found.fangs),
    ball: ball as Netted,
    places: new T.InstancedBufferAttribute(places, 16),
    body: comb(found.body, coats),
    fine: comb(found.fine, coats),
    rim: found.rims[0].mesh.material,
    fang: found.fangs[0].mesh.material,
    eyes: spider.eyes,
    worn: wears(spider).map(dressed),
  }
}

export function stand(spider: Spider) {
  const coats = new Set<FurGeometry>()
  spider.root.traverse(o => {
    if ((o as Partial<HairMesh>).geometry?.isInstancedBufferGeometry) coats.add((o as HairMesh).geometry)
  })
  const drawn = fuse(spider, {}, [...coats], 0.03, true)
  drawn.group.traverse(o => {
    o.layers.set(LAYER)
  })
  return drawn
}
export function fuse(spider: Spider, mould: Mould, coats: FurGeometry[], reach: number, own: true): Double
export function fuse(spider: Spider, mould: Mould, coats: FurGeometry[], reach?: number, own?: false): Fused
export function fuse(spider: Spider, mould: Mould, coats: FurGeometry[], reach = 0.03, own = false): Fused | Double {
  const {head, tail} = spider,
    parts = numbered(spider),
    all = (mould.fused ??= melt(spider, parts, coats)),
    group = new T.Group(),
    near: T.Mesh[] = [],
    around = new T.Sphere(new V(), reach)
  if (parts.length !== COLOURS) throw new Error('A spider has ' + parts.length + ' parts')
  const bones = [...parts, new T.Object3D(), new T.Object3D()],
    skeleton = new T.Skeleton(
      bones as T.Bone[],
      bones.map(() => new M4()),
    ).computeBoneTexture(),
    {boneMatrices: places, boneTexture: picture} = skeleton,
    none = () => {}
  skeleton.update = none
  group.updateMatrixWorld = none
  const add = <O extends T.Object3D>(o: O, shadow = true) => {
    o.receiveShadow = shadow
    group.add(o)
    return o
  }
  const net = <O extends T.Mesh<Netted>>(o: O) => {
    o.onBeforeRender = () => choose(o, rough)
    o.onBeforeShadow = () => choose(o, !own)
    return o
  }
  let rough = false
  const limp = <G extends T.BufferGeometry, M extends T.Material>(g: G, material: M) => {
      const o = add(new T.SkinnedMesh(g, material))
      o.bind(skeleton, new M4())
      o.boundingSphere = around
      return o
    },
    solid = (g: Netted, material: T.Material) => net(limp(g, material)),
    [hide, pale, jaw] = all.worn
  const fixed = <O extends T.Object3D>(o: O) => {
    o.matrixWorld = head.matrixWorld
    return o
  }
  const strands = ({hairs, strand, i}: Combed) => {
    const g = new T.InstancedBufferGeometry()
    g.setIndex(strand.index)
    g.setAttribute('position', strand.attributes.position)
    for (const k in hairs) g.setAttribute(k, hairs[k as HairField])
    g.setAttribute('tint', new T.InstancedBufferAttribute(new Float32Array(i.length * 3), 3))
    return limp(g, fusedLook(COLOURS))
  }
  const skin = solid(all.skin, hide),
    coat = strands(all.body),
    lenses = net(add(fixed(new T.InstancedMesh(all.ball, all.eyes, 0)), false)),
    fuzz = strands(all.fine),
    furs: [mesh: FusedHair, coat: Combed][] = [
      [coat, all.body],
      [fuzz, all.fine],
    ]
  const THICK = COLOURS * 16 + 15,
    GEAR = COLOURS * 16 + 16
  places[THICK] = 1
  skin.castShadow = true
  skin.customDepthMaterial = deep
  lenses.instanceMatrix = all.places
  lenses.count = all.places.count
  lenses.computeBoundingSphere()
  near.push(
    fuzz,
    solid(all.pale, pale),
    solid(all.jaws, jaw),
    ...(
      [
        [all.rims, all.rim],
        [all.fangs, all.fang],
      ] as [shape: Netted, material: T.Material][]
    ).map(([g, m]) => net(add(fixed(new T.Mesh(g, m))))),
  )
  const pose = () => {
    parts.forEach((p, i) => p.matrixWorld.toArray(places, i * 16))
    spider.gear.toArray(places, GEAR)
    picture!.needsUpdate = true
    around.center.setFromMatrixPosition(spider.root.matrixWorld)
  }
  const dye = () => {
    wears(spider).forEach((m, n) => {
      const at = COLOURS * 16
      m.color.toArray(places, at + n * 4)
      places[at + n * 4 + 3] = m.roughness
      places[at + 12 + n] = m.metalness
    })
    picture!.needsUpdate = true
    const tints = coats.map(g => g.attributes.tint.array)
    for (const [{geometry}, {from, i}] of furs) {
      const {tint} = geometry.attributes,
        to = tint.array
      for (let k = 0; k < i.length; k++) {
        const own = tints[from[k]],
          a = i[k] * 3,
          b = k * 3
        to[b] = own[a]
        to[b + 1] = own[a + 1]
        to[b + 2] = own[a + 2]
      }
      tint.needsUpdate = true
    }
  }
  if (own) {
    for (const o of near)
      if ((o as Partial<T.SkinnedMesh>).isSkinnedMesh && o !== fuzz) {
        o.castShadow = true
        o.customDepthMaterial = deep
      }
    for (const [mesh, {at}] of furs) {
      const g = mesh.geometry
      mesh.castShadow = true
      mesh.customDepthMaterial = fusedCast(COLOURS)
      g.instanceCount = at.length
      mesh.onBeforeShadow = (renderer, object, camera, sun) => {
        const share = coats.reduce(
          (most, c) => Math.max(most, shaded(c, head.matrixWorld, sun) / c.userData.lots.length),
          0,
        )
        let a = 0,
          b = at.length
        while (a < b) {
          const m = (a + b) >> 1
          if (at[m] < share) a = m + 1
          else b = m
        }
        g.instanceCount = a
      }
      mesh.onAfterShadow = () => {
        g.instanceCount = at.length
      }
    }
    const made = [...parts.flatMap(p => p.children.filter(o => !parts.includes(o))), ...spider.jaws]
    let on: boolean | null = null,
      worn: number | null = null
    group.visible = false
    return {
      group,
      own(now: boolean, coat = 0) {
        if (now && worn !== coat) {
          worn = coat
          dye()
        }
        if (now !== on) {
          on = now
          group.visible = now
          for (const o of made) o.visible = !now
        }
        if (now) pose()
      },
    }
  }
  const bag = [...tail.children] as [skin: T.Mesh, hair: HairMesh]
  bag[1].castShadow = false
  bag[1].material = plainLook()
  for (const part of parts)
    if (part !== tail) for (const o of [...part.children]) if (!parts.includes(o)) part.remove(o)
  group.children.push(...bag)
  let flat = false
  function squash(on: boolean) {
    flat = on
    for (const o of bag) o.visible = on
  }
  squash(false)
  return {
    group,
    squash,
    pose() {
      pose()
      if (flat) places.fill(0, 16, 32)
    },
    dye,
    show({share, thick, simple}: Detail, close: boolean) {
      rough = simple
      places[THICK] = thick
      for (const [{geometry}, {at}] of furs) {
        let a = 0,
          b = at.length
        while (a < b) {
          const m = (a + b) >> 1
          if (at[m] < share) a = m + 1
          else b = m
        }
        geometry.instanceCount = a
      }
      for (const o of near) o.visible = close
      lenses.count = close ? all.places.count : 2
      const g = bag[1].geometry
      g.instanceCount = Math.ceil(g.userData.lots.length * Math.min(1, share * thick))
      return coat.geometry.instanceCount + (close ? fuzz.geometry.instanceCount : 0) + (flat ? g.instanceCount : 0)
    },
  }
}

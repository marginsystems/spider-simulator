import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lit} from './light.ts'
import {REMIX} from './remix.config.ts'
import type {Rgb, Triple} from './light.ts'

export type Paint = T.Color | {(place: T.Vector3, normal: T.Vector3, colour: T.Color): void; isColor?: undefined}
type Bulge = (way: T.Vector3) => number
type Hull = (way: T.Vector3, out: T.Vector3) => T.Vector3
type Ring = [z: number, radius: number]
type Curve = Parameters<CanvasPath['bezierCurveTo']>
type Chunk = 'skinbase_vertex' | 'skinnormal_vertex' | 'skinning_vertex'
type Chunks = Record<Chunk, string>
type Indexed = T.BufferGeometry & {index: T.BufferAttribute}
export interface JointedPrey {
  body: T.BufferGeometry
  solid: number
  jointed: true
  wings: boolean
}
export interface SimplePrey {
  body: T.BufferGeometry
  fronts?: T.BufferGeometry[]
  hips?: T.Vector3[]
  wings?: boolean
  jointed?: undefined
}
export interface RigidPrey {
  body: T.BufferGeometry
  hips: T.Vector3[]
  wings: boolean
  solid?: undefined
  jointed?: undefined
}
export type Prey = JointedPrey | SimplePrey
export type PreyShape = JointedPrey | RigidPrey

const V = T.Vector3,
  {smoothstep, lerp} = T.MathUtils
export const UNIT = 0.00185 * REMIX.flies.size,
  FLOOR = -2
const follow = (g: T.BufferGeometry, part: number, b = 0, c = 0) => {
  const {count} = g.attributes.position,
    own = new Uint8Array(count * 4)
  for (let i = 0; i < count; i++) own.set([part, b, c], i * 4)
  return g.setAttribute('skinIndex', new T.BufferAttribute(own, 4))
}
const seeded = (seed: number) => () => (
  (seed = Math.imul(seed ^ (seed >>> 15), 1 | seed)),
  (seed ^= seed + Math.imul(seed ^ (seed >>> 7), 61 | seed)),
  ((seed ^ (seed >>> 14)) >>> 0) / 4294967296
)

const GREEN = new T.Color(...(REMIX.flies.body as Rgb)),
  COPPER = new T.Color(...(REMIX.flies.shine as Rgb)),
  BLUE = new T.Color(...(REMIX.flies.belly as Rgb)),
  BLACK = new T.Color(0.012, 0.011, 0.012)
const SILVER = new T.Color(0.2, 0.2, 0.185),
  EYE = new T.Color(...(REMIX.flies.eyes as Rgb)),
  PALE = new T.Color(0.2, 0.165, 0.105),
  BROWN = new T.Color(0.05, 0.026, 0.013),
  SOOT = new T.Color(0.03, 0.029, 0.03)

export const BODY = 0,
  HEAD = 1,
  ROSTRUM = 2,
  HAUSTELLUM = 3,
  ABDOMEN = 4,
  LEGS = 5,
  WINGS = 29,
  BEAT = 31,
  PARTS = 32
export const JOINTS = {
  neck: new V(0, 0.06, 1.1),
  mouth: new V(0, -0.5, 0.44),
  snout: 0.5,
  waist: new V(0, -0.02, -0.98),
  wing: new V(0.7, 0.44, -0.38),
  legs: [
    {hip: new V(0.42, -0.98, 0.9), bone: [1.25, 1.12, 0.58, 0.62]},
    {hip: new V(0.6, -0.96, 0.04), bone: [1.42, 1.32, 0.68, 0.7]},
    {hip: new V(0.52, -0.96, -0.62), bone: [1.58, 1.52, 0.74, 0.74]},
  ],
}

export function finish(g: T.BufferGeometry, paint: Paint, metal: number, rough: number, facet = 0) {
  g = g.index ? g : mergeVerticesSafe(g)
  g.deleteAttribute('uv')
  const p = g.attributes.position,
    n = g.attributes.normal,
    colour = new Float32Array(p.count * 3),
    surf = new Float32Array(p.count * 3),
    c = new T.Color(),
    a = new V(),
    b = new V()
  for (let i = 0; i < p.count; i++) {
    if (paint.isColor) c.copy(paint)
    else paint(a.fromBufferAttribute(p, i), b.fromBufferAttribute(n, i), c)
    colour.set([c.r, c.g, c.b], i * 3)
    surf.set([metal, rough, facet], i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(colour, 3))
  g.setAttribute('surf', new T.BufferAttribute(surf, 3))
  return g
}
const mergeVerticesSafe = (g: T.BufferGeometry) => {
  g.setIndex([...Array(g.attributes.position.count).keys()])
  return g
}
export function blob([x, y, z]: Triple, [rx, ry, rz]: Triple, shape?: Bulge | null, w = 28, h = 20) {
  const g = new T.SphereGeometry(1, w, h),
    p = g.attributes.position,
    d = new V()
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i)
    const k = shape ? shape(d) : 1
    p.setXYZ(i, x + d.x * rx * k, y + d.y * ry * k, z + d.z * rz)
  }
  g.computeVertexNormals()
  return g
}
const up = new V(0, 1, 0),
  turn = new T.Quaternion(),
  way = new V()
export function rod(from: T.Vector3, to: T.Vector3, r0: number, r1: number, sides = 7) {
  way.subVectors(to, from)
  const length = way.length(),
    g = new T.CylinderGeometry(r1, r0, length, sides, 1)
  g.applyQuaternion(turn.setFromUnitVectors(up, way.normalize()))
  g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
  return g
}
function hair(
  list: T.BufferGeometry[],
  at: T.Vector3,
  dir: T.Vector3,
  length: number,
  width = 0.02,
  bend = 0.25,
  paint = BLACK,
) {
  const side = new V(dir.y, dir.z, -dir.x).cross(dir).normalize(),
    over = new V().crossVectors(dir, side),
    p: number[] = [],
    mid = at.clone().addScaledVector(dir, length * 0.5),
    tip = at.clone().addScaledVector(dir, length)
  tip.z -= bend * length
  tip.y -= bend * length * 0.3
  for (const [c, w] of [
    [at, width],
    [mid, width * 0.62],
  ] as const)
    for (let i = 0; i < 3; i++) {
      const a = i * 2.0944
      p.push(
        c.x + (side.x * Math.cos(a) + over.x * Math.sin(a)) * w,
        c.y + (side.y * Math.cos(a) + over.y * Math.sin(a)) * w,
        c.z + (side.z * Math.cos(a) + over.z * Math.sin(a)) * w,
      )
    }
  p.push(tip.x, tip.y, tip.z)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(14), 2))
  g.setIndex([0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 2, 0, 3, 2, 3, 5, 3, 4, 6, 4, 5, 6, 5, 3, 6])
  g.computeVertexNormals()
  list.push(finish(g, paint, 1, 0.75, 0.25))
}
function hull(at: Hull, w: number, h: number) {
  const g = new T.SphereGeometry(1, w, h).rotateX(Math.PI / 2),
    p = g.attributes.position,
    d = new V(),
    o = new V()
  for (let i = 0; i < p.count; i++) {
    at(d.fromBufferAttribute(p, i).normalize(), o)
    p.setXYZ(i, o.x, o.y, o.z)
  }
  g.computeVertexNormals()
  const n = g.attributes.normal
  for (let y = 0; y <= h; y++) {
    const i = y * (w + 1),
      j = i + w
    d.fromBufferAttribute(n, i).add(o.fromBufferAttribute(n, j)).normalize()
    n.setXYZ(i, d.x, d.y, d.z)
    n.setXYZ(j, d.x, d.y, d.z)
  }
  return g
}
const steep = (at: Hull, d: T.Vector3, out: T.Vector3) => {
  const a = at(d, new V()),
    u = new V(d.y, d.z, -d.x).cross(d).normalize(),
    w = new V().crossVectors(d, u),
    b = at(u.multiplyScalar(0.02).add(d).normalize(), new V()).sub(a),
    c = at(w.multiplyScalar(0.02).add(d).normalize(), new V()).sub(a)
  out.crossVectors(b, c).normalize()
  return out.dot(d) < 0 ? out.negate() : out
}
function tube(rings: Ring[], sides: number, flat = 1) {
  const p: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    n = rings.length
  rings.forEach(([z, r]) => {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2
      p.push(Math.cos(a) * r * flat, Math.sin(a) * r, z)
      uv.push(0, 0)
    }
  })
  for (let k = 0; k < n - 1; k++)
    for (let i = 0; i < sides; i++) {
      const a = k * sides + i,
        b = k * sides + ((i + 1) % sides)
      index.push(a, b, a + sides, b, b + sides, a + sides)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const box = (x: number, y: number, p: number) => {
    const r = Math.hypot(x, y) || 1
    return ((Math.abs(x) / r) ** p + (Math.abs(y) / r) ** p) ** (-1 / p)
  },
  bump = (v: number, at: number, wide: number) => Math.exp(-(((v - at) / wide) ** 2))
function thorax(d: T.Vector3, o: T.Vector3) {
  const blunt = Math.min(1.5, (1 - Math.abs(d.z) ** 3) ** 0.42 / Math.max(0.05, Math.sqrt(1 - d.z * d.z))),
    k = lerp(1, box(d.x, d.y, 2.7), 0.75) * blunt,
    z = d.z * 1.2,
    top = smoothstep(d.y, 0.05, 0.5),
    side = smoothstep(Math.abs(d.x), 0.12, 0.4)
  const seam =
      0.085 * bump(z, 0.1, 0.06) * top * (0.25 + 0.75 * side) +
      0.035 * bump(z, -0.82, 0.05) * top +
      0.035 * bump(z, 0.3, 0.05) * (1 - top) +
      0.035 * bump(z, -0.35, 0.05) * (1 - top),
    knob = 0.07 * bump(z, 0.8, 0.2) * bump(Math.abs(d.x), 0.68, 0.2) * bump(d.y, 0.5, 0.25)
  const s = k * (1 - seam + knob)
  return o.set(d.x * 0.93 * s, d.y * (d.y > 0 ? 0.9 : 0.84) * s, z)
}
const EDGES = [0, 0.3, 0.54, 0.77, 1.01],
  plate = (s: number): [index: number, part: number] => {
    let i = 0
    while (s > EDGES[i + 1]) i++
    return [i, (s - EDGES[i]) / (EDGES[i + 1] - EDGES[i])]
  }
function abdomen(d: T.Vector3, o: T.Vector3) {
  const s = (1 - d.z) / 2,
    [, t] = plate(s),
    k =
      (0.945 + 0.055 * smoothstep(t, 0, 0.75)) *
      lerp(1, box(d.x, d.y, 2.3), 0.5) *
      (1 + 0.06 * Math.sin(s * 3.1) - 0.13 * s * s * s)
  return o.set(d.x * 0.98 * k, d.y * 0.84 * k - 0.06 - 0.2 * s * s, -1.08 + d.z * 1.2)
}
const metal = (p: T.Vector3, n: T.Vector3, c: T.Color) => {
  c.copy(GREEN)
    .lerp(BLUE, 0.85 * smoothstep(-n.y, -0.35, 0.7))
    .lerp(
      COPPER,
      0.7 * smoothstep(n.y, 0.5, 0.95) * (0.55 + 0.45 * Math.sin(p.z * 4.2 + 1.2)) + 0.1 * Math.sin(p.x * 3 + p.z * 2),
    )
    .multiplyScalar(1 - 0.75 * smoothstep(-n.y, 0.55, 0.95))
}
const back = (p: T.Vector3, n: T.Vector3, c: T.Color) => {
  metal(p, n, c)
  const z = p.z,
    top = smoothstep(n.y, 0.1, 0.6)
  c.multiplyScalar(
    1 -
      0.6 * bump(z, 0.1, 0.05) * top * smoothstep(Math.abs(p.x), 0.1, 0.35) -
      0.5 * bump(z, -0.82, 0.05) * top -
      0.45 * (bump(z, 0.3, 0.05) + bump(z, -0.35, 0.05)) * (1 - top),
  )
}
const banded = (p: T.Vector3, n: T.Vector3, c: T.Color) => {
  const [i, t] = plate((1 - (p.z + 1.08) / 1.2) / 2)
  metal(p, n, c)
  if (!i) c.lerp(BLACK, 0.55)
  c.lerp(COPPER, 0.4 * smoothstep(n.y, 0.2, 0.8) * bump(t, 0.45, 0.3))
  c.multiplyScalar(1 - 0.7 * smoothstep(t, 0.87, 0.96) * (i < 3 ? 1 : 0.4))
}

export function bottleFly(): JointedPrey {
  const random = seeded(11),
    all: T.BufferGeometry[] = [],
    d = new V(),
    n = new V(),
    at = new V()
  const on = (bone: number, parts: T.BufferGeometry[]) => {
    all.push(follow(mergeGeometries(parts), bone))
  }
  const bristle = (
    list: T.BufferGeometry[],
    on: Hull,
    dir: T.Vector3,
    length: number,
    width: number,
    lean = -0.85,
    lift = 0.12,
  ) => {
    d.copy(dir).normalize()
    on(d, at)
    steep(on, d, n)
      .add(new V(0, lift, lean))
      .normalize()
    hair(list, at.clone(), n.clone(), length, width)
  }

  const body = [
      finish(hull(thorax, 40, 34), back, 1, 0.25),
      finish(blob([0, 0.47, -1.04], [0.6, 0.27, 0.42], null, 18, 12), metal, 1, 0.27),
    ],
    up = (x: number, z: number) =>
      new V(x / 0.93, Math.sqrt(Math.max(0.02, 1 - (x / 0.93) ** 2 - (z / 1.2) ** 2)), z / 1.2)
  for (const s of [-1, 1]) {
    for (const [x, ...row] of [
      [0.12, 0.72, 0.4, -0.12, -0.42, -0.7],
      [0.36, 0.66, 0.36, -0.1, -0.4, -0.68],
      [0.64, 0.62, 0.28, -0.2, -0.55],
      [0.8, 0.5, 0.05, -0.35],
    ])
      for (const z of row)
        bristle(body, thorax, up(x * s, z), 0.3 + 0.22 * smoothstep(-z, -0.6, 0.7) + random() * 0.06, 0.017)
    for (const [x, z, long] of [
      [0.18, -1.42, 0.62],
      [0.36, -1.3, 0.56],
      [0.46, -1.12, 0.42],
    ])
      hair(body, new V(x * s, 0.56, z), new V(0.25 * s, 0.42, -1).normalize(), long, 0.018)
    ;[
      [0.3, -0.5, 0.7, 0.2],
      [0.36, -0.62, 0.02, 0.22],
      [0.32, -0.6, -0.52, 0.21],
    ].forEach(([x, y, z, r], i) => {
      const {hip} = JOINTS.legs[i],
        end = new V(hip.x * s, hip.y, hip.z)
      body.push(
        finish(rod(new V(x * s, y, z), end, r, 0.125, 10), SOOT, 0.3, 0.42),
        finish(blob(end.toArray(), [0.125, 0.125, 0.125], null, 10, 8), SOOT, 0.3, 0.42),
      )
      for (let k = 0; k < 4; k++)
        hair(
          body,
          new V(
            lerp(x, hip.x, 0.5 + k * 0.12) * s + 0.1 * s,
            lerp(y, hip.y, 0.5 + k * 0.12),
            z + (random() - 0.5) * 0.2,
          ),
          new V(0.5 * s, -0.7, 0.3 - random() * 0.6).normalize(),
          0.26,
          0.014,
        )
    })
    for (const [x, y, z, a, b, tip] of [
      [0.72, 0.24, -0.92, 0.34, 0.36, 0.75],
      [0.7, 0.36, -0.66, 0.26, 0.26, 0.4],
    ]) {
      const scale = blob([0, 0, 0], [a, 0.06, b], null, 14, 8)
      scale.rotateX(-0.18)
      scale.rotateZ(-tip * s)
      scale.translate(x * s, y, z)
      body.push(
        finish(
          scale,
          (p, n, c) => c.copy(PALE).lerp(BROWN, 0.35 * smoothstep(Math.hypot(p.x - x * s, p.z - z), a * 0.6, a)),
          0,
          0.5,
        ),
      )
    }
    const root = new V(0.78 * s, 0.02, -0.78),
      knob = new V(1.02 * s, -0.04, -0.96)
    body.push(
      finish(rod(root, knob, 0.022, 0.018, 5), PALE, 0, 0.5),
      finish(blob(knob.toArray(), [0.055, 0.05, 0.065], null, 8, 6), PALE, 0, 0.5),
      finish(blob([0.74 * s, 0.4, -0.34], [0.16, 0.1, 0.16], null, 10, 8), BROWN, 0, 0.5),
    )
  }
  for (let i = 0; i < 150; i++) {
    const a = random() * 6.283,
      y = 0.12 + 0.86 * random(),
      r = Math.sqrt(1 - y * y)
    bristle(body, thorax, d.set(Math.cos(a) * r, y, Math.sin(a) * r).clone(), 0.09 + random() * 0.08, 0.009)
  }
  on(BODY, body)

  const face: T.BufferGeometry[] = []
  face.push(
    finish(
      blob([0, 0.02, 0.3], [0.94, 0.78, 0.4], p => lerp(1, box(p.x, p.y, 2.4), 0.6), 28, 18),
      (p, n, c) => c.copy(SOOT).lerp(SILVER, 0.7 * smoothstep(p.z, 0.4, 0.56) + 0.4 * smoothstep(-p.y, 0.4, 0.7)),
      0.1,
      0.6,
    ),
  )
  face.push(
    finish(
      blob([0, -0.16, 0.56], [0.33, 0.5, 0.3], null, 26, 20),
      (p, n, c) =>
        c
          .copy(SILVER)
          .lerp(BLACK, 0.8 * bump(p.x, 0, 0.1) * smoothstep(p.y, -0.35, -0.05))
          .multiplyScalar(1 - 0.5 * bump(Math.abs(p.x), 0.2, 0.035)),
      0.25,
      0.45,
    ),
  )
  face.push(
    finish(blob([0, 0.42, 0.47], [0.17, 0.36, 0.3], null, 14, 10), BLACK, 0, 0.55),
    finish(blob([0, -0.5, 0.56], [0.3, 0.13, 0.24], null, 14, 8), SOOT, 0, 0.5),
  )
  for (const s of [-1, 1]) {
    const place = (g: T.BufferGeometry) =>
        g
          .rotateZ(0.08 * s)
          .rotateY(0.3 * s)
          .translate(0.58 * s, 0.1, 0.42),
      square = (p: {x: number; y: number}) => lerp(1, box(p.x, p.y, 2.2), 0.5),
      rim = new T.TorusGeometry(1, 0.5, 5, 36),
      p = rim.attributes.position
    for (let i = 0; i < p.count; i++) {
      d.fromBufferAttribute(p, i)
      const r = Math.hypot(d.x, d.y),
        c = d.x / r,
        e = d.y / r,
        k = square({x: c * 0.45, y: e * 0.71})
      p.setXYZ(i, c * (0.45 * k + (r - 1) * 0.055), e * (0.71 * k + (r - 1) * 0.055), d.z * 0.1 - 0.13)
    }
    rim.computeVertexNormals()
    const eye = blob([0, 0, 0], [0.46, 0.72, 0.58], square, 34, 26),
      q = eye.attributes.position
    for (let i = 0; i < q.count; i++) if (q.getZ(i) < 0) q.setZ(i, q.getZ(i) * 0.35)
    eye.computeVertexNormals()
    face.push(
      finish(place(eye), EYE, 0.05, 0.33, 1),
      finish(place(rim), SILVER, 0.2, 0.6),
      finish(blob([0.44 * s, -0.5, 0.42], [0.32, 0.22, 0.3], null, 14, 10), SILVER, 0.15, 0.5),
    )
    const root = new V(0.07 * s, 0.2, 0.8),
      joint = new V(0.09 * s, 0.06, 0.9),
      hang = blob([0, 0, 0], [0.062, 0.19, 0.07], null, 10, 10)
        .rotateX(-0.18)
        .translate(0.1 * s, -0.13, 0.92),
      plume = new V(0.72 * s, 0.25, 0.62).normalize(),
      from = new V(0.12 * s, -0.02, 0.96)
    face.push(finish(rod(root, joint, 0.045, 0.055, 7), SOOT, 0, 0.6), finish(hang, SOOT, 0, 0.75))
    hair(face, from, plume, 0.52, 0.013, 0)
    for (let i = 0; i < 7; i++)
      for (const way of [-1, 1])
        hair(
          face,
          from.clone().addScaledVector(plume, 0.08 + i * 0.055),
          new V(plume.x * 0.5 - 0.5 * way * s, plume.y + way * 0.75, plume.z * 0.5).normalize(),
          0.15 - i * 0.012,
          0.006,
          0,
        )
    for (let i = 0; i < 7; i++)
      hair(
        face,
        new V((0.15 + 0.012 * i) * s, 0.3 + i * 0.075, 0.76 - i * i * 0.009),
        new V(-0.3 * s, 0.55, 0.75 - i * 0.18).normalize(),
        0.2 + i * 0.02,
        0.014,
        0.1,
      )
    for (const [x, y, z, l] of [
      [0.2, -0.44, 0.8, 0.42],
      [0.24, -0.52, 0.76, 0.24],
      [0.3, -0.6, 0.64, 0.2],
      [0.38, -0.66, 0.5, 0.2],
      [0.46, -0.68, 0.36, 0.18],
    ])
      hair(face, new V(x * s, y, z), new V(0.25 * s, -0.35, 0.8).normalize(), l, 0.015, 0)
    for (let i = 0; i < 9; i++) {
      const a = 0.5 + i * 0.24
      hair(
        face,
        new V(Math.cos(a) * 0.9 * s, Math.sin(a) * 0.74 * (i < 7 ? 1 : 0.9), 0.1),
        new V(Math.cos(a) * 0.5 * s, Math.sin(a) * 0.5, -0.5).normalize(),
        0.13,
        0.01,
        0,
      )
    }
    hair(face, new V(0.14 * s, 0.74, 0.3), new V(0.25 * s, 0.8, 0.1).normalize(), 0.34, 0.016, 0.1)
  }
  for (const [x, z] of [
    [0, 0.5],
    [-0.06, 0.4],
    [0.06, 0.4],
  ])
    face.push(finish(blob([x, 0.765, z], [0.034, 0.03, 0.034], null, 7, 5), BROWN, 0, 0.15))
  on(HEAD, face)

  const first = [
      finish(
        tube(
          [
            [-0.08, 0.15],
            [0.1, 0.2],
            [0.36, 0.15],
            [0.5, 0.1],
          ],
          10,
        ),
        SOOT,
        0.1,
        0.5,
      ),
    ],
    second = [
      finish(
        tube(
          [
            [-0.04, 0.09],
            [0.1, 0.115],
            [0.34, 0.1],
            [0.5, 0.075],
            [0.56, 0.09],
          ],
          10,
        ),
        BLACK,
        0.1,
        0.3,
      ),
    ]
  for (const s of [-1, 1]) {
    first.push(finish(rod(new V(0.12 * s, -0.08, 0.26), new V(0.17 * s, -0.2, 0.5), 0.028, 0.042, 6), BROWN, 0, 0.6))
    second.push(
      finish(
        blob([0.085 * s, 0, 0.63], [0.115, 0.17, 0.085], null, 12, 10),
        (p, n, c) =>
          c
            .copy(BROWN)
            .lerp(PALE, 0.3 * smoothstep(p.z, 0.63, 0.72))
            .multiplyScalar(0.75 + 0.25 * Math.sin(p.y * 90)),
        0,
        0.32,
      ),
    )
    for (let i = 0; i < 5; i++)
      hair(second, new V(0.17 * s, -0.1 + i * 0.05, 0.62), new V(s, -0.4 + i * 0.2, 0.5).normalize(), 0.1, 0.007, 0)
  }
  on(ROSTRUM, first)
  on(HAUSTELLUM, second)

  const bag = [finish(hull(abdomen, 36, 42), banded, 1, 0.24)]
  for (let i = 1; i < 4; i++) {
    const z = 1 - 2 * (EDGES[i] - 0.012),
      r = Math.sqrt(1 - z * z),
      many = 15 + i
    for (let k = 0; k < many; k++) {
      const a = -0.5 + (4.14 * (k + 0.3 * random())) / (many - 1)
      bristle(
        bag,
        abdomen,
        d.set(Math.cos(a) * r, Math.sin(a) * r, z).clone(),
        0.17 + i * 0.065 + random() * 0.05,
        0.013 + i * 0.0015,
        -1.1,
        0,
      )
    }
  }
  for (let i = 0; i < 46; i++) {
    const z = -0.7 - 0.27 * random(),
      r = Math.sqrt(1 - z * z),
      a = random() * 6.283
    bristle(bag, abdomen, d.set(Math.cos(a) * r, Math.sin(a) * r, z).clone(), 0.26 + random() * 0.2, 0.015, -0.5, 0)
  }
  for (let i = 0; i < 130; i++) {
    const z = 0.5 - 1.35 * random(),
      r = Math.sqrt(1 - z * z),
      a = random() * 6.283
    bristle(bag, abdomen, d.set(Math.cos(a) * r, Math.sin(a) * r, z).clone(), 0.09 + random() * 0.07, 0.009, -1.3, 0)
  }
  on(ABDOMEN, bag)

  JOINTS.legs.forEach(({bone: [a, b, c, e]}, pair) => {
    for (let side = 0; side < 2; side++) {
      const bone = LEGS + (pair * 2 + side) * 4,
        thick = [0.95, 0.84, 0.88][pair],
        thigh = [
          finish(
            tube(
              [
                [-0.05, 0.07],
                [0.05, 0.1 * thick],
                [a * 0.3, 0.15 * thick],
                [a * 0.62, 0.135 * thick],
                [a * 0.9, 0.088],
                [a, 0.08],
              ],
              10,
              0.82,
            ),
            (p, n, c) => c.copy(BLACK).lerp(GREEN, 0.16),
            0.5,
            0.4,
          ),
          finish(blob([0, 0, a], [0.078, 0.078, 0.078], null, 8, 6), BLACK, 0, 0.4),
        ]
      const shin = [
          finish(
            tube(
              [
                [0, 0.066],
                [b * 0.12, 0.07],
                [b * 0.6, 0.064],
                [b * 0.94, 0.06],
                [b, 0.045],
              ],
              8,
            ),
            (p, n, c) => c.copy(BLACK).lerp(BROWN, 0.3),
            0,
            0.5,
          ),
        ],
        heel = [
          finish(
            tube(
              [
                [0, 0.043],
                [0.05, 0.05],
                [c * 0.92, 0.044],
                [c, 0.028],
              ],
              7,
            ),
            BLACK,
            0,
            0.5,
          ),
        ],
        foot: T.BufferGeometry[] = []
      for (let i = 0; i < 13; i++) {
        const t = 0.15 + (0.8 * i) / 13,
          under = i % 3
        hair(
          thigh,
          new V((random() - 0.5) * 0.1, (under ? -0.11 : 0.11) * thick, a * t),
          new V((random() - 0.5) * 0.8, under ? -0.9 : 0.8, 0.55).normalize(),
          0.15 + random() * 0.15,
          0.011,
          0,
        )
      }
      for (let i = 0; i < 18; i++) {
        const strong = i % 4 === 0,
          w = random() * 6.283
        hair(
          shin,
          new V(Math.cos(w) * 0.055, Math.sin(w) * 0.055, b * (0.1 + (0.86 * i) / 18)),
          new V(Math.cos(w) * 0.75, Math.sin(w) * 0.75, 0.7).normalize(),
          strong ? 0.26 : 0.11 + random() * 0.05,
          strong ? 0.015 : 0.009,
          0,
        )
      }
      for (let i = 0; i < 10; i++) {
        const w = random() * 6.283
        hair(
          heel,
          new V(Math.cos(w) * 0.04, Math.sin(w) * 0.04, c * (0.1 + 0.085 * i)),
          new V(Math.cos(w) * 0.6, Math.sin(w) * 0.6, 0.8).normalize(),
          0.08,
          0.008,
          0,
        )
      }
      const short = (e - 0.06) / 4
      for (let i = 0; i < 4; i++) {
        foot.push(
          finish(
            tube(
              [
                [i * short, 0.028],
                [i * short + short * 0.75, 0.047],
                [(i + 1) * short, 0.036],
              ],
              6,
            ),
            BLACK,
            0,
            0.5,
          ),
        )
        for (const s of [-1, 1])
          hair(foot, new V(0.03 * s, -0.02, (i + 0.7) * short), new V(0.6 * s, -0.3, 0.8).normalize(), 0.075, 0.008, 0)
      }
      for (const s of [-1, 1]) {
        hair(foot, new V(0.022 * s, 0.01, e - 0.07), new V(0.42 * s, 0.35, 0.85).normalize(), 0.15, 0.016, 0)
        foot.push(
          finish(
            blob([0.045 * s, -0.022, e + 0.01], [0.036, 0.014, 0.058], null, 7, 5),
            (p, n, c) => c.copy(PALE).lerp(BROWN, 0.55),
            0,
            0.8,
          ),
        )
      }
      ;[thigh, shin, heel, foot].forEach((g, i) => on(bone + i, g))
    }
  })
  const whole = mergeGeometries(all) as Indexed,
    {
      index,
      attributes: {surf},
    } = whole,
    bare: number[] = [],
    fur: number[] = []
  for (let i = 0; i < index.count; i += 3)
    (surf.getZ(index.getX(i)) === 0.25 ? fur : bare).push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
  whole.setIndex([...bare, ...fur])
  return {body: whole, solid: bare.length, jointed: true, wings: true}
}

export function rigid({body, fronts = [], hips = [], wings = true}: SimplePrey): RigidPrey {
  const pieces = [body, ...fronts],
    named = ['position', 'normal', 'uv', 'color', 'surf'].filter(k => k !== 'uv' || pieces.some(p => p.attributes.uv))
  const all = pieces.map((from, i) => {
    const count = from.attributes.position.count,
      g = new T.BufferGeometry().setIndex(from.index ? [...from.index.array] : Array.from({length: count}, (_, n) => n))
    for (const k of named) {
      const a = from.attributes[k],
        size = k === 'uv' ? 2 : 3
      g.setAttribute(
        k,
        new T.Float32BufferAttribute(
          Float32Array.from({length: count * size}, (_, n) =>
            a ? a.getComponent(Math.floor(n / size), n % size) : k === 'color' ? 1 : 0,
          ),
          size,
        ),
      )
    }
    if (!from.attributes.normal) g.computeVertexNormals()
    return follow(g, i ? LEGS + (i - 1) * 4 : BODY)
  })
  return {body: mergeGeometries(all), hips, wings}
}

const ONE = {
  skinbase_vertex: 'mat4 bone=getBoneMatrix(skinIndex.x);',
  skinnormal_vertex: 'objectNormal=mat3(bone)*objectNormal;',
  skinning_vertex: 'transformed=(bone*vec4(transformed,1.)).xyz;',
}
const follows = (s: T.WebGLProgramParametersWithUniforms, how: Chunks = ONE) => {
  for (const k in how)
    s.vertexShader = s.vertexShader.replace(`#include <${k}>`, `#ifdef USE_SKINNING\n${how[k as Chunk]}\n#endif`)
}
export function jointed<M extends T.Material>(m: M) {
  const before = m.onBeforeCompile,
    was = m.customProgramCacheKey()
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r)
    follows(s)
  }
  m.customProgramCacheKey = () => 'jointed ' + was
  return m
}
export function bottleShadow() {
  const m = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking})
  m.onBeforeCompile = s => follows(s)
  m.customProgramCacheKey = () => 'bottle shadow'
  return m
}

export function bottleSkin() {
  const m = lit(
      new T.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        metalness: 1,
        roughness: 1,
        iridescence: 0.4,
        iridescenceIOR: 1.6,
        iridescenceThicknessRange: [260, 420],
        envMapIntensity: 1.25,
      }),
    ),
    before = m.onBeforeCompile
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r)
    s.vertexShader =
      'attribute vec3 surf;varying vec3 vSurf,vSpot,vWay;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSurf=surf;vSpot=position;vWay=normal;',
      )
    s.fragmentShader =
      `varying vec3 vSurf,vSpot,vWay;
      float cell(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
      float grain(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(cell(i),cell(i+vec3(1,0,0)),f.x),mix(cell(i+vec3(0,1,0)),cell(i+vec3(1,1,0)),f.x),f.y),mix(mix(cell(i+vec3(0,0,1)),cell(i+vec3(1,0,1)),f.x),mix(cell(i+vec3(0,1,1)),cell(i+vec3(1,1,1)),f.x),f.y),f.z);}
      // Distance to the edge of a hexagonal cell: one lens of a compound eye.
      float lens(vec2 p){vec2 s=vec2(1.,1.732),a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5,g=dot(a,a)<dot(b,b)?a:b;g=abs(g);return .5-max(dot(g,s*.5),g.x);}
      ` +
      s.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vSurf.y;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSurf.x;')
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      {
        float relief=0.,size;
        if(vSurf.z>.5){vec3 w=normalize(vWay);vec2 q=vec2(atan(w.x,w.z),asin(clamp(w.y,-1.,1.)))*15.;size=length(fwidth(q));float e=smoothstep(.0,.22,lens(q))*(1.-smoothstep(.16,.4,size));relief=e*.0045;diffuseColor.rgb*=mix(.5+.7*e,1.,smoothstep(.16,.4,size));}
        else if(vSurf.x>.8&&vSurf.z<.1){size=length(fwidth(vSpot))*22.;float fade=1.-smoothstep(.4,1.2,size);float g=grain(vSpot*22.);relief=(g*.6+grain(vSpot*47.)*.4)*.006*fade;diffuseColor.rgb*=.72+.5*grain(vSpot*9.);roughnessFactor+=.05+.12*g*fade+.06*(1.-fade);}
        vec3 px=dFdx(vViewPosition),py=dFdy(vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);
        // Relief is in fly units, positions are in metres.
        vec3 slope=sign(det)*(dFdx(relief)*r1+dFdy(relief)*r2)*${UNIT};normal=normalize(abs(det)*normal+slope);
      }`,
        )
        .replace(
          '#include <lights_physical_fragment>',
          '#include <lights_physical_fragment>\nmaterial.iridescence*=step(.8,vSurf.x)*step(vSurf.z,.1);',
        )
  }
  m.customProgramCacheKey = () => 'bottle'
  return m
}

function wingPicture() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const g = c.getContext('2d')!
  const outline = () => {
    g.beginPath()
    g.moveTo(8, 226)
    g.bezierCurveTo(180, 96, 520, 40, 800, 92)
    g.bezierCurveTo(960, 124, 1020, 196, 1012, 262)
    g.bezierCurveTo(1000, 380, 800, 470, 560, 474)
    g.bezierCurveTo(380, 474, 250, 430, 170, 360)
    g.bezierCurveTo(110, 322, 40, 290, 8, 226)
  }
  outline()
  g.save()
  g.clip()
  const haze = g.createLinearGradient(0, 0, 1024, 0)
  haze.addColorStop(0, 'rgba(70,46,24,.55)')
  haze.addColorStop(0.2, 'rgba(110,100,86,.1)')
  haze.addColorStop(1, 'rgba(120,118,112,.06)')
  g.fillStyle = haze
  g.fillRect(0, 0, 1024, 512)
  g.strokeStyle = 'rgba(38,24,14,.92)'
  g.lineCap = 'round'
  const vein = (w: number, ...p: number[]) => {
    g.lineWidth = w * 1.5
    g.beginPath()
    g.moveTo(p[0], p[1])
    g.bezierCurveTo(...(p.slice(2) as Curve))
    g.stroke()
  }
  vein(11, 8, 224, 180, 100, 520, 44, 800, 96)
  vein(7, 30, 226, 200, 140, 400, 92, 560, 62)
  vein(6, 60, 228, 260, 170, 560, 112, 850, 108)
  vein(6, 60, 230, 300, 200, 640, 168, 985, 190)
  vein(6, 60, 234, 300, 250, 560, 262, 760, 262)
  vein(6, 760, 262, 850, 262, 860, 214, 976, 182)
  vein(5, 70, 240, 260, 290, 480, 350, 690, 452)
  vein(5, 70, 244, 200, 310, 300, 380, 380, 462)
  vein(5, 470, 178, 474, 206, 470, 230, 462, 256)
  vein(5, 700, 262, 670, 300, 650, 350, 610, 416)
  g.restore()
  g.lineWidth = 4
  g.strokeStyle = 'rgba(48,32,20,.7)'
  outline()
  g.stroke()
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
const GHOSTS = 9,
  OF_BEAT = {
    skinbase_vertex: `mat4 bone=getBoneMatrix(0.),beat=getBoneMatrix(${BEAT}.);
    float left=skinIndex.z>.5?-1.:1.,turned=beat[0][1]+((skinIndex.y+.5)/${GHOSTS}.-.5)*beat[0][2],fx=cos(turned)*.5,fz=.25+sin(turned)*.95,fy=.12;
    mat3 flap=mat3(cos(fy),0.,-sin(fy),0.,1.,0.,sin(fy),0.,cos(fy))*mat3(1.,0.,0.,0.,cos(fx),sin(fx),0.,-sin(fx),cos(fx))*mat3(cos(fz),sin(fz),0.,-sin(fz),cos(fz),0.,0.,0.,1.);
    vFade=beat[0][0]*.38;`,
    skinnormal_vertex: 'objectNormal=flap*objectNormal;objectNormal.x*=left;objectNormal=mat3(bone)*objectNormal;',
    skinning_vertex: `transformed=flap*transformed+vec3(${JOINTS.wing.toArray().map(x => x.toFixed(3))});transformed.x*=left;transformed=(bone*vec4(transformed,1.)).xyz;`,
  }
const FOLDED = {...ONE, skinbase_vertex: ONE.skinbase_vertex + `vFade=1.-getBoneMatrix(${BEAT}.)[0][0];`}
export function bottleWing() {
  const wing = (w: number, h: number) => {
    const g = new T.PlaneGeometry(3.5, 1.75, w, h),
      p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + 1.75,
        y = p.getY(i)
      p.setXYZ(i, x, 0.07 * Math.sin(x * 1.1) + 0.025 * Math.sin(y * 9) * Math.min(1, x), y)
    }
    g.computeVertexNormals()
    return g as Indexed
  }
  const mirrored = (g: Indexed) => {
    const p = g.attributes.position,
      n = g.attributes.normal,
      i = g.index
    for (let k = 0; k < p.count; k++) {
      p.setX(k, -p.getX(k))
      n.setX(k, -n.getX(k))
    }
    for (let k = 0; k < i.count; k += 3) {
      const a = i.getX(k)
      i.setX(k, i.getX(k + 1))
      i.setX(k + 1, a)
    }
    return g
  }
  const map = wingPicture(),
    film = (side: T.Side, how: Chunks, name: string) => {
      const m = lit(
          new T.MeshPhysicalMaterial({
            map,
            transparent: true,
            side,
            forceSinglePass: true,
            depthWrite: false,
            roughness: 0.22,
            iridescence: 0.35,
            iridescenceIOR: 1.35,
            iridescenceThicknessRange: [220, 520],
            specularIntensity: 1,
          }),
        ),
        before = m.onBeforeCompile
      m.onBeforeCompile = function (s, r) {
        before.call(this, s, r)
        follows(s, how)
        s.vertexShader = 'varying float vFade;\n' + s.vertexShader
        s.fragmentShader =
          'varying float vFade;\n' +
          s.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
        { float edge=1.-abs(dot(normalize(vViewPosition),normal)),film=vMapUv.x*5.+sin(vMapUv.y*7.+vMapUv.x*4.)*1.3+edge*3.;
          vec3 sheen=.5+.5*cos(6.2832*(film*.5+vec3(0.,.33,.67))),shine=reflectedLight.indirectSpecular+reflectedLight.directSpecular;
          float inside=step(.02,diffuseColor.a),glow=max(shine.r,max(shine.g,shine.b));
          outgoingLight=(outgoingLight-shine)*diffuseColor.a+shine*mix(vec3(1.),sheen*1.5,.32)*inside;diffuseColor.a=clamp(diffuseColor.a+glow*.12*inside,0.,1.);outgoingLight/=max(diffuseColor.a,.02);diffuseColor.a*=vFade; }
        #include <opaque_fragment>`,
          )
      }
      m.customProgramCacheKey = () => name
      return m
    }
  const ghosts = Array.from({length: GHOSTS * 2}, (_, i) => follow(wing(6, 2), BODY, i >> 1, i & 1))
  return {
    geometry: mergeGeometries([follow(wing(14, 6), WINGS), follow(mirrored(wing(14, 6)), WINGS + 1)]),
    sides: [T.BackSide, T.FrontSide].map(side => film(side, FOLDED, 'wing')),
    beat: {geometry: mergeGeometries(ghosts), material: film(T.DoubleSide, OF_BEAT, 'beat')},
  }
}

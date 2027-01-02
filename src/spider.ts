import * as T from 'three'
import {grow, once, furMesh, wind, puff} from './hair.ts'
import {FILLED, crushable, folding, folded, flattened, bendTo, mix, pose as posed, BLOW, LIFTED} from './crushed.ts'
import {lit} from './light.ts'
import {mirror, mirrorGLSL} from './mirror.ts'
import {underShell, underLeg} from './fit.ts'
import {REMIX} from './remix.config.ts'
import {createGait} from './silk-gait.ts'
import {createStride} from './stride.ts'
import type {LegPose} from './crushed.ts'
import type {FurGeometry, FurPart, Random, Strand} from './hair.ts'
import type {Rgb, Triple} from './light.ts'

export type Side = 1 | -1
export type Bones = [thigh: number, shin: number, tip: number]
export type Shape = (d: T.Vector3, out: T.Vector3) => T.Vector3
type BodyTint = (p: T.Vector3, n: T.Vector3, out: T.Color, r: number) => T.Color
type LimbTint = (t: number, out: T.Color, r: number) => T.Color
type EyeSpot = [x: number, y: number, z: number, r: number, aimX: number, aimY: number, aimZ: number]
type LimbPlan = [len: number, r0: number, r1: number, hairs: number, hair: number, tint: LimbTint, fringe: number]
interface LegPlan {
  hip: Triple
  foot: [x: number, z: number]
  bone: Bones
  fat: number
  out: number
}

export interface LimbSize {
  len: number
  r0: number
  r1: number
}
export interface LegPart extends LimbSize {
  fur: FurGeometry
}
export interface Leg {
  side: Side
  row: number
  bones: T.Group[]
  parts: LegPart[]
  bone: Bones
  hip: T.Vector3
  root: T.Vector3
  knee: T.Vector3
  ankle: T.Vector3
  pole: T.Vector3
  rest: T.Vector3
  foot: T.Vector3
  planted: T.Vector3
  from: T.Vector3
  to: T.Vector3
  want: T.Vector3
  ideal: T.Vector3
  far: number
  tuck: number
  stuck: boolean
  hook: number
  grips: boolean
  bare: boolean
  step: number
  straight: number
  time: number
  group: number
  lift?: number
  fallen?: LegPose
  held?: LegPose
  low?: number | null
  across?: T.Vector3[]
}
export interface Palp {
  side: Side
  bones: T.Group[]
  parts: LimbSize[]
  held?: T.Vector3[]
}

export type Surface = (want: T.Vector3, out: T.Vector3) => T.Vector3 | boolean
export type Sightline = (from: T.Vector3, to: T.Vector3) => boolean
export interface RideLine {
  length: number
  along(at: number, out: T.Vector3): T.Vector3
  at(at: number, out: T.Vector3): T.Vector3
}
export interface Riding {
  line: RideLine
  at: number
  flying?: boolean | number
  charge?: number
  zip?: number
  shoved?: number
}
export interface Feel {
  at: T.Vector3
  k: number
}
export interface Pose {
  grounded: boolean
  velocity: T.Vector3
  surface: Surface
  open?: Sightline | null
  wave?: number
  near?: number
  flight?: number
  push?: boolean | number
  squash?: number
  since?: number
  climb?: number
  riding?: Riding | null
  curl?: number
  reach?: number
  twitch?: number
  clean?: number
  crouch?: number
  ready?: number
  hold?: number
  threat?: number
  hurt?: number
  beaten?: number
  feel?: Feel | null
  lookYaw?: number
  lookPitch?: number
  sparing?: boolean
  backStep?: number
  carry?: T.Vector3 | null
  roam?: boolean
}
export interface Solid {
  on: T.Object3D
  a: T.Vector3
  b: T.Vector3
  r: number
}
interface Held {
  p: T.Vector3
  q: T.Quaternion
  s: T.Vector3
}

const V = T.Vector3,
  {clamp, lerp, smoothstep} = T.MathUtils
export const RIDE = 5.2
const seeded = (seed: number) => () => (
  (seed = Math.imul(seed ^ (seed >>> 15), 1 | seed)),
  (seed ^= seed + Math.imul(seed ^ (seed >>> 7), 61 | seed)),
  ((seed ^ (seed >>> 14)) >>> 0) / 4294967296
)

const PUSH = [
    [7.4, 1.6, 13],
    [10.6, 0.4, 7.4],
    [10, -4.4, -6.5],
    [8.8, -4.8, -12],
  ],
  REACH = [
    [6.6, -0.4, 17.2],
    [11.2, -1.6, 10.2],
    [10.4, -2.6, -6.4],
    [8.6, -2.4, -12.8],
  ],
  TOUCH = [
    [7, -5.4, 14.2],
    [11.4, -6, 7.4],
    [10.6, -6, -1],
    [8.6, -5.6, -8.5],
  ]
const own = REMIX.spider,
  INK = new T.Color(...(own.ink as Rgb)),
  SMOKE = new T.Color(...(own.smoke as Rgb))
const RUST = new T.Color(...(own.rust as Rgb)),
  CREAM = new T.Color(...(own.cream as Rgb)),
  WHITE = new T.Color(...(own.spots as Rgb))

export function headShape(d: T.Vector3, out: T.Vector3) {
  const e = 2.7,
    k = Math.pow(Math.abs(d.x) ** e + Math.abs(d.y) ** e + Math.abs(d.z) ** e, -1 / e)
  out.copy(d).multiplyScalar(k)
  const back = smoothstep(-out.z, -0.1, 1)
  out.set(out.x * 4.15 * (1 - 0.24 * back), out.y * 3.25 * (1 - 0.32 * back) + 0.35 * (1 - back), out.z * 4.9 + 3.6)
  return out
}
export function headDistance({x, y, z}: T.Vector3Like) {
  const w = (z - 3.6) / 4.9,
    t = clamp((0.1 - w) / 1.1, 0, 1),
    back = t * t * (3 - 2 * t),
    e = 2.7,
    a = 4.15 * (1 - 0.24 * back),
    b = 3.25 * (1 - 0.32 * back),
    h = y - 0.35 * (1 - back)
  const px = Math.abs(x / a) ** e,
    py = Math.abs(h / b) ** e,
    pw = Math.abs(w) ** e,
    sum = px + py + pw,
    f = sum ** (1 / e),
    dx = x ? px / x : 0,
    dy = h ? py / h : 0
  const dz = ((w ? pw / w : 0) - ((6 * t * (1 - t)) / 1.1) * ((px * 0.996) / a + (py * 1.04) / b + 0.35 * dy)) / 4.9
  return ((f - 1) * sum) / (f * Math.hypot(dx, dy, dz))
}
export function tailShape(d: T.Vector3, out: T.Vector3) {
  const back = smoothstep(-d.z, -0.3, 1),
    front = smoothstep(d.z, 0.2, 1)
  return out.set(
    d.x * 4.35 * (1 - 0.3 * back * back - 0.1 * front),
    d.y * 3.7 * (1 - 0.28 * back) + 0.5,
    d.z * 6.1 - 6.6,
  )
}
function shapeNormal(shape: Shape, d: T.Vector3, out: T.Vector3) {
  const a = new V(),
    b = new V(),
    p0 = new V(),
    p1 = new V(),
    p2 = new V(),
    q = new V(),
    h = 0.012
  a.set(-d.y, d.x, 0)
  if (a.lengthSq() < 0.01) a.set(0, -d.z, d.y)
  a.normalize()
  b.crossVectors(d, a)
  shape(q.copy(d), p0)
  shape(q.copy(d).addScaledVector(a, h).normalize(), p1)
  shape(q.copy(d).addScaledVector(b, h).normalize(), p2)
  out.crossVectors(p1.sub(p0), p2.sub(p0)).normalize()
  return out.dot(d) < 0 ? out.negate() : out
}
const lined = <G extends T.BufferGeometry>(g: G, n: number) => {
  g.userData.line = n
  return g
}
function skin(shape: Shape, material: T.Material) {
  const m = new T.Mesh(
    once(() => {
      const g = new T.SphereGeometry(1, 56, 40),
        p = g.attributes.position,
        d = new V(),
        o = new V()
      for (let i = 0; i < p.count; i++) {
        shape(d.fromBufferAttribute(p, i).normalize(), o)
        p.setXYZ(i, o.x, o.y, o.z)
      }
      g.computeVertexNormals()
      return lined(g, 57)
    }),
    material,
  )
  m.castShadow = m.receiveShadow = true
  return m
}

const near = (x: number, z: number, cx: number, cz: number, rx: number, rz: number) =>
  1 - smoothstep(Math.hypot((x - cx) / rx, (z - cz) / rz), 0.72, 1.12)
function tailTint(p: T.Vector3, n: T.Vector3, out: T.Color, r: number) {
  out.copy(INK).lerp(SMOKE, r * 0.7)
  out.lerp(RUST, 0.75 * smoothstep(Math.abs(p.x), 2.5, 4) * smoothstep(n.y, -0.5, 0.2))
  const x = Math.abs(p.x),
    top = smoothstep(n.y, -0.05, 0.3)
  let w = near(x, p.z, 0, -6.2, 1.25, 1.05)
  w = Math.max(
    w,
    near(x, p.z, 1.75, -8.6, 0.8, 0.55),
    near(x, p.z, 1.35, -10.3, 0.62, 0.42),
    near(x, p.z, 2.35, -4.4, 0.75, 0.5),
  )
  w = Math.max(w * top, smoothstep(p.z, -2.35, -1.35))
  return out.lerp(WHITE, clamp(w, 0, 1))
}
function headTint(p: T.Vector3, n: T.Vector3, out: T.Color, r: number) {
  out.copy(INK).lerp(SMOKE, r * 0.6)
  const face = smoothstep(p.z, 5.2, 7.4)
  out.lerp(RUST, 0.9 * face * smoothstep(p.y, 0.4, 2.4))
  out.lerp(CREAM, face * (1 - smoothstep(p.y, -1.6, -0.5)))
  const cheek = smoothstep(Math.abs(p.x), 2.9, 3.9) * smoothstep(p.y, -2.6, -1.4) * (1 - smoothstep(p.y, -0.6, 0.4))
  out.lerp(CREAM, 0.85 * cheek)
  return out.lerp(WHITE, 0.9 * near(p.x, p.z, 0, 0.8, 0.55, 1.5) * smoothstep(n.y, 0.3, 0.7))
}

const RIMMED = 1.05
const EYES: EyeSpot[] = [
  [1.7, 1.05, 7.5, 1.6, 0.05, 0.03, 1],
  [3.7, 1.74, 5.9, 0.84, 0.5, 0.12, 1],
  [3.5, 2.75, 3, 0.7, 1, 0.5, -0.25],
  [3.6, 2.5, 4.5, 0.28, 1, 0.5, 0.3],
]
function eyeClear(p: T.Vector3) {
  for (const [x, y, z, r] of EYES) if (Math.hypot(Math.abs(p.x) - x, p.y - y, p.z - z) < r * 1.07) return false
  return true
}
function bodyFur(shape: Shape, tint: BodyTint, count: number, length: number, random: Random, isHead: boolean) {
  const d = new V(),
    n = new V()
  return grow(
    count,
    (i, o) => {
      const y = 1 - (2 * (i + 0.5)) / count,
        a = i * 2.399963 + random() * 0.8,
        r = Math.sqrt(1 - y * y)
      d.set(Math.cos(a) * r, y, Math.sin(a) * r)
      shape(d, o.root)
      shapeNormal(shape, d, n)
      if (isHead && !eyeClear(o.root)) return false
      o.normal.copy(n)
      o.lean.set((random() - 0.5) * 0.55, (random() - 0.5) * 0.4 - 0.12, -1)
      if (isHead && o.root.z > 6.6)
        o.lean.set(o.root.x * 0.16 + (random() - 0.5) * 0.5, o.root.y > 0.8 ? 0.75 : -0.75, 0.1)
      o.lean.addScaledVector(n, -o.lean.dot(n)).normalize().multiplyScalar(0.9)
      tint(o.root, n, o.tint, random())
      const p = o.root,
        sway = Math.sin(p.x * 4.2 + 1.7 * Math.sin(p.z * 2.6)) * 0.5 + Math.sin(p.z * 15 + p.x * 11 + p.y * 7) * 0.3
      o.lean.applyAxisAngle(n, sway * 0.42)
      const coat = random(),
        short = isHead && o.root.z > 7 ? 0.62 : 1
      if (coat < 0.7) {
        o.length = length * lerp(0.42, 0.72, random())
        o.width = lerp(0.04, 0.056, random())
      } else if (coat < 0.96) {
        o.length = length * lerp(0.75, 1.12, random())
        o.width = lerp(0.03, 0.044, random())
      } else {
        o.length = length * lerp(1.25, 1.85, random())
        o.width = lerp(0.018, 0.026, random())
        o.tint.lerp(CREAM, 0.25)
      }
      o.length *= short
      if (!isHead) underShell(d, o.length, o.under)
    },
    random,
  )
}

const JAW = {wide: 0.97, long: 2.05, deep: 1.05}
function jawPoint(s: number, a: number, t: number, out: T.Vector3) {
  const full = lerp(0.86, 0.74, t) + 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.12)),
    cap = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 9)), 0.4)
  const c = Math.cos(a),
    x = Math.sign(c) * Math.pow(Math.abs(c), 0.85) * full * cap
  return out.set(x * JAW.wide * (x * s < 0 ? 0.93 : 1), JAW.long * (1 - 2 * t), Math.sin(a) * full * cap * JAW.deep)
}
function jawShape(s: number) {
  const across = 36,
    down = 30,
    p: number[] = [],
    uv: number[] = [],
    colour: number[] = [],
    index: number[] = [],
    v = new V(),
    c = new T.Color()
  const green = new T.Color(own.jaws),
    teal = new T.Color(own.jawsLow),
    dark = new T.Color(0x120a07)
  for (let j = 0; j <= down; j++)
    for (let i = 0; i <= across; i++) {
      const t = j / down
      jawPoint(s, (i / across) * Math.PI * 2, t, v)
      p.push(v.x, v.y, v.z)
      uv.push((i / across) * 3, t)
      c.copy(green)
        .lerp(teal, smoothstep(t, 0.3, 0.75))
        .lerp(dark, Math.max(1 - smoothstep(t, 0.2, 0.42), smoothstep(t, 0.8, 0.93)))
      colour.push(c.r, c.g, c.b)
    }
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i,
        b = a + across + 1
      index.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return lined(g, across + 1)
}
function fangShape(s: number) {
  const path = new T.CatmullRomCurve3(
    [
      [0.44, -1.7, 0.2],
      [0.5, -1.96, 0.34],
      [0.22, -2.12, 0.4],
      [-0.2, -2.14, 0.36],
      [-0.56, -2.06, 0.26],
    ].map(([x, y, z]) => new V(x * s, y, z)),
  )
  const g = new T.TubeGeometry(path, 22, 1, 12),
    p = g.attributes.position,
    v = new V(),
    mid = new V()
  for (let i = 0; i <= 22; i++) {
    path.getPointAt(i / 22, mid)
    for (let k = 0; k <= 12; k++) {
      const n = i * 13 + k
      v.fromBufferAttribute(p, n)
        .sub(mid)
        .multiplyScalar(lerp(0.3, 0.04, Math.pow(i / 22, 0.8)))
        .add(mid)
      p.setXYZ(n, v.x, v.y, v.z)
    }
  }
  g.computeVertexNormals()
  return lined(g, 13)
}
function grooves(random: Random) {
  const w = 64,
    h = 128,
    d = new Uint8Array(w * h * 4),
    row = Array.from({length: h}, () => random())
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      d.fill(
        clamp(
          120 + (row[(y + Math.round(Math.sin((x / w) * 6.283 * 2) * 1.6) + h) % h] - 0.5) * 90 + (random() - 0.5) * 50,
          0,
          255,
        ),
        (y * w + x) * 4,
        (y * w + x) * 4 + 4,
      )
  const t = new T.DataTexture(d, w, h)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
function jawFur(s: number, count: number, random: Random) {
  const a = new V(),
    b = new V()
  return grow(
    count,
    (i, o) => {
      const bristle = random() < 0.16,
        t = bristle ? 0.35 + random() * 0.5 : 0.2 + random() * 0.14,
        angle = Math.PI / 2 + (random() - 0.5) * (bristle ? 2.6 : 2.9)
      jawPoint(s, angle, t, o.root)
      jawPoint(s, angle + 0.05, t, a).sub(o.root)
      jawPoint(s, angle, t - 0.02, b).sub(o.root)
      o.normal.crossVectors(a, b).normalize()
      if (o.normal.z < 0) o.normal.negate()
      o.lean.set((random() - 0.5) * 0.5, -0.85, 0.1)
      o.length = bristle ? lerp(0.35, 0.7, random()) : lerp(0.5, 1.05, random())
      o.width = bristle ? 0.022 : lerp(0.026, 0.04, random())
      o.tint.copy(CREAM).lerp(WHITE, random() * 0.6)
    },
    random,
  )
}

function limb(length: number, r0: number, r1: number, material: T.Material) {
  const pts: T.Vector2[] = []
  for (let i = 0; i <= 14; i++) {
    const t = i / 14,
      cap = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 7)))
    pts.push(new T.Vector2(Math.max(0.001, lerp(r0, r1, t) * (1 + 0.16 * Math.sin(t * Math.PI)) * cap), t * length))
  }
  const m = new T.Mesh(
    once(() => lined(new T.LatheGeometry(pts, 14), pts.length)),
    material,
  )
  m.castShadow = m.receiveShadow = true
  return m
}
function limbFur(
  length: number,
  r0: number,
  r1: number,
  count: number,
  hair: number,
  colour: LimbTint,
  random: Random,
  fringe = 0,
  cap = 0,
  leg: [row: number, bone: number] | null = null,
) {
  return grow(
    count + cap,
    (i, o) => {
      if (i >= count) {
        if (leg) underLeg(...leg, -0.01, o.under)
        return capHair((i - count) / cap, r0 * 1.06, hair, colour, random, o)
      }
      const t = (i + random()) / count,
        a = random() * Math.PI * 2,
        r = lerp(r0, r1, t) * (1 + 0.16 * Math.sin(t * Math.PI)) * 0.92
      o.normal.set(Math.cos(a), 0, Math.sin(a))
      o.root
        .copy(o.normal)
        .multiplyScalar(r)
        .setY(t * length)
      o.lean.set((random() - 0.5) * 0.5, 0.9, (random() - 0.5) * 0.5)
      colour(t, o.tint, random())
      const under = Math.max(0, -o.normal.z) * fringe
      const guard = random() < 0.05
      o.length = hair * (0.45 + random() * 0.75) * (1 + under) * (guard ? 1.9 : 1)
      o.width = guard ? 0.022 : lerp(0.032, 0.05, random())
      if (leg) underLeg(...leg, t, o.under)
    },
    random,
  )
}
const capFur = (r: number, count: number, hair: number, colour: LimbTint, random: Random) =>
  grow(count, (i, o) => capHair(i / count, r, hair, colour, random, o), random)
function capHair(part: number, r: number, hair: number, colour: LimbTint, random: Random, o: Strand) {
  const y = 1 - 2 * part,
    a = random() * Math.PI * 2,
    k = Math.sqrt(1 - y * y)
  o.normal.set(Math.cos(a) * k, y, Math.sin(a) * k)
  o.root.copy(o.normal).multiplyScalar(r * 0.9)
  o.lean.set((random() - 0.5) * 0.5, 0.9, (random() - 0.5) * 0.5)
  colour(0, o.tint, random())
  o.length = hair * (0.45 + random() * 0.6)
  o.width = lerp(0.032, 0.05, random())
}
const piece = (part: FurPart, fur: FurGeometry) => {
  fur.userData.part = part
  return fur
}
const banded =
  (from: number, to: number, tone = CREAM): LimbTint =>
  (t, out, r) => {
    out
      .copy(INK)
      .lerp(SMOKE, r * 0.8)
      .lerp(RUST, r > 0.72 ? 0.55 : 0)
    return out.lerp(tone, smoothstep(t, from - 0.06, from + 0.03) * (1 - smoothstep(t, to - 0.03, to + 0.06)))
  }

const LEGS: LegPlan[] = [
  {hip: [3.4, -2.55, 6.6], foot: [8, 14.2], bone: [5.2, 5.3, 4.1], fat: 1.2, out: 0.75},
  {hip: [4.15, -2.65, 4], foot: [11.7, 4], bone: [4.5, 4.5, 3.7], fat: 1.02, out: 0.5},
  {hip: [3.9, -2.65, 1.8], foot: [11.3, -3], bone: [4.5, 4.4, 3.8], fat: 0.96, out: 0.4},
  {hip: [3.2, -2.5, -0.2], foot: [8.8, -9.8], bone: [5, 5.1, 4.4], fat: 1, out: 0.5},
]

export function createSpider({density = 1, seed = 7} = {}) {
  const random = seeded(seed),
    root = new T.Group(),
    body = new T.Group(),
    head = new T.Group(),
    tail = new T.Group()
  root.scale.setScalar(0.001)
  root.add(body)
  body.add(head, tail)
  const hide = lit(new T.MeshStandardMaterial({color: own.skin, roughness: 0.62}), {bounceScale: 1.3})
  const n = (k: number) => Math.round(k * density)

  head.add(
    skin(headShape, hide),
    furMesh(piece({is: 'head'}, bodyFur(headShape, headTint, n(30000), 0.8, random, true))),
  )
  tail.add(
    skin(tailShape, hide),
    furMesh(piece({is: 'tail'}, bodyFur(tailShape, tailTint, n(46000), 1.12, random, false))),
  )
  tail.position.set(0, 0, -1)
  tail.children.forEach(m => (m.position.z = 1))

  const eyeMat = lit(new T.MeshPhysicalMaterial({color: 0x040303, roughness: 0.05, ior: 1.42}), {bounceScale: 0.4})
  eyeMat.onBeforeCompile = (prev =>
    function (this: T.Material, s: T.WebGLProgramParametersWithUniforms, r: T.WebGLRenderer) {
      prev.call(this, s, r)
      Object.assign(s.uniforms, mirror)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLens, vInto;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
      vLens = normalize(position);
      #ifdef USE_INSTANCING
        mat4 lens = modelMatrix * instanceMatrix;
      #else
        mat4 lens = modelMatrix;
      #endif
      vInto = normalize(position - (inverse(lens) * vec4(cameraPosition, 1.)).xyz);`,
        )
      s.fragmentShader =
        'varying vec3 vLens, vInto; uniform vec2 gaze;\n' +
        s.fragmentShader
          .replace(
            '#include <lights_physical_pars_fragment>',
            '#include <lights_physical_pars_fragment>\n' + mirrorGLSL,
          )
          .replace(
            '#include <color_fragment>',
            `
      #include <color_fragment>
      {
        vec3 into = refract(normalize(vInto), normalize(vLens), .7); float t = (-.45 - vLens.z) / min(into.z, -.05);
        float off = length(vLens.xy + into.xy * t - gaze);
        diffuseColor.rgb += vec3(.05, .016, .004) * smoothstep(.62, .12, off) * smoothstep(.1, .24, off);
      }`,
          )
          .replace(
            '#include <lights_fragment_maps>',
            `#include <lights_fragment_maps>
      {
        vec3 spot = cameraPosition - vViewPosition * mat3(viewMatrix), dir = reflect(-geometryViewDir, geometryNormal) * mat3(viewMatrix), wn = geometryNormal * mat3(viewMatrix);
        radiance = reflected(spot + wn * .00002, dir, 1.6, normalize(directionalLights[0].direction * mat3(viewMatrix)), directionalLights[0].color) * 1.7;
      }`,
          )
    })(eyeMat.onBeforeCompile)
  const rimMat = lit(new T.MeshStandardMaterial({color: 0x0a0706, roughness: 0.5}), {bounceScale: 1})
  const RIM = (
    [
      [0.9, 0.5],
      [0.955, 0.5],
      [1.01, 0.42],
      [RIMMED, 0.26],
      [RIMMED, 0],
      [0.98, -0.35],
    ] as [x: number, y: number][]
  ).map(p => new T.Vector2(...p))
  for (const [x, y, z, r, ...axis] of EYES)
    for (const s of [-1, 1]) {
      const e = new T.Group(),
        lens = new T.Mesh(
          once(() => new T.SphereGeometry(r, 40, 28)),
          eyeMat,
        ),
        rim = new T.Mesh(
          once(() =>
            lined(
              new T.LatheGeometry(
                RIM.map(p => p.clone().multiplyScalar(r)),
                40,
              ).rotateX(Math.PI / 2),
              RIM.length,
            ),
          ),
          rimMat,
        )
      e.position.set(x * s, y, z)
      e.quaternion.setFromUnitVectors(new V(0, 0, 1), new V(axis[0] * s, axis[1], axis[2]).normalize())
      lens.scale.z = 0.84
      lens.position.z = 0.15 * r
      lens.castShadow = rim.castShadow = rim.receiveShadow = true
      e.add(lens, rim)
      head.add(e)
    }

  const jawMat = lit(
    new T.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      metalness: 0.8,
      roughness: 0.34,
      iridescence: 0.45,
      iridescenceIOR: 1.5,
      bumpMap: grooves(random),
      bumpScale: 1.1,
    }),
  )
  const fangMat = lit(new T.MeshPhysicalMaterial({color: 0x1c0703, roughness: 0.42}))
  const jaws: T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>[] = []
  for (const s of [-1, 1]) {
    const jaw = new T.Mesh(
        once(() => jawShape(s)),
        jawMat,
      ),
      fang = new T.Mesh(
        once(() => fangShape(s)),
        fangMat,
      )
    jaw.position.set(0.94 * s, -1.75, 7.35)
    jaw.rotation.set(-0.2, 0, 0.025 * s)
    for (const m of [jaw, fang]) m.castShadow = m.receiveShadow = true
    jaw.add(fang, furMesh(piece({is: 'jaw'}, jawFur(s, n(420), random))))
    head.add(jaw)
    jaws.push(jaw)
  }

  const up = new V(0, 1, 0),
    basis = new T.Matrix4(),
    X = new V(),
    Y = new V(),
    Z = new V()
  const legs: Leg[] = []
  LEGS.forEach((spec, row) => {
    const [a, b, c] = spec.bone,
      f = spec.fat
    const parts = (
      [
        [a, 0.8 * f, 0.6 * f, n(2300), 0.62, banded(0.72, 1.1), row === 0 ? 0.5 : 0.2],
        [b, 0.6 * f, 0.36 * f, n(2100), 0.58, banded(-0.2, 0.16), row === 0 ? 0.9 : 0.3],
        [c, 0.34 * f, 0.15 * f, n(1500), 0.36, banded(0.4, 0.66), 0.2],
      ] as LimbPlan[]
    ).map(([len, r0, r1, count, hair, tint, fringe], bone) => ({
      len,
      r0,
      r1,
      fur: piece(
        {is: 'leg', row, bone, long: len},
        limbFur(len, r0, r1, count, hair, tint, random, fringe, n(520), [row, bone]),
      ),
    }))
    for (const side of [1, -1] as const) {
      const bones = parts.map(p => {
        const g = new T.Group()
        g.matrixAutoUpdate = false
        g.add(limb(p.len, p.r0, p.r1, hide), furMesh(p.fur))
        body.add(g)
        return g
      })
      legs.push({
        side,
        row,
        bones,
        parts,
        bone: spec.bone,
        hip: new V(spec.hip[0] * side, spec.hip[1], spec.hip[2]),
        root: new V(spec.hip[0] * side, spec.hip[1], spec.hip[2]),
        knee: new V(),
        ankle: new V(),
        pole: new V(Math.sin(spec.out) * side, Math.cos(spec.out), 0),
        rest: new V(spec.foot[0] * side, -RIDE, spec.foot[1]),
        foot: new V(),
        planted: new V(),
        from: new V(),
        to: new V(),
        want: new V(),
        ideal: new V(),
        far: 0,
        tuck: 0,
        stuck: false,
        hook: 0,
        grips: true,
        bare: false,
        step: 1,
        straight: 0,
        time: 0.06,
        group: (row + (side > 0 ? 0 : 1)) % 2,
      })
    }
  })

  const pale = lit(new T.MeshStandardMaterial({color: 0x8a7458, roughness: 0.8}), {bounceScale: 1})
  const soft: LimbTint = (t, o, r) => o.copy(CREAM).lerp(RUST, r * 0.35)
  const palps = ([1, -1] as const).map((side): Palp => {
    const parts = [
        {len: 2.1, r0: 0.52, r1: 0.5},
        {len: 2, r0: 0.55, r1: 0.62},
      ],
      bones = parts.map(({len, r0, r1}) => {
        const g = new T.Group()
        g.matrixAutoUpdate = false
        g.add(
          limb(len, r0, r1, pale),
          furMesh(piece({is: 'palp'}, limbFur(len, r0, r1, n(1100), 0.85, soft, random, 0))),
          furMesh(piece({is: 'palp'}, capFur(r0, n(420), 0.7, soft, random))),
        )
        if (len === 2) {
          const tip = furMesh(piece({is: 'palp'}, capFur(r1 * 0.9, n(700), 0.8, soft, random)))
          tip.position.y = len - r1 * 0.55
          g.add(tip)
        }
        head.add(g)
        return g
      })
    return {side, bones, parts}
  })

  function aim(group: T.Group, from: T.Vector3, to: T.Vector3, across: T.Vector3) {
    Y.subVectors(to, from).normalize()
    X.copy(across).addScaledVector(Y, -across.dot(Y)).normalize()
    Z.crossVectors(X, Y)
    group.matrix.copy(basis.makeBasis(X, Y, Z).setPosition(from))
    group.matrixWorldNeedsUpdate = true
  }
  const out = new V(),
    ankle = new V(),
    knee = new V(),
    across = new V(),
    mid = new V(),
    bend = new V(),
    q = new V()
  const eyeSpots: Record<Side, T.Vector3[]> = {'1': EYES.map(() => new V()), '-1': EYES.map(() => new V())},
    unturned = new T.Quaternion(),
    middle = new V(),
    line = new V(),
    spot = new V(),
    shove = new V()
  function placeEyes() {
    unturned.copy(head.quaternion).invert()
    for (const side of [1, -1] as const)
      EYES.forEach(([x, y, z], i) => eyeSpots[side][i].set(x * side, y, z).applyQuaternion(head.quaternion))
  }
  const ROOM = 0.55
  function clearEyes(leg: Leg, from: T.Vector3, to: T.Vector3, r0: number, r1: number) {
    line.subVectors(to, from)
    const size = line.lengthSq()
    for (let i = 0; i < EYES.length; i++) {
      const eye = eyeSpots[leg.side][i],
        t = clamp(spot.subVectors(eye, from).dot(line) / size, 0, 1),
        lack =
          lerp(r0, r1, t) * (1 + 0.16 * Math.sin(t * Math.PI)) +
          EYES[i][3] * RIMMED +
          ROOM -
          spot.copy(from).addScaledVector(line, t).distanceTo(eye)
      if (lack > 0) shove.addScaledVector(spot.sub(eye).normalize(), lack / Math.max(0.35, t))
    }
  }
  function clearHead(from: T.Vector3, to: T.Vector3, r0: number, r1: number) {
    for (const t of [0.42, 0.7, 1]) {
      spot.lerpVectors(from, to, t).applyQuaternion(unturned)
      const lack = lerp(r0, r1, t) * 1.1 + ROOM - headDistance(spot)
      if (lack > 0) shove.addScaledVector(q.copy(spot).setZ(0).normalize().applyQuaternion(head.quaternion), lack / t)
    }
  }
  const near1 = new V(),
    other = new V()
  function clearNeighbour(leg: Leg, hip: T.Vector3, knee: T.Vector3, ankle: T.Vector3, front: Leg) {
    for (let k = 0; k < 6; k++) {
      const thigh = k < 3,
        t = thigh ? 0.5 + k * 0.25 : (k - 2) * 0.22,
        part = leg.parts[thigh ? 0 : 1]
      near1.lerpVectors(thigh ? hip : knee, thigh ? knee : ankle, t)
      for (let i = 0; i < 2; i++) {
        const from = i ? front.knee : front.root,
          to = i ? front.ankle : front.knee,
          p = front.parts[i]
        line.subVectors(to, from)
        const u = clamp(spot.subVectors(near1, from).dot(line) / line.lengthSq(), 0, 1)
        other.copy(from).addScaledVector(line, u)
        const lack = lerp(part.r0, part.r1, t) * 1.16 + lerp(p.r0, p.r1, u) * 1.16 + 0.3 - near1.distanceTo(other)
        if (lack > 0)
          shove.addScaledVector(spot.subVectors(near1, other).normalize(), (lack * 0.9) / (thigh ? t : 1 - t))
      }
    }
  }
  function solve(leg: Leg, foot: T.Vector3, straight = 0, lift = 0, hanging = 0) {
    const [a, b, c] = leg.bone,
      hip = leg.root.copy(leg.hip).applyQuaternion(head.quaternion)
    out.set(foot.x - hip.x, 0, foot.z - hip.z)
    if (out.lengthSq() < 0.5) out.set(leg.side, 0, 0)
    const away = out.length(),
      lean = Math.max(-0.43 * c, Math.min(6.6 - away, 0.75 * c))
    out.normalize()
    ankle
      .copy(foot)
      .addScaledVector(up, Math.sqrt(c * c - lean * lean))
      .addScaledVector(out, lean)
    if (straight > 0)
      ankle.lerp(
        mid
          .subVectors(hip, foot)
          .setLength(c)
          .add(foot)
          .addScaledVector(up, c * 0.12),
        straight,
      )
    if (hanging) {
      q.set(leg.side * 0.8, 0.84, clamp((hip.z - foot.z) * 0.14, -1, 1)).setLength(c)
      ankle.sub(foot).lerp(q, hanging).setLength(c).add(foot)
      if (ankle.distanceTo(hip) > a + b - 0.05) {
        let k = 0
        mid.subVectors(hip, foot).setLength(c)
        X.subVectors(ankle, foot)
        for (let i = 2; i < 64; i *= 2) {
          ankle
            .lerpVectors(X, mid, k + 1 / i)
            .setLength(c)
            .add(foot)
          if (ankle.distanceTo(hip) > a + b - 0.05) k += 1 / i
        }
        ankle
          .lerpVectors(X, mid, k + 1 / 32)
          .setLength(c)
          .add(foot)
      }
    }
    mid.subVectors(ankle, hip)
    const reach = clamp(mid.length(), 0.8, a + b - 0.02)
    mid.normalize()
    ankle.copy(hip).addScaledVector(mid, reach)
    const along = (a * a - b * b + reach * reach) / (2 * reach),
      high = Math.sqrt(Math.max(0, a * a - along * along))
    middle.copy(hip).addScaledVector(mid, along)
    bend.copy(leg.pole).lerp(up, lift).normalize()
    if (hanging) bend.lerp(q.set(leg.side, -0.25, 0), hanging)
    bend.addScaledVector(mid, -bend.dot(mid)).normalize()
    knee.copy(middle).addScaledVector(bend, high)
    for (let i = 0; i < 12; i++) {
      shove.set(0, 0, 0)
      clearEyes(leg, hip, knee, leg.parts[0].r0, leg.parts[0].r1)
      clearEyes(leg, ankle, knee, leg.parts[1].r1, leg.parts[1].r0)
      if (i < 8) clearHead(hip, knee, leg.parts[0].r0, leg.parts[0].r1)
      if (leg.row && i < 8) clearNeighbour(leg, hip, knee, ankle, legs[legs.indexOf(leg) - 2])
      if (shove.lengthSq() < 1e-6) break
      knee.add(shove)
      bend.subVectors(knee, middle)
      bend.addScaledVector(mid, -bend.dot(mid)).normalize()
      knee.copy(middle).addScaledVector(bend, high)
    }
    leg.knee.copy(knee)
    leg.ankle.copy(ankle)
    across.crossVectors(bend, mid).normalize()
    aim(leg.bones[0], hip, knee, across)
    aim(leg.bones[1], knee, ankle, across)
    aim(leg.bones[2], ankle, foot, across)
  }

  const inverse = new T.Matrix4(),
    pace = new V(),
    want = new V(),
    hit = new V(),
    sway = new V(),
    swayV = new V(),
    pose = new V(),
    weight = new V(),
    gait = createGait(legs),
    stride = createStride(legs)
  const ghost = {at: new V(), p: new V(), q: new T.Quaternion(), s: new V(), h: new T.Quaternion(), r: new V()},
    state = {
      dead: 0,
      risen: 0,
      blow: 0,
      late: false,
      air: 0,
      clock: 0,
      wave: 0,
      clean: 0,
      tailLift: 0,
      threat: 0,
      hurt: 0,
      armed: true,
      hit: 9,
      pull: 0,
      shake: 0,
      beaten: 0,
      down: 0,
      haste: 0,
      turn: 0,
      still: 0,
      silk: 0,
      vel: new V(),
      jolt: new V(),
      lag: new V(),
      lagV: new V(),
    }
  const limbs = [new V(), new V(), new V(), new V()],
    heart = new V()
  function passes(leg: Leg, open: Sightline) {
    ;[leg.root, leg.knee, leg.ankle].forEach((p, i) =>
      limbs[i].copy(p).add(body.position).applyMatrix4(root.matrixWorld),
    )
    limbs[3].copy(hit).add(body.position).applyMatrix4(root.matrixWorld).lerp(limbs[2], 0.12)
    heart.setFromMatrixPosition(root.matrixWorld)
    return open(heart, limbs[1]) && open(limbs[1], limbs[2]) && open(limbs[2], limbs[3])
  }
  function update(
    dt: number,
    {
      grounded,
      velocity,
      surface,
      open,
      wave = 0,
      near = 0,
      flight = 0,
      push = 0,
      squash = 0,
      since = 0,
      climb = 0,
      riding = null,
      curl = 0,
      reach = 0,
      twitch = 0,
      clean = 0,
      crouch = 0,
      ready = 0,
      hold = 0,
      threat = 0,
      hurt = 0,
      beaten = 0,
      feel = null,
      lookYaw = 0,
      lookPitch = 0,
      sparing = false,
      backStep = 0,
      carry = null,
      roam = false,
    }: Pose,
  ) {
    state.clock += dt
    const time = state.clock
    if (squash > 0) return collapse(dt, surface, since)
    if (state.dead) {
      state.dead = 0
      state.risen = 1
      ghost.at.copy(head.position)
      ghost.q.copy(tail.quaternion)
      ghost.p.copy(tail.position)
      ghost.s.copy(tail.scale)
      ghost.h.copy(head.quaternion)
      ghost.r.copy(head.scale)
      for (const l of legs) grasp(l, (l.fallen ??= posed()), p => p, -RIDE)
    }
    fight(dt, grounded, threat, hurt, beaten)
    const {threat: rear, pull, shake} = state,
      lost = smoothstep(state.beaten, 0, 1),
      alive = 1 - lost,
      fold = Math.max(curl, pull * 0.5, lost)
    const back = state.risen
    let rise = 0
    if (back) {
      state.risen = Math.max(0, back - dt / 0.9)
      rise = state.risen
      crush.forEach(f => f(rise))
      head.position.set(0, 0, 0)
      head.scale.setScalar(1).lerp(ghost.r, rise)
      tail.position.set(0, 0, -1)
    }
    root.updateWorldMatrix(true, false)
    inverse.copy(root.matrixWorld).invert()
    const silk = riding?.line && !state.beaten ? riding : null
    if (silk) {
      grounded = false
      if (!gait.live && riding!.flying) {
        gait.step(0, silk, root.matrixWorld, inverse, surface, body.position)
        gait.grab()
      }
    } else if (gait.live) {
      gait.stop()
      if (grounded) state.air = 0
    }
    const v = pace
      .copy(velocity)
      .transformDirection(inverse)
      .multiplyScalar(velocity.length() * 1000)
    const speed = v.length()
    pose.set(clamp(-v.x * 0.0016, -0.5, 0.5), 0, clamp(-v.z * 0.0016, -0.6, 0.6))
    swayV.addScaledVector(pose.sub(sway), dt * 260).multiplyScalar(Math.exp(-dt * 15))
    sway.addScaledVector(swayV, dt)
    const bob = !grounded
      ? 0
      : roam
        ? stride.beat * 0.42 - 0.2 * state.haste
        : Math.sin(time * 46) * 0.1 * Math.min(1, speed / 90)
    const rock = Math.sin(time * 41) * shake
    state.haste += (Math.min(1, speed / 60) - state.haste) * (1 - Math.exp(-dt * 20))
    const lean = rear * (1 - state.haste * 0.8)
    body.position.set(
      sway.x + rock * 0.5 + Math.sin(time * 2.7) * 0.75 * lean + (roam ? stride.lean * 0.22 : 0),
      bob +
        Math.sin(time * 2.1) * 0.06 * alive +
        rear * 1.5 +
        lost * 0.45 -
        pull * 0.3 -
        crouch * 1.5 -
        Math.max(curl, rise) * 1.35 +
        reach * 3.4,
      sway.z - crouch * 0.9 + reach * 4.2 + lean * 1.3 - pull * 0.6,
    )
    head.rotation.set(
      lookPitch * alive + pull * 0.06,
      lookYaw * alive + Math.sin(time * 41 + 0.7) * shake * 0.05,
      rock * 0.09,
    )
    state.silk += ((silk ? 1 : 0) - state.silk) * (1 - Math.exp(-dt * (silk ? 14 : 22)))
    if (state.silk < 1e-4) state.silk = 0
    const held = state.silk
    if (held) {
      weight
        .copy(velocity)
        .sub(state.vel)
        .divideScalar(Math.max(dt, 1 / 240))
        .clampLength(0, 14)
      state.vel.copy(velocity)
      state.jolt.lerp(weight, 1 - Math.exp(-dt * 30))
      weight
        .set(0, -1, 0)
        .addScaledVector(state.jolt, -0.075)
        .transformDirection(inverse)
        .multiplyScalar(silk ? 1 : 0)
      q.set(clamp(weight.y, -0.35, 1) * 0.34, -weight.x * 0.3, 0)
      for (let left = dt; left > 1e-6;) {
        const h = Math.min(left, 0.008)
        left -= h
        state.lagV.addScaledVector(pose.subVectors(q, state.lag), 330 * h).multiplyScalar(Math.exp(-2 * 0.3 * 18.2 * h))
        state.lag.addScaledVector(state.lagV, h)
      }
      const surge = gait.pull * held,
        charge = silk?.charge || 0,
        zip = silk?.zip || 0
      body.position.y += (0.55 * clamp(weight.y, 0, 1) - 0.3 * surge) * held
      body.position.z += (0.5 * surge - 0.5 * charge) * held
      body.position.x += gait.tilt * 0.35 * held
      head.rotation.x += (-0.1 * weight.y * (1 - charge) + 0.03 * surge + 0.06 * zip) * held
      head.rotation.z -= gait.tilt * 0.05 * held
    } else {
      state.lag.set(0, 0, 0)
      state.lagV.set(0, 0, 0)
      state.jolt.set(0, 0, 0)
      state.vel.copy(velocity)
    }
    state.tailLift +=
      ((grounded ? 0.02 - ready * 0.3 + (1 - ready) * crouch * 0.2 : 0.06 * (1 - held)) - state.tailLift) *
      (1 - Math.exp(-dt * (grounded || held ? 14 : 60)))
    tail.rotation.set(
      state.tailLift +
        state.lag.x +
        Math.sin(time * 1.7) * 0.018 +
        sway.z * 0.22 * (1 - held) +
        bob * 0.2 -
        rear * 0.1 +
        pull * 0.2,
      state.lag.y - sway.x * 0.35 * (1 - held) - Math.sin(time * 41 - 1) * shake * 0.13,
      0,
    )
    const breathe = 1 + Math.sin(time * 2.1) * 0.008 * alive
    tail.scale.set(breathe, breathe, 1)
    if (rise) {
      head.position.lerp(q.copy(ghost.at).sub(body.position), rise)
      head.quaternion.slerp(ghost.h, rise)
      tail.quaternion.slerp(ghost.q, rise)
      tail.scale.lerp(ghost.s, rise)
      tail.position.lerp(q.copy(ghost.p).sub(body.position), rise)
    }
    wind.value.set(-v.x, -v.y, -v.z).multiplyScalar(0.0011).clampLength(0, 0.9)
    puff.value += (Math.max(wave > 0.5 ? 0.12 : 0, rear * 0.16) - puff.value) * Math.min(1, dt * 6)

    const lead = clamp(speed / 170, 0, 1)
    let still = sparing
    if (state.beaten)
      for (const l of legs) {
        l.foot.lerp(l.rest, 1 - Math.exp(-dt * 12))
        l.planted.copy(l.foot).applyMatrix4(root.matrixWorld)
        l.step = 1
        l.lift = 0
        l.straight *= Math.exp(-dt * 24)
      }
    else if (grounded && roam) {
      stride.step({
        dt,
        pace: v.multiplyScalar(0.001 / root.scale.x),
        matrix: root.matrixWorld,
        inverse,
        surface,
        ready,
        push: !!push,
        landed: state.air > 0.5,
        sparing,
      })
      for (const l of legs)
        l.straight =
          push && l.row > 1
            ? Math.min(0.85, l.straight + dt * 60)
            : Math.max(l.row > 1 ? reach * 0.85 : 0, stride.stretch(l), l.straight * Math.exp(-dt * 24))
    } else if (grounded) {
      const span = lerp(2.4, 3.9, lead),
        swing = lerp(0.11, 0.036, lead),
        stride = Math.min(5.4, Math.max(span, speed * swing) / 2),
        behind = [0, 0]
      let busy = false
      for (const l of legs) {
        want.copy(l.rest)
        if (l.row > 1) want.z *= 1 - ready * 0.25
        want
          .add(q.set(v.x, 0, v.z).setLength(speed > 1 ? stride * Math.min(1, speed / 20) : 0))
          .applyMatrix4(root.matrixWorld)
        if (backStep || !sparing || state.air > 0.5 || l.want.distanceToSquared(want) > 1e-14) {
          still = false
          l.want.copy(want)
          l.bare = surface(want, l.ideal) === false
          if (backStep) {
            q.set(l.side * 4.3, -RIDE - 1.4, l.rest.z * 0.64).applyMatrix4(root.matrixWorld)
            l.ideal.lerp(q, smoothstep(backStep, 0.04, 0.88))
            l.bare = false
            if (carry) {
              l.planted.add(carry)
              l.from.add(carry)
              l.to.add(carry)
            }
          }
        }
        if (state.air > 0.5) {
          l.planted.copy(l.ideal)
          l.step = 1
        }
        l.far = l.ideal.distanceTo(l.planted) * 1000
        if (l.step < 1) busy = true
        behind[l.group] = Math.max(behind[l.group], l.far)
      }
      const next = busy || push ? -1 : behind[0] >= behind[1] ? 0 : 1
      for (const l of legs) {
        if (
          !push &&
          l.step >= 1 &&
          ((l.group === next && behind[next] > span && l.far > span * 0.4) || l.far > 8.5 || (l.stuck && l.far > 0.6))
        ) {
          l.from.copy(l.planted)
          l.to.copy(l.ideal)
          l.step = 0
          l.time = swing
        }
        if (l.step < 1) {
          l.step = Math.min(1, l.step + dt / l.time)
          const t = l.step * l.step * (3 - 2 * l.step)
          if (l.ideal.distanceTo(l.to) < Math.max(4, speed * dt * 1.6) * 0.001) l.to.copy(l.ideal)
          l.planted.lerpVectors(l.from, l.to, t)
          l.lift = Math.sin(l.step * Math.PI) * lerp(1.5, 2.6, lead)
        } else l.lift = 0
        l.foot.copy(l.planted).applyMatrix4(inverse)
        l.foot.y += l.lift
        l.straight =
          push && l.row > 1
            ? Math.min(0.85, l.straight + dt * 60)
            : Math.max(l.row > 1 ? reach * 0.85 : 0, l.straight * Math.exp(-dt * 24))
      }
    }
    if (!roam || !grounded || state.beaten) stride.reset()
    if (silk) gait.step(dt, silk, root.matrixWorld, inverse, surface, body.position)
    state.air += ((grounded ? 0 : 1) - state.air) * (grounded ? 1 : 1 - Math.exp(-dt * 18))
    if (silk)
      for (const l of legs) {
        l.straight *= Math.exp(-dt * 24)
        if (silk.shoved && l.row < 2) {
          l.foot.lerp(want.fromArray(PUSH[l.row]).multiply(q.set(l.side, 1, 1)), smoothstep(silk.shoved, 0.15, 0.95))
          l.hook *= 1 - silk.shoved
        }
      }
    else if (!grounded && !state.beaten)
      for (const l of legs) {
        want
          .fromArray(PUSH[l.row])
          .lerp(q.fromArray(REACH[l.row]), smoothstep(flight, 0.05, 0.4))
          .lerp(q.fromArray(TOUCH[l.row]), near)
        want.x *= l.side
        if (climb) {
          const beat = time * 21 + ((l.row + (l.side > 0 ? 0 : 1)) % 2) * Math.PI + l.row * 0.5,
            grip = l.row < 2
          want.lerp(
            grip
              ? q.set(
                  l.side * (l.row ? 8.6 : 5.6),
                  -4.6 + Math.cos(beat) * 1.1,
                  (l.row ? 8.6 : 14) + Math.sin(beat) * (l.row ? 1.8 : 2.4),
                )
              : q.set(l.side * 11.6, -3, l.row > 2 ? -10.5 : -3.5),
            climb,
          )
        }
        if (feel && l.row < 2) {
          q.copy(feel.at).applyMatrix4(inverse)
          q.x += l.side * (l.row ? 1.6 : 0.5)
          q.z += l.row ? -4 : 2
          q.sub(l.hip).clampLength(0, 13.4).add(l.hip)
          want.lerp(q, feel.k * (l.row ? 0.8 : 1))
        }
        l.hook *= Math.exp(-dt * 30)
        l.straight += ((l.row > 1 ? 0.95 : 0.7) * (1 - near * 0.8) - l.straight) * (1 - Math.exp(-dt * 110))
        l.foot.lerp(want, 1 - Math.exp(-dt * 150))
        l.planted.copy(l.foot).applyMatrix4(root.matrixWorld)
        l.step = 1
      }
    state.wave += (wave - state.wave) * (1 - Math.exp(-dt * 7))
    state.turn++
    state.still = still && open ? state.still + 1 : 0
    placeEyes()
    for (const l of legs) {
      const raised = l.row ? 0 : Math.max(state.wave, rear)
      hit.copy(l.foot)
      if (grounded && !lost) hit.sub(l.rest).clampLength(0, 7.5).add(l.rest)
      if (l.row === 0 && state.wave > 0.01) {
        q.set(l.side * (12.4 + Math.sin(time * 7 + l.side) * 1.3), 7.2 + Math.sin(time * 7 + l.side * 0.6) * 1.7, 9.4)
        hit.lerp(q, state.wave)
      }
      if (l.row === 0 && rear > 0.001)
        hit.lerp(
          q.set(
            l.side * (11.9 + Math.sin(time * 2.7 + l.side) * 0.5),
            10.2 + Math.sin(time * 3.4 + l.side * 0.8) * 0.6,
            10.4,
          ),
          rear,
        )
      if (l.row === 0 && ready > 0.01) hit.lerp(q.set(l.side * 7.6, -1.6, 14), ready * 0.75)
      const hook = l.hook,
        wide = l.side * Math.max(l.side * hit.x, l.row ? 6.2 : 5.2)
      if (grounded && hook) l.hook = hook > 0.001 ? hook * Math.exp(-dt * 26) : 0
      hit.x = lerp(wide, hit.x, Math.max(hook, backStep))
      if (l.row < 3) hit.y = Math.min(hit.y, lerp(1.5, 12, raised) + Math.max(0, l.side * hit.x - 8))
      hit.sub(body.position)
      const straight = Math.max(l.straight, raised * 0.8) * (1 - hook),
        lift = raised * 0.7 * (1 - hook)
      solve(l, hit, straight, lift, hook)
      if (!grounded || lost || !open) l.stuck = false
      else if (!sparing || (state.still > 8 ? legs[state.turn % 8] === l : l.group === state.turn % 2))
        l.stuck = !passes(l, open)
      l.tuck +=
        ((l.stuck ? 1 : grounded && !lost && l.bare ? 0.7 * (l.row ? 1 : 1 - rear) : 0) - l.tuck) *
        (1 - Math.exp(-dt * (l.stuck ? 34 : 12)))
      if (l.tuck * (1 - hook) > 0.01) {
        q.set(l.rest.x * 0.72, -RIDE + 1.5, l.rest.z * 0.72).sub(body.position)
        hit.lerp(q, l.tuck * (1 - hook))
        solve(l, hit, straight, lift, hook)
      }
      if (rise) drain(l, rise, 0, l.fallen)
      else if (fold > 0.001) drain(l, fold, Math.max(twitch, throes(state.down)))
    }
    state.clean += (clean - state.clean) * (1 - Math.exp(-dt * 6))
    palps.forEach(({side, bones}) => {
      const tap =
        Math.sin(time * (wave > 0.5 ? 11 : 5.4) + side * 1.3) * (wave > 0.5 ? 0.75 : 0.32 + lead * 0.2) * alive
      ankle.set(2.55 * side, -2.3, 6.7)
      knee.set(2.72 * side, -2 + tap * 0.5, 8.75)
      mid.set((2 - hold * 0.7) * side, -3.1 + tap * (1 - hold * 0.7), 9.7 + hold * 0.9)
      if (state.clean > 0.001) {
        const s = 0.5 + 0.5 * Math.sin(time * 9 + side * 1.2)
        knee.lerp(q.set(2.72 * side, -1.75, 8.72), state.clean)
        mid.lerp(q.set(lerp(1.75, 2.1, s) * side, lerp(-2.6, 0.1, s), lerp(10.2, 10.5, s)), state.clean)
      }
      across.set(side, 0, 0)
      aim(bones[0], ankle, knee, across)
      aim(bones[1], knee, mid, across)
    })
    last.copy(root.matrixWorld)
  }
  function fight(dt: number, grounded: boolean, threat: number, hurt: number, beaten: number) {
    if (hurt > 0.3 && (state.armed || hurt > state.hurt + 0.3)) {
      state.hit = 0
      state.armed = false
    } else if (hurt < 0.1) state.armed = true
    state.hurt = hurt
    state.hit = Math.min(9, state.hit + dt)
    const t = state.hit,
      soft = 1 - Math.exp(-dt * 40),
      calm = beaten > 0 ? 0 : 1
    state.pull += ((1 - smoothstep(t, 0.15, 0.4)) * calm - state.pull) * soft
    state.shake += (smoothstep(t, 0.28, 0.42) * (1 - smoothstep(t, 0.6, 1)) * calm - state.shake) * soft
    if (state.pull < 1e-4) state.pull = 0
    if (state.shake < 1e-4) state.shake = 0
    state.threat +=
      (threat * calm * (grounded ? (1 - state.pull) * (1 - Math.min(1, state.beaten * 4)) : 0) - state.threat) *
      (1 - Math.exp(-dt * (grounded && calm ? 11 : 24)))
    if (state.threat < 1e-4) state.threat = 0
    state.beaten += clamp(beaten - state.beaten, -dt / 0.45, (dt / 0.7) * (1 - Math.min(1, state.threat * 4)))
    state.down = beaten > 0 ? state.down + dt : 0
  }
  const throes = (t: number) =>
    smoothstep(t, 0.95, 1.05) * (1 - smoothstep(t, 1.25, 1.4)) * 1.2 +
    smoothstep(t, 1.95, 2.02) * (1 - smoothstep(t, 2.15, 2.3)) * 0.7
  function calm() {
    Object.assign(state, {threat: 0, hurt: 0, armed: true, hit: 9, pull: 0, shake: 0, beaten: 0, down: 0})
  }
  const crush = (tail.children as T.Mesh[]).map(crushable),
    last = new T.Matrix4(),
    turn = new T.Quaternion(),
    size = new V(),
    under = new V(),
    flatTo = {p: new V(), q: new T.Quaternion(), s: new V(), e: new T.Euler()}
  const held = {
      head: {p: new V(), q: new T.Quaternion(), s: new V()},
      tail: {p: new V(), q: new T.Quaternion(), s: new V()},
    },
    now = posed(),
    lying = posed(),
    curled = posed()
  function grasp(l: Leg, h: LegPose, at: (p: T.Vector3) => T.Vector3, low: number) {
    const [thigh, shin, tip] = l.bones
    at(ankle.setFromMatrixPosition(tip.matrix))
    at(knee.setFromMatrixPosition(shin.matrix))
    at(h.foot.set(0, l.bone[2], 0).applyMatrix4(tip.matrix))
    at(mid.setFromMatrixPosition(thigh.matrix))
    h.shin.subVectors(ankle, h.foot).normalize()
    h.pole.subVectors(knee, mid.add(ankle).multiplyScalar(0.5)).normalize()
    h.foot.y = Math.max(0, h.foot.y - low - l.parts[2].r1)
  }
  function drain(l: Leg, k: number, twitch: number, fallen?: LegPose) {
    const low = -RIDE - body.position.y
    grasp(l, now, p => p, low)
    if (fallen) l.root.add(head.position)
    folded(l, l.root, low, curled, FILLED[l.row])
    if (twitch) {
      const beat =
        Math.sin(state.clock * 31 + l.row * 2.1 + l.side) * Math.sin(state.clock * 13.7 + l.row * 1.3 - l.side)
      k -= Math.max(0, beat) * twitch * 0.22
    }
    if (fallen && k > 0.5) mix(curled, fallen, smoothstep(k, 0.5, 1), lying)
    else mix(now, curled, smoothstep(fallen ? k * 2 : k, 0, 1), lying)
    bendTo(l, l.root, lying, low, l.knee, l.ankle, spot)
    const p = [l.root, l.knee, l.ankle, spot]
    l.bones.forEach((b, i) => {
      across.setFromMatrixColumn(b.matrix, 0)
      aim(b, p[i], p[i + 1], across)
    })
  }
  function freeze() {
    root.updateMatrixWorld(true)
    const move = inverse.copy(root.matrixWorld).invert().multiply(last)
    under.setFromMatrixPosition(move)
    if (!(under.length() < 80)) move.identity()
    turn.setFromRotationMatrix(basis.extractRotation(move))
    for (const [part, to] of [
      [head, held.head],
      [tail, held.tail],
    ] as const) {
      to.p.copy(part.position).add(body.position).applyMatrix4(move)
      to.q.copy(turn).multiply(part.quaternion)
      to.s.copy(part.scale)
    }
    for (const l of legs) {
      grasp(l, (l.held ??= posed()), p => p.add(body.position).applyMatrix4(move), -RIDE)
      l.low = null
      l.across ??= l.bones.map(() => new V())
      l.bones.forEach((b, i) => l.across![i].setFromMatrixColumn(b.matrix, 0).applyQuaternion(turn))
    }
    for (const p of palps) {
      p.held ??= [new V(), new V(), new V()]
      p.bones.forEach((b, i) => p.held![i].setFromMatrixPosition(b.matrix))
      p.held[2].set(0, p.parts[1].len, 0).applyMatrix4(p.bones[1].matrix)
    }
  }
  const settle = (
    part: T.Group,
    from: Held,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    sx: number,
    sy: number,
    sz: number,
    k: number,
  ) => {
    part.position.copy(from.p).lerp(flatTo.p.set(x, y, z), k)
    part.quaternion.copy(from.q).slerp(flatTo.q.setFromEuler(flatTo.e.set(rx, ry, rz)), k)
    part.scale.copy(from.s).lerp(flatTo.s.set(sx, sy, sz), k)
  }
  function ground(surface: Surface, x: number, z: number) {
    under.set(x, -RIDE, z).applyMatrix4(root.matrixWorld)
    if (surface(under, size) === false) return 0
    return clamp(size.applyMatrix4(inverse).y + RIDE, -4, 4)
  }
  function collapse(dt: number, surface: Surface, since: number) {
    if (!state.dead) {
      freeze()
      calm()
      state.blow = 0
      state.late = since > 1
      if (state.late) state.dead = 9
    }
    const time = (state.dead += dt),
      floor = -RIDE,
      hit = state.late ? smoothstep((state.blow += dt), 0, 0.6) : 1 - (1 - Math.min(1, time / BLOW)) ** 3,
      slump = smoothstep(time, LIFTED, LIFTED + 3)
    root.updateMatrixWorld(true)
    inverse.copy(root.matrixWorld).invert()
    crush.forEach(f => f(hit))
    body.position.set(0, 0, 0)
    wind.value.set(0, 0, 0)
    puff.value = lerp(puff.value, -0.42, hit)
    settle(
      head,
      held.head,
      0.35,
      floor + 3.15 + slump * 1.15,
      -0.2,
      0.1 - slump * 0.04,
      0.17,
      -0.12 - slump * 0.16,
      1.07,
      0.77,
      1.03,
      hit,
    )
    settle(
      tail,
      held.tail,
      -0.25,
      floor + 0.74 + slump * 0.1,
      -1.15,
      -0.02 + slump * 0.05,
      0.3,
      0.035 - slump * 0.06,
      1 + slump * 0.05,
      1 - slump * 0.13,
      1 + slump * 0.03,
      hit,
    )
    head.updateMatrix()
    for (const l of legs) {
      const k = folding(l, time)
      l.root.copy(l.hip).applyMatrix4(head.matrix)
      flattened(l, l.root, lying)
      if (state.late) mix(l.held!, folded(l, l.root, floor, curled), hit, now)
      else if (k > 0) mix(lying, folded(l, l.root, floor, curled), k, now)
      else mix(l.held!, lying, hit, now)
      const deep = ground(surface, now.foot.x, now.foot.z)
      l.low = l.low === null ? deep : l.low! + clamp(deep - l.low!, -dt * 12, dt * 12)
      bendTo(l, l.root, now, floor + l.low, l.knee, l.ankle, l.foot)
      const p = [l.root, l.knee, l.ankle, l.foot]
      l.bones.forEach((b, i) => {
        roll(across, p[i], p[i + 1], l, i)
        aim(b, p[i], p[i + 1], across)
      })
    }
    palps.forEach(({side, bones, held}) => {
      ankle.copy(held![0]).lerp(q.set(2.55 * side, -2.3, 6.7), hit)
      knee.copy(held![1]).lerp(q.set((side > 0 ? 3 : 2.75) * side, -2.75, 8.6), hit)
      mid.copy(held![2]).lerp(q.set((side > 0 ? 3.3 : 2.1) * side, -3.3, 10.1), hit)
      across.set(side, 0, 0)
      aim(bones[0], ankle, knee, across)
      aim(bones[1], knee, mid, across)
    })
  }
  function roll(to: T.Vector3, from: T.Vector3, end: T.Vector3, l: Leg, i: number) {
    const x = l.across![i]
    line.subVectors(end, from).normalize()
    x.addScaledVector(line, -x.dot(line))
    if (x.lengthSq() < 1e-4) x.set(0, 0, l.side).addScaledVector(line, -l.side * line.z)
    to.copy(x.normalize())
  }
  function whole() {
    calm()
    state.dead = state.risen = 0
    crush.forEach(f => f(0))
    head.position.set(0, 0, 0)
    head.scale.setScalar(1)
    tail.position.set(0, 0, -1)
  }
  function plant(surface: Surface) {
    root.updateMatrixWorld(true)
    stride.reset()
    for (const l of legs) {
      want.copy(l.rest).applyMatrix4(root.matrixWorld)
      surface(want, l.planted)
      l.step = 1
      l.foot.copy(l.rest)
    }
  }
  const solid: Solid[] = [
    {on: head, a: new V(0, 0.2, 2.4), b: new V(0, 0.2, 5.4), r: 5.6},
    {on: tail, a: new V(0, 0.5, -4), b: new V(0, 0.5, -9), r: 6.2},
    ...[...palps, ...legs].flatMap(l =>
      l.bones.map((on, i) => ({
        on,
        a: new V(),
        b: new V(0, l.parts[i].len, 0),
        r: Math.max(l.parts[i].r0, l.parts[i].r1) * 1.16 + 0.75,
      })),
    ),
  ]
  const gear = new T.Vector4()
  tail.userData.gear = gear
  return {
    root,
    body,
    head,
    tail,
    gear,
    solid,
    jaws,
    palps,
    eyeballs: EYES.map(([x, y, z, r]): [x: number, y: number, z: number, r: number] => [x, y, z, r * RIMMED]),
    eyes: eyeMat,
    legs,
    gait,
    stride,
    update,
    plant,
    whole,
    calm,
    hide,
    jaw: jawMat,
    pale,
    spinneret: new V(0, 0.3, -12),
  }
}

export type Spider = ReturnType<typeof createSpider>

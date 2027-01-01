import * as T from 'three'
import {lit} from './light.ts'
import type {Leg, Surface} from './spider.ts'

type Pair = [x: number, z: number]
interface Fold {
  ankle: Pair
  tip: Pair
  knee: [right: Pair, left: Pair]
  round: number
}
type Fall = [wait: number, long: number, far: number, way: number]
export interface LegPose {
  foot: T.Vector3
  shin: T.Vector3
  pole: T.Vector3
  round?: number
}
type Shape = [at: T.TypedArray, up: T.TypedArray]
const V = T.Vector3,
  {clamp, lerp, smoothstep} = T.MathUtils

const wave = (x: number, z: number) =>
  Math.sin(x * 1.9 + 1.3 * Math.sin(z * 1.1)) * 0.5 +
  Math.sin(z * 2.3 + x * 0.8 + 2) * 0.35 +
  Math.sin(x * 4.1 - z * 3.3) * 0.15
export function sunk(p: T.Vector3, out: T.Vector3) {
  const y = p.y - 0.5,
    top = smoothstep(y, -0.6, 1.6),
    side = 1 - Math.abs(y) / 3.7,
    ox = p.x * (1.2 + 0.3 * side) + 0.4 * wave(p.z * 0.7, 1),
    oz = -6.6 + (p.z + 6.6) * (1.05 + 0.16 * side)
  const bar = Math.exp(-(((ox * 0.82 + oz * 0.57 + 4.6) / 1.05) ** 2))
  return out.set(ox, 0.5 + (y > 0 ? y * 0.4 : y * 0.3) - top * (0.3 * (wave(ox, oz) + 0.5) + 0.85 * bar), oz)
}
export function crushable(mesh: T.Mesh) {
  const g = mesh.geometry,
    hair = !!g.attributes.root,
    names = hair ? ['root', 'normalDir'] : ['position', 'normal']
  let [at, up] = names.map(k => g.attributes[k])
  let whole: Shape,
    crushed: Shape | undefined,
    now = 0
  function make() {
    if (g.userData.shared) [at, up] = names.map(k => g.setAttribute(k, g.attributes[k].clone()).attributes[k])
    const p = new V(),
      n = new V(),
      a = new V(),
      b = new V(),
      o = new V(),
      q = new V(),
      u = new V(),
      w = new V(),
      h = 0.05,
      pos = at.array.slice(),
      nor = up.array.slice()
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i)
      n.fromBufferAttribute(up, i).normalize()
      a.set(n.z, 0, -n.x)
      if (a.lengthSq() < 0.01) a.set(1, 0, 0)
      a.normalize()
      b.crossVectors(n, a)
      sunk(p, o)
      sunk(q.copy(p).addScaledVector(a, h), u).sub(o)
      sunk(q.copy(p).addScaledVector(b, h), w).sub(o)
      u.cross(w).normalize()
      if (u.lengthSq() < 0.5) u.copy(n)
      o.toArray(pos, i * 3)
      u.toArray(nor, i * 3)
    }
    whole = [at.array.slice(), up.array.slice()]
    crushed = [pos, nor]
  }
  return (k: number) => {
    if (k === now) return
    now = k
    if (k && !crushed) make()
    ;[at, up].forEach((to, n) => {
      const a = whole[n],
        b = crushed![n],
        {array} = to
      if (k === 0 || k === 1) array.set(k ? b : a)
      else for (let i = 0; i < array.length; i++) array[i] = a[i] + (b[i] - a[i]) * k
      to.needsUpdate = true
    })
  }
}

const FOLDED: Fold[] = [
  {
    ankle: [4.53, 11.8],
    tip: [2.81, 10.3],
    knee: [
      [1.73, 0.86],
      [0.15, 0.02],
    ],
    round: 1.1,
  },
  {
    ankle: [6.47, 5.62],
    tip: [2.81, 5.99],
    knee: [
      [2.83, -0.77],
      [1.43, 0.15],
    ],
    round: 1.48,
  },
  {
    ankle: [6.17, 0.87],
    tip: [2.56, 1.63],
    knee: [
      [-0.07, -1.11],
      [0.67, -0.77],
    ],
    round: 0.32,
  },
  {
    ankle: [6.15, -1.03],
    tip: [2.62, -0.27],
    knee: [
      [-0.22, -2.26],
      [0.8, -0.77],
    ],
    round: -0.28,
  },
]
export const FILLED = [
  [1, 0.3, 0.6],
  [1.1, -0.1, 0.5],
  [0.8, -0.9, 0.2],
  [0.4, -1.2, 0.2],
].map(([out, turn, round], i): Fold => ({
  ...FOLDED[i],
  knee: [
    [out, turn],
    [out, turn],
  ],
  round,
}))
const FLAT = [45, 1, -16, -14]
const EACH: Record<string, Fall> = {
  '0 1': [0.5, 2.3, 1, -0.6],
  '0 -1': [0.05, 2, 0.97, -1],
  '1 1': [0.2, 2.4, 0.96, -0.5],
  '1 -1': [0.35, 2.1, 1, 0.4],
  '2 1': [0.15, 2.2, 1, -0.8],
  '2 -1': [0.55, 2.2, 0.95, 0.6],
  '3 1': [0, 2.5, 0.98, -0.8],
  '3 -1': [0.25, 2.3, 1, 1],
}
export const BLOW = 0.07,
  LIFTED = 0.8
const soft = (x: number) => {
  x = clamp(x, 0, 1)
  return x * x * x * (x * (x * 6 - 15) + 10)
}
export const folding = (leg: Pick<Leg, 'row' | 'side'>, time: number) => {
  const [wait, long, far] = EACH[`${leg.row} ${leg.side}`]
  return far * soft((time - LIFTED - wait) / long)
}

const mid = new V(),
  UP = new V(0, 1, 0)
export const pose = (): LegPose => ({foot: new V(), shin: new V(), pole: new V()})
export function mix(a: LegPose, b: LegPose, k: number, to: LegPose) {
  const over = Math.max(0, -a.shin.dot(b.shin)) * 4 * k * (1 - k)
  to.foot.lerpVectors(a.foot, b.foot, k)
  to.shin.lerpVectors(a.shin, b.shin, k).addScaledVector(UP, over).normalize()
  to.pole.lerpVectors(a.pole, b.pole, k)
  to.pole.x += Math.sign(b.pole.x) * (b.round || 0) * 4 * k * (1 - k)
  to.pole.normalize()
  return to
}
export function flattened(leg: Pick<Leg, 'row' | 'side' | 'bone'>, hip: T.Vector3, to: LegPose) {
  const yaw = (FLAT[leg.row] * Math.PI) / 180,
    x = Math.cos(yaw) * leg.side,
    z = Math.sin(yaw),
    far = (leg.bone[0] + leg.bone[1] + leg.bone[2]) * 0.9,
    way = EACH[`${leg.row} ${leg.side}`][3]
  to.foot.set(hip.x + x * far, 0, hip.z + z * far)
  to.shin.set(-x, 0.12, -z).normalize()
  to.pole.set(-z * way, 0.5, x * way).normalize()
  return to
}
export function folded(leg: Pick<Leg, 'row' | 'side'>, hip: T.Vector3, low: number, to: LegPose, other?: Fold) {
  const {
      ankle: [ax, az],
      tip: [x, z],
      knee,
      round,
    } = other || FOLDED[leg.row],
    [out, turn] = knee[leg.side > 0 ? 0 : 1]
  to.foot.set(x * leg.side, Math.max(0, hip.y - low - 3.1), z)
  to.shin.set((ax - x) * leg.side, 0.7, az - z).normalize()
  to.pole.set(out * leg.side, 1, turn).normalize()
  to.round = round
  return to
}
export function bendTo(
  leg: Pick<Leg, 'bone' | 'parts'>,
  hip: T.Vector3,
  at: LegPose,
  low: number,
  knee: T.Vector3,
  ankle: T.Vector3,
  foot: T.Vector3,
) {
  const [a, b, c] = leg.bone,
    {r0, r1} = leg.parts[2]
  foot.copy(at.foot)
  foot.y = Math.max(low + r1, low + r1 + at.foot.y)
  ankle.copy(foot).addScaledVector(at.shin, c)
  ankle.y = Math.max(ankle.y, low + r0 * 1.1)
  for (let i = 0; i < 3; i++) {
    mid.subVectors(ankle, hip)
    const reach = clamp(mid.length(), Math.abs(a - b) + 1.5, a + b - 0.02)
    ankle.copy(hip).addScaledVector(mid.normalize(), reach)
    ankle.y = Math.max(ankle.y, low + r0 * 1.1)
  }
  mid.subVectors(ankle, hip)
  const reach = Math.min(mid.length(), a + b - 0.001),
    along = (a * a - b * b + reach * reach) / (2 * reach),
    high = Math.sqrt(Math.max(0, a * a - along * along))
  mid.normalize()
  knee
    .copy(at.pole)
    .addScaledVector(mid, -at.pole.dot(mid))
    .normalize()
    .multiplyScalar(high)
    .add(hip)
    .addScaledVector(mid, along)
  const drop = clamp(foot.y - ankle.y, -c, c),
    flat = Math.hypot(foot.x - ankle.x, foot.z - ankle.z) || 1e-6,
    wide = Math.sqrt(c * c - drop * drop) / flat
  foot.set(ankle.x + (foot.x - ankle.x) * wide, ankle.y + drop, ankle.z + (foot.z - ankle.z) * wide)
}

const N = 30,
  HAIRS = 90
export function createRemains(scene: Pick<T.Object3D, 'add'>) {
  const g = new T.PlaneGeometry(2, 2, N, N),
    count = g.attributes.position.count,
    tint = new Float32Array(count * 4),
    reach = new Float32Array(count)
  g.setAttribute('color', new T.BufferAttribute(tint, 4))
  const wet = new T.Mesh(
    g,
    lit(
      new T.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.3,
        specularIntensity: 0.015,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    ),
  )
  wet.receiveShadow = true
  wet.frustumCulled = false
  wet.visible = false
  scene.add(wet)
  const strand = new T.PlaneGeometry(1, 1, 5, 1),
    p = strand.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + 0.5
    p.setXYZ(i, x - 0.5, p.getY(i) * (1 - x * 0.85) + 0.16 * x * x, 0.1 * Math.sin(x * 3.14))
  }
  strand.computeVertexNormals()
  const loose = new T.InstancedMesh(
    strand,
    lit(new T.MeshStandardMaterial({color: 0xffffff, roughness: 0.6, side: T.DoubleSide})),
    HAIRS,
  )
  loose.castShadow = false
  loose.receiveShadow = true
  loose.frustumCulled = false
  loose.visible = false
  scene.add(loose)
  const at = new V(),
    a = new V(),
    b = new V(),
    n = new V(),
    m = new T.Matrix4(),
    X = new V(),
    Y = new V(),
    c = new T.Color()
  let time = 9
  const colours = [0x070504, 0x140d09, 0x6b2408, 0xb89c78, 0xcfc0a6]
  function leave(where: T.Matrix4, surface: Surface, floor: number) {
    const put = (x: number, z: number, lift: number, out: T.Vector3) => {
      at.set(x, floor + 1, z).applyMatrix4(where)
      surface(at, out)
      n.subVectors(at, out).normalize()
      return out.addScaledVector(n, lift)
    }
    const pos = g.attributes.position,
      uv = g.attributes.uv
    for (let i = 0; i < count; i++) {
      const u = uv.getX(i) * 2 - 1,
        v = uv.getY(i) * 2 - 1,
        r = Math.hypot(u, v),
        t = Math.atan2(v, u)
      put(u * 14 + 1.5, -v * 13 - 7, 0.00012, a)
      pos.setXYZ(i, a.x, a.y, a.z)
      reach[i] = r / (0.62 + 0.13 * Math.sin(t * 2 + 0.6) + 0.09 * Math.sin(t * 5 + 2) + 0.05 * Math.sin(t * 9 + 1))
    }
    pos.needsUpdate = true
    g.computeVertexNormals()
    for (let i = 0; i < HAIRS; i++) {
      const t = Math.random() * 6.283,
        r = 5 + 13 * Math.pow(Math.random(), 1.6),
        x = Math.cos(t) * r,
        z = Math.sin(t) * r - 3,
        s = 0.5 + Math.random() * 1.1,
        w = Math.random() * 6.283
      put(x, z, 0.00006, a)
      X.set(Math.cos(w), 0, Math.sin(w)).transformDirection(where).addScaledVector(n, 0)
      X.addScaledVector(n, -X.dot(n)).normalize()
      Y.crossVectors(n, X)
      m.makeBasis(
        b.copy(X).multiplyScalar(s * 0.001),
        Y.clone().multiplyScalar(0.00007),
        n.clone().multiplyScalar(s * 0.001),
      ).setPosition(a)
      loose.setMatrixAt(i, m)
      loose.setColorAt(i, c.set(colours[Math.floor(Math.random() * colours.length)]))
    }
    loose.instanceMatrix.needsUpdate = loose.instanceColor!.needsUpdate = true
    wet.visible = loose.visible = true
    time = 0
    update(0)
  }
  function update(dt: number) {
    if (time > 3) return
    time += dt
    const far = lerp(0.35, 1, 1 - Math.exp(-time * 1.7)),
      col = g.attributes.color
    for (let i = 0; i < count; i++) {
      const k = 1 - smoothstep(reach[i], far * 0.8, far)
      col.setXYZW(i, 0.016, 0.006, 0.0025, k * 0.9)
    }
    col.needsUpdate = true
  }
  return {
    leave,
    update,
    show(on: boolean) {
      wet.visible = loose.visible = on
    },
  }
}

export type Remains = ReturnType<typeof createRemains>

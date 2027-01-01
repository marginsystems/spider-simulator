import * as T from 'three'
import {alloy, forge, TONES} from './alloy.ts'
import type {Forge} from './alloy.ts'
import type {Triple} from '../light.ts'
import type {Leg, Spider} from '../spider.ts'
import {SLEEVES, LAMPS, extends_, eased} from '../fit.ts'

const {steel, brass, dark, rubber, legs: paint} = TONES,
  {sin, cos, PI} = Math,
  {clamp, lerp} = T.MathUtils

type Look = {tone?: T.Color; rim?: number; kind?: number; lit?: boolean; cut?: number; lamp?: number}
type SleeveRing = [y: number, radius: number, look?: Look]
type Facet = [x: number, z: number, ridge: number]
type Walking = Pick<Spider, 'gear'> & {legs: Pick<Leg, 'row' | 'side' | 'bones' | 'bone' | 'parts'>[]}

const LONG = [4.8, 4.8, 4]

const HALF: Facet[] = [
  [0.055, -1, 0.12],
  [0.095, -1, 0.2],
  [0.4, -0.985, 1],
  [0.5, -0.89, 1],
  [0.9, -0.36, -1],
  [0.97, -0.2, -1],
  [0.93, 0.42, 1],
  [0.82, 0.58, 1],
  [0.4, 0.92, -1],
  [0.26, 0.97, -1],
]
const RING = [...HALF, ...HALF.map(([x, z, e]): Facet => [-x, z, -e]).reverse()]

function sleeve(f: Forge, list: SleeveRing[]) {
  let last: number[] | null = null
  for (const [y, r, {rim = 0, tone = paint, kind = 0, lit = false, cut = 0, lamp = 0} = {}] of list) {
    const row = RING.map(([x, z, ridge], i) => {
      const slot = i < 2 || i > RING.length - 3,
        deep = lit && (i === 0 || i === RING.length - 1)
      return f.corner(
        x * r,
        y + (cut * (z + 1)) / 2,
        (z + (deep ? 0.075 / r : 0)) * r,
        deep ? dark : tone,
        kind ? 0 : ridge,
        slot && lit && !deep ? 0.5 : rim,
        deep ? 1 : lamp,
        kind,
      )
    })
    row.push(row[0])
    if (last) f.skin(last, row, true)
    last = row
  }
}
function ball(f: Forge, y: number, r: number, tone: T.Color, kind = 1) {
  let last: number[] | null = null
  for (let j = 0; j <= 12; j++) {
    const b = (j / 12) * PI,
      row = Array.from({length: 21}, (_, i) => {
        const a = (i / 20) * PI * 2
        return f.corner(r * sin(b) * sin(a), y - r * cos(b), r * sin(b) * cos(a), tone, 0, 0, 0, kind)
      })
    if (last) f.skin(last, row)
    last = row
  }
}
function arm(f: Forge, side: number, y0: number, y1: number, wide: number, round: number, x0: number, x1: number) {
  const out: [y: number, z: number][] = []
  for (let i = 0; i <= 12; i++) {
    const a = -PI / 2 + (i / 12) * PI
    out.push([y1 + round * cos(a), round * sin(a)])
  }
  out.push([y0, wide], [y0, -wide])
  const mid = [(y0 + y1) / 2, 0],
    row = (x: number, k: number, rim: number) => {
      const list = out.map(([y, z]) => f.corner(x * side, mid[0] + (y - mid[0]) * k, z * k, paint, 0, rim))
      list.push(list[0])
      return list
    }
  const rows = [row(x0, 1, 0.2), row(x1 - 0.035, 1, 1), row(x1, 0.93, 1), row(x1, 0.86, 0), row(x1, 0.02, 0)]
  for (let i = 1; i < rows.length; i++) f.skin(rows[i - 1], rows[i], side < 0)
}
function claw(f: Forge, side: number, path: Triple[]) {
  const curve = new T.CatmullRomCurve3(path.map(([x, y, z]) => new T.Vector3(x * side, y, z))),
    p = new T.Vector3(),
    t = new T.Vector3(),
    a = new T.Vector3(),
    b = new T.Vector3()
  let last: number[] | null = null
  for (let j = 0; j <= 14; j++) {
    const k = j / 14
    curve.getPointAt(k, p)
    curve.getTangentAt(k, t)
    a.set(1, 0, 0).addScaledVector(t, -t.x).normalize()
    b.crossVectors(t, a)
    const r = lerp(0.085, 0.012, k ** 1.3),
      row = Array.from({length: 9}, (_, i) => {
        const w = (i / 8) * PI * 2
        return f.corner(
          p.x + r * (a.x * cos(w) + b.x * 1.35 * sin(w)),
          p.y + r * (a.y * cos(w) + b.y * 1.35 * sin(w)),
          p.z + r * (a.z * cos(w) + b.z * 1.35 * sin(w)),
          steel,
          0,
          k,
          0,
          1,
        )
      })
    if (last) f.skin(last, row, true)
    last = row
  }
}

function thigh() {
  const f = forge(),
    L = LONG[0],
    [from, to] = SLEEVES[0].map(t => t * L),
    end = {cut: -0.62}
  ball(f, 0.12, 0.8, dark)
  sleeve(f, [
    [from - 0.1, 0.76, {tone: dark}],
    [from - 0.06, 0.84, {rim: 0.7}],
    [from + 0.02, 0.9, {rim: 0.8}],
    [from + 0.12, 0.935],
    [from + 0.22, 0.945, {rim: 0.7}],
    [from + 0.24, 0.915, {tone: dark}],
    [from + 0.31, 0.915, {tone: dark}],
    [from + 0.33, 0.95, {rim: 1}],
    [from + 0.4, 0.97],
    [1.45, 0.965],
    [1.47, 0.965, {lit: true}],
    [1.9, 0.955, {lit: true}],
    [2.6, 0.925, {lit: true}],
    [2.62, 0.925],
    [3.02, 0.885],
    [3.05, 0.87, {rim: 0.8}],
    [3.07, 0.83, {tone: dark}],
    [3.13, 0.825, {tone: dark}],
    [3.15, 0.86, {rim: 0.8}],
    [3.2, 0.865],
    [3.6, 0.82, {cut: -0.2}],
    [to + 0.1, 0.775, end],
    [to + 0.17, 0.77, {...end, rim: 0.9}],
    [to + 0.2, 0.74, {...end, rim: 1}],
    [to + 0.19, 0.69, {...end, rim: 0.6}],
    [to, 0.65, {...end, tone: dark}],
    [to - 0.4, 0.63, {...end, tone: dark}],
  ])
  for (const s of [-1, 1]) {
    arm(f, s, to - 0.5, L, 0.3, 0.33, 0.5, 0.645)
    f.knob(L, 0, s, [
      [0.64, 0.27, brass, 1],
      [0.685, 0.265, brass, 1],
      [0.705, 0.24, brass, 1],
      [0.705, 0.18, steel],
      [0.69, 0.165, dark],
      [0.69, 0.14, dark, 0, 0.3],
      [0.7, 0.12, dark, 0, 1],
      [0.722, 0.07, dark, 0, 1],
      [0.73, 0.001, dark, 0, 1],
    ])
  }
  return f.geometry()
}
function shin() {
  const f = forge(),
    L = LONG[1],
    [from, to] = SLEEVES[1].map(t => t * L),
    start = {cut: 0.62},
    end = {cut: -0.36}
  ball(f, 0, 0.47, dark)
  sleeve(f, [
    [from + 0.2, 0.54, {...start, tone: dark}],
    [from - 0.16, 0.56, {...start, tone: dark}],
    [from - 0.2, 0.62, {...start, rim: 0.6}],
    [from - 0.19, 0.68, {...start, rim: 1}],
    [from - 0.14, 0.715, {...start, rim: 0.9}],
    [from - 0.05, 0.73, start],
    [1, 0.735, {cut: 0.25}],
    [1.35, 0.725],
    [1.37, 0.725, {lit: true}],
    [2, 0.69, {lit: true}],
    [2.55, 0.64, {lit: true}],
    [2.57, 0.64],
    [2.95, 0.6],
    [2.98, 0.59, {rim: 0.8}],
    [3, 0.555, {tone: dark}],
    [3.05, 0.55, {tone: dark}],
    [3.07, 0.58, {rim: 0.8}],
    [3.12, 0.583],
    [3.7, 0.52, {cut: -0.12}],
    [to - 0.02, 0.475, end],
    [to, 0.5, {...end, tone: steel, kind: 1}],
    [to + 0.13, 0.5, {...end, tone: steel, kind: 1}],
    [to + 0.17, 0.47, {...end, tone: steel, kind: 1}],
    [to + 0.15, 0.42, {...end, tone: dark}],
    [to - 0.2, 0.4, {...end, tone: dark}],
  ])
  return f.geometry()
}
function foot() {
  const f = forge(),
    L = LONG[2],
    [from, to] = SLEEVES[2].map(t => t * L),
    start = {cut: 0.34}
  ball(f, 0, 0.3, dark)
  sleeve(f, [
    [from + 0.1, 0.32, {...start, tone: dark}],
    [from - 0.12, 0.33, {...start, tone: dark}],
    [from - 0.15, 0.37, {...start, rim: 0.8}],
    [from - 0.12, 0.425, {...start, rim: 1}],
    [from - 0.04, 0.44, start],
    [1.1, 0.425],
    [1.8, 0.375],
    [to - 0.24, 0.335],
    [to - 0.22, 0.33, {rim: 0.8}],
    [to - 0.2, 0.3, {tone: dark}],
    [to - 0.15, 0.3, {tone: dark}],
    [to - 0.13, 0.325, {tone: steel, kind: 1}],
    [to + 0.1, 0.3, {tone: steel, kind: 1}],
    [to + 0.14, 0.27, {tone: steel, kind: 1}],
    [to + 0.1, 0.22, {tone: dark}],
    [to + 0.1, 0.21, {tone: rubber, kind: -1}],
    [L - 0.5, 0.215, {tone: rubber, kind: -1}],
    [L - 0.16, 0.185, {tone: rubber, kind: -1}],
    [L - 0.03, 0.12, {tone: rubber, kind: -1}],
    [L, 0.01, {tone: rubber, kind: -1}],
  ])
  for (const s of [-1, 1])
    claw(f, s, [
      [0.1, to - 0.12, -0.24],
      [0.15, to + 0.42, -0.36],
      [0.19, L - 0.52, -0.47],
      [0.2, L - 0.17, -0.36],
    ])
  return f.geometry()
}

let pieces: T.BufferGeometry[] | null = null,
  users = 0
export function createLegs(scene: T.Object3D, layer = 0) {
  pieces ??= [thigh(), shin(), foot()]
  users++
  const root = new T.Group(),
    {metal, energy} = alloy(LAMPS.legs),
    m = new T.Matrix4(),
    size = new T.Vector3()
  root.name = 'Bionic legs'
  root.visible = false
  const sets = pieces.map(g => {
    const mesh = new T.InstancedMesh(g, metal, 8)
    mesh.layers.set(layer)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    root.add(mesh)
    return mesh
  })
  scene.add(root)
  let progress = 0,
    seconds = 0,
    gear: T.Vector4 | null = null,
    disposed = false
  function update(dt: number, spider: Walking, armed: boolean | undefined, visible: boolean, seen = true) {
    progress = clamp(progress + dt * (armed ? 1 / 1.12 : -1 / 0.38), 0, 1)
    const on = visible && progress > 0
    root.visible = on && seen
    gear = spider.gear
    if (!on) {
      gear.y = gear.w = 0
      return
    }
    seconds += dt
    energy.value = 0.8 + 0.1 * cos(2.6 * seconds) + 1.1 * sin(progress * PI)
    gear.y = progress
    gear.w = energy.value
    if (!seen) return
    sets.forEach((mesh, j) => {
      mesh.count = 0
      for (const {row, side, bones, bone, parts} of spider.legs) {
        const k = eased(progress, extends_(row, j))
        if (k < 0.001) continue
        const fat = parts[0].r0 / 0.8,
          r = fat * (1 + 0.16 * sin(PI * k) - 0.25 * (1 - k) ** 4)
        m.makeRotationY(side * 0.5 * (1 - k)).scale(size.set(r, (bone[j] / LONG[j]) * k, r))
        mesh.setMatrixAt(mesh.count++, m.premultiply(bones[j].matrixWorld))
      }
      mesh.instanceMatrix.needsUpdate = true
    })
  }
  function dispose() {
    if (disposed) return
    disposed = true
    if (gear) gear.y = gear.w = 0
    root.removeFromParent()
    for (const mesh of sets) mesh.dispose()
    metal.dispose()
    if (!--users) {
      for (const g of pieces!) g.dispose()
      pieces = null
    }
  }
  return {update, dispose}
}

export type Legs = ReturnType<typeof createLegs>

import * as T from 'three'
import {alloy, forge, TONES} from './alloy.ts'
import type {Finish} from './alloy.ts'
import {tailShape} from '../spider.ts'
import {LINES, PLATES, LAP, LAMPS, sweep, side, unfolds, eased} from '../fit.ts'

type Row = [w: number, lift: number, look?: {tone?: T.Color; rim?: number; lamp?: number}]

const {cos, sin, abs, exp, sign, max, min, PI} = Math,
  {clamp, lerp, smoothstep} = T.MathUtils
const {steel, brass, dark, shell: paint} = TONES

const HALF = 26,
  CREASES = [0.52, 1.08]
const ACROSS = [
  0, 0.03, 0.06, 0.1, 0.16, 0.24, 0.34, 0.43, 0.49, 0.52, 0.55, 0.62, 0.72, 0.82, 0.92, 1, 1.05, 1.08, 1.11,
]
const crease = (a: number) =>
  CREASES.reduce((h, c) => h + max(0, 1 - abs(a - c) / 0.3) ** 1.5 * 0.085, 0.13 * exp(-((a / 0.1) ** 2)))
const edgy = (a: number) =>
  max(...CREASES.map(c => 1 - smoothstep(abs(a - c), 0.0, 0.035)), 1 - smoothstep(a, 0.015, 0.06))
function make() {
  const f = forge(),
    param: number[] = [],
    plate: number[] = []
  const put = (i: number, angle: number, w: number, lift: number, ...look: Finish) => {
    param.push(i, angle, w, lift)
    plate.push(i / (PLATES - 1))
    return f.corner(0, 0, 0, ...look)
  }
  for (let i = 0; i < PLATES; i++) {
    const front = LINES[i],
      rear = LINES[i + 1] - LAP,
      at = (v: number) => front + (rear - front) * v
    const start: Row[] = i
      ? [
          [front + 0.03, 0.13],
          [front - LAP + 0.016, 0.17, {lamp: 0.5}],
          [front - LAP + 0.004, 0.2, {lamp: 0.9}],
          [front - LAP - 0.005, 0.21, {lamp: 0.35}],
          [front - LAP - 0.016, 0.22, {lamp: 0.07}],
          [front - LAP - 0.045, 0.24],
        ]
      : [
          [front + 0.035, -0.3],
          [front, -0.06],
          [front - 0.03, 0.12, {rim: 0.5}],
          [front - 0.06, 0.22, {rim: 0.35}],
          [front - 0.1, 0.27],
        ]
    const rows: Row[] = [
      ...start,
      [at(0.5), 0.33],
      [at(0.64), 0.37],
      [at(0.78), 0.41],
      [at(0.8), 0.4, {tone: dark}],
      [at(0.812), 0.375, {tone: dark}],
      [at(0.824), 0.4, {tone: dark}],
      [at(0.845), 0.425],
      [rear + 0.02, 0.465, {rim: 0.35}],
      [rear + 0.008, 0.47, {rim: 1}],
      [rear, 0.44, {rim: 1}],
      [rear - 0.003, 0.38, {rim: 1}],
      [rear + 0.003, 0.31, {rim: 0.7}],
      [rear + 0.03, 0.28, {tone: dark}],
      [front - (front - rear) * 0.6, 0.27, {tone: dark}],
    ]
    let last: number[] | null = null
    for (const [w, lift, {tone = paint, rim = 0, lamp = 0} = {}] of rows) {
      const v = clamp((LINES[i] - w) / (LINES[i] - LINES[i + 1]), 0, 1),
        wide = side(i, v),
        row: number[] = []
      for (let n = -HALF; n <= HALF; n++) {
        const u = abs(n) / HALF,
          a = u < 0.7 ? pick(u / 0.7, wide) : lerp(pick(1, wide), wide, 1 - max(0, 1 - (u - 0.7) / 0.3) ** 1.6),
          hem = smoothstep(a, wide - 0.16, wide)
        const up = w > front - 0.02 && !i ? lift : lift + crease(a) * smoothstep(v, i ? 0.1 : 0.25, 0.6) * (1 - hem)
        row.push(
          put(
            i,
            a * (n < 0 ? -1 : 1),
            w + sweep(a),
            lerp(up, tone === dark ? -0.3 : -0.13, hem ** 1.5),
            tone,
            0,
            max(
              rim * (1 - hem * 0.6),
              edgy(a) * (tone === dark ? 0 : 0.7) * smoothstep(v, 0.15, 0.5),
              tone === dark ? 0 : 0.75 * smoothstep(a, wide - 0.1, wide - 0.05),
            ),
            lamp * (1 - smoothstep(a, wide - 0.75, wide - 0.3)),
          ),
        )
      }
      if (last) f.skin(last, row)
      last = row
    }
    for (const s of [-1, 1])
      for (const c of CREASES)
        if (c < side(i, 0.7) - 0.25) {
          let ring: number[] | null = null
          const w0 = at(0.9) + sweep(c)
          for (const [r, h, rim] of [
            [0.15, 0.4, 0],
            [0.14, 0.53, 1],
            [0.1, 0.57, 1],
            [0.001, 0.59, 1],
          ]) {
            const row = Array.from({length: 13}, (_, n) => {
              const t = (n / 12) * PI * 2
              return put(i, s * (c + (r * sin(t)) / 4.05), w0 + (r * cos(t)) / 6.1, h, brass, 0, rim, 0, 1)
            })
            if (ring) f.skin(ring, row, true)
            ring = row
          }
        }
  }
  return {f, param, plate}
}
function pick(u: number, wide: number) {
  const k = u * (ACROSS.length - 1),
    i = min(ACROSS.length - 2, Math.floor(k)),
    top = min(1.11, wide - 0.2)
  return (lerp(ACROSS[i], ACROSS[i + 1], k - i) * top) / 1.11
}

const d = new T.Vector3(),
  out = new T.Vector3()
function place({param}: {param: number[]}, progress: number, to: number[] | T.TypedArray) {
  const k = Array.from({length: PLATES}, (_, i) => eased(progress, unfolds(i)))
  for (let n = 0; n < param.length / 4; n++) {
    const i = param[n * 4],
      go = k[i],
      a = param[n * 4 + 1] * go,
      w = clamp(param[n * 4 + 2] + (i ? 0.2 : 0.08) * (1 - go), -1, 1),
      lift = lerp(-0.75, param[n * 4 + 3], min(1, go * 1.6)) + 0.5 * sin(PI * go) * go,
      s = Math.sqrt(1 - w * w)
    d.set(sin(a) * s, cos(a) * s, w)
    tailShape(d, out)
    to[n * 3] = out.x + lift * d.x
    to[n * 3 + 1] = out.y + lift * d.y
    to[n * 3 + 2] = out.z + 1 + lift * w
  }
}

let form: ReturnType<typeof formed> | null = null,
  users = 0
function formed() {
  const made = make(),
    g = (place(made, 1, made.f.at), made.f.geometry())
  g.setAttribute('plate', new T.Float32BufferAttribute(made.plate, 1))
  return {...made, g}
}
export function createShell(scene: T.Object3D, layer = 0) {
  form ??= formed()
  users++
  const {metal, energy, flex, cast} = alloy(LAMPS.shell, {plates: true}),
    mesh = new T.Mesh(form.g, metal),
    {g} = form
  mesh.name = 'Bionic shell'
  mesh.customDepthMaterial = cast
  mesh.layers.set(layer)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.matrixAutoUpdate = false
  mesh.visible = false
  mesh.frustumCulled = false
  scene.add(mesh)
  let progress = 0,
    seconds = 0,
    pitch = 0,
    turn = 0,
    moving: T.BufferGeometry | null = null,
    shown = 1,
    gear: T.Vector4 | null = null,
    disposed = false
  function shape() {
    if (progress === 1) {
      mesh.geometry = g
      return
    }
    if (!moving) {
      moving = new T.BufferGeometry()
      for (const name in g.attributes) moving.setAttribute(name, g.attributes[name])
      for (const name of ['position', 'normal'])
        moving.setAttribute(name, (g.attributes[name] as T.BufferAttribute).clone().setUsage(T.DynamicDrawUsage))
      moving.setIndex(g.index)
      moving.boundingSphere = g.boundingSphere
    }
    mesh.geometry = moving
    if (shown === progress) return
    shown = progress
    place(form!, progress, moving.attributes.position.array)
    moving.attributes.position.needsUpdate = true
    moving.computeVertexNormals()
  }
  function update(dt: number, tail: T.Object3D, armed: boolean | undefined, visible: boolean, seen = true) {
    progress = clamp(progress + dt * (armed ? 1 / 0.98 : -1 / 0.43), 0, 1)
    const on = visible && progress > 0
    mesh.visible = on && seen
    gear = tail.userData.gear as T.Vector4
    if (!on) {
      gear.x = gear.z = 0
      return
    }
    seconds += dt
    energy.value = 0.85 + 0.12 * sin(2.2 * seconds) + 1.2 * sin(progress * PI)
    gear.x = progress
    gear.z = energy.value
    if (!seen) return
    shape()
    pitch = T.MathUtils.damp(pitch, tail.rotation.x, 13, dt)
    turn = T.MathUtils.damp(turn, tail.rotation.y, 13, dt)
    flex.value
      .set(clamp(pitch - tail.rotation.x, -0.16, 0.16), clamp(turn - tail.rotation.y, -0.16, 0.16))
      .multiplyScalar(0.5)
    mesh.matrix.copy(tail.matrixWorld)
    mesh.matrixWorldNeedsUpdate = true
  }
  function dispose() {
    if (disposed) return
    disposed = true
    if (gear) gear.x = gear.z = 0
    mesh.removeFromParent()
    metal.dispose()
    cast!.dispose()
    moving?.dispose()
    if (!--users) {
      g.dispose()
      form = null
    }
  }
  return {update, dispose}
}

export type Shell = ReturnType<typeof createShell>

import {MathUtils as M} from 'three'
import {heights, CELL, WIDE, DEEP} from './table.ts'
import type {Shoe} from '../../adventure/travel.ts'
import type {Phase} from '../swatter.ts'

export interface Place {
  x: number
  z: number
  yaw: number
}
export interface Stand extends Place {
  vx: number
  vz: number
  dip: number
}
type Step = [x: number, z: number, yaw: number]
type Side = -1 | 1
export interface Foot extends Place {
  side: Side
  lift: number
  k: number
  from: Step
  to: Step
  long: number
  moved: number
}
type Spot = Pick<Place, 'x' | 'z'>
export type Heights = (x: number, z: number) => number
type Sole = [ahead: number, side: number, turn: number, halfWidth: number, halfLength: number, height: number]

export const FLOOR = -0.76,
  EDGE = 0.48,
  SIDE = 0.86
export const ease = (x: number, a = 0, b = 1) => M.smoothstep(x, a, b)

export const GRIP = 0.585,
  FROM = 0.085,
  FULL = 0.42,
  RISE = 0.068,
  ROOM = 0.062
export const bend = (z: number) => ease(z, FROM, FULL)

export const tall: Heights = (x, z) => {
  const i = Math.round((x + SIDE) / CELL),
    j = Math.round((z + EDGE) / CELL)
  return i < 0 || j < 0 || i >= WIDE || j >= DEEP ? 0 : heights[j * WIDE + i]
}
export function clearance(at: Spot, yaw: number, top = 0, high = tall) {
  const s = Math.sin(yaw),
    c = Math.cos(yaw)
  let need = RISE
  for (let z = 0.3; z < 0.69; z += 0.03)
    for (const x of [-0.045, 0, 0.045]) {
      const h = high(at.x + x * c + z * s, at.z - x * s + z * c) - Math.max(0, top)
      if (h <= 0) continue
      need = Math.max(need, (h + (z > 0.49 ? ROOM : 0.006)) / Math.max(0.35, bend(z)))
    }
  return Math.min(need, 0.2)
}

export const TILT = -0.3

export const HOVER = 1.35
export function hold(phase: Phase, t: number, speed = 1.6) {
  if (phase === 'hover') return ease(t, 0.1, 0.1 + Math.min(0.62, (HOVER / speed) * 0.62))
  if (phase === 'lock' || phase === 'slam' || phase === 'stay') return 1
  return phase === 'leave' ? 1 - ease(t, 0.12, 0.6) : 0
}
export function heed(phase: Phase, t: number) {
  return phase === 'hover'
    ? ease(t, 0.02, 0.26)
    : phase === 'lock' || phase === 'slam' || phase === 'stay'
      ? 1
      : phase === 'leave'
        ? 1 - 0.5 * ease(t, 0.2, 0.6)
        : 0
}

const HIP = 0.165,
  SHOULDER = 0.21
export function stance(at: Spot, yaw: number, out: Place) {
  const gx = at.x + GRIP * Math.sin(yaw),
    gz = at.z + GRIP * Math.cos(yaw),
    far = M.clamp((0.62 - gz) / 0.5, 0, 1)
  out.yaw = 0.12 + 0.3 * far + 0.25 * yaw
  out.z = Math.max(EDGE + HIP, gz + 0.36)
  out.x = M.clamp(gx - SHOULDER * Math.cos(out.yaw), -1.08, 1.15)
  return out
}
export function home(last: Pick<Place, 'x'>, out: Place) {
  out.x = M.clamp(last.x * 0.7, -0.62, 0.72)
  out.z = 0.93
  out.yaw = 0.1
  return out
}

export const SOLID: Sole[] = [
    [0.068, 0.006, 0.28, 0.049, 0.163, 0.09],
    [0.008, 0.006, 0.16, 0.073, 0.097, 0.62],
  ],
  LIFTED = 0.012
export function solid(feet: Foot[], out: Shoe[] = []) {
  let n = 0
  for (const f of feet)
    if (f.lift < LIFTED)
      for (const [ahead, side, turn, halfWidth, halfLength, height] of SOLID) {
        const yaw = f.yaw - f.side * turn,
          c = Math.cos(yaw),
          s = Math.sin(yaw)
        Object.assign((out[n++] ??= {} as Shoe), {
          x: f.x - s * ahead + c * side * f.side,
          z: f.z - c * ahead - s * side * f.side,
          yaw,
          halfWidth,
          halfLength,
          height,
        })
      }
  out.length = n
  return out
}

const APART = 0.112,
  STEP = 0.25,
  OFF = 0.085
export function createFeet() {
  const make = (side: Side): Foot => ({
    side,
    x: 0,
    z: 0,
    yaw: 0,
    lift: 0,
    k: 1,
    from: [0, 0, 0],
    to: [0, 0, 0],
    long: 0,
    moved: 0,
  })
  const feet = [make(-1), make(1)],
    body: Stand = {x: 1.15, z: 1.75, yaw: 0.3, vx: 0, vz: 0, dip: 0},
    ideal: Step = [0, 0, 0]
  let last: Side = 1
  function want(f: Foot, b: Place) {
    const c = Math.cos(b.yaw),
      s = Math.sin(b.yaw),
      ahead = f.side > 0 ? 0.02 : -0.03
    ideal[0] = b.x + f.side * APART * c - ahead * -s
    ideal[1] = b.z - f.side * APART * s + ahead * c
    ideal[2] = b.yaw - f.side * 0.05
    return ideal
  }
  function put(b: Place) {
    Object.assign(body, {x: b.x, z: b.z, yaw: b.yaw, vx: 0, vz: 0, dip: 0})
    for (const f of feet) {
      ;[f.x, f.z, f.yaw] = want(f, b)
      f.k = 1
      f.lift = 0
    }
  }
  function update(dt: number, goal: Place, still: boolean, hurry: boolean) {
    for (let left = Math.min(dt, 0.25); left > 1e-6; left -= 1 / 90) {
      const h = Math.min(left, 1 / 90),
        w = hurry ? 9.5 : 4.2,
        top = hurry ? 2.1 : 0.75
      for (const [p, v] of [
        ['x', 'vx'],
        ['z', 'vz'],
      ] as const) {
        body[v] += ((goal[p] - body[p]) * w * w - 2 * w * body[v]) * h
        body[v] = M.clamp(body[v], -top, top)
        body[p] += body[v] * h
      }
      body.yaw += (goal.yaw - body.yaw) * (1 - Math.exp(-h * (hurry ? 9 : 4)))
      const free = feet.every(f => f.k >= 1)
      if (free && !still) {
        let worst: Foot | null = null,
          most = OFF
        for (const f of feet) {
          want(f, body)
          const off =
            Math.hypot(ideal[0] - f.x, ideal[1] - f.z) +
            Math.abs(ideal[2] - f.yaw) * 0.16 +
            (f.side === last ? 0 : 0.015)
          if (off > most) {
            most = off
            worst = f
          }
        }
        if (worst) {
          worst.k = 0
          worst.from = [worst.x, worst.z, worst.yaw]
          last = worst.side
        }
      }
      for (const f of feet)
        if (f.k < 1) {
          const fast = hurry ? 0.19 : 0.34,
            lead = f.k < 0.7 ? (1 - f.k) * fast + 0.07 : 0
          if (f.k < 0.75) {
            want(f, body)
            f.to = [ideal[0] + body.vx * lead, ideal[1] + body.vz * lead, ideal[2]]
            f.long = Math.hypot(f.to[0] - f.from[0], f.to[1] - f.from[1])
          }
          f.k = Math.min(1, f.k + h / fast)
          const e = ease(f.k)
          f.x = M.lerp(f.from[0], f.to[0], e)
          f.z = M.lerp(f.from[1], f.to[1], e)
          f.yaw = M.lerp(f.from[2], f.to[2], e)
          f.lift = Math.sin(Math.PI * f.k) * Math.min(0.055, 0.018 + f.long * 0.1)
          if (f.k === 1) f.lift = 0
        }
      body.dip += ((feet.some(f => f.k < 1) ? 0.014 : 0) - body.dip) * (1 - Math.exp(-h * 14))
    }
  }
  return {feet, body, put, update}
}

export type Feet = ReturnType<typeof createFeet>

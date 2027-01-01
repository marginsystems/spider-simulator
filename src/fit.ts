import * as T from 'three'
import type {Rgb} from './light.ts'

const {abs, atan2, exp, max, min} = Math,
  {clamp, smootherstep} = T.MathUtils

export const LINES = [0.79, 0.47, 0.17, -0.12, -0.4, -0.66, -0.88],
  REACH = [1.3, 1.62, 1.75, 1.73, 1.56, 1.2]
export const PLATES = REACH.length,
  LAP = 0.055
const LONG = 6.1,
  ROUND = 4.05
export type Unfolding = [from: number, long: number]
type Span = [from: number, to: number]
type Taper = [near: number, far: number]

export const sweep = (angle: number) => 0.045 * (angle / 1.6) ** 2 - 0.03 * exp(-((angle / 0.2) ** 2))
export const side = (i: number, v: number) => REACH[i] * (1 - 0.13 * min(1, abs(2 * v - 1)) ** 3)

export const unfolds = (i: number): Unfolding => [0.1 * i, 0.5],
  extends_ = (row: number, bone: number): Unfolding => [row * 0.107 + bone * 0.151, 0.37]
export const eased = (progress: number, [from, long]: Unfolding) => smootherstep(progress, from, from + long)
function reached(k: number, [from, long]: Unfolding) {
  let a = 0,
    b = 1
  for (let i = 0; i < 18; i++) {
    const m = (a + b) / 2
    if (smootherstep(m, 0, 1) < k) a = m
    else b = m
  }
  return from + long * a
}
const LEAD = 0.08
const whenever = (p: number) => clamp(p, LEAD + 0.005, 0.995)

export function underShell(d: T.Vector3Like, length: number, out: T.Vector3) {
  const angle = atan2(abs(d.x), d.y),
    w = d.z - sweep(angle),
    front = (LINES[0] - w) * LONG,
    rear = (w - LINES[PLATES]) * LONG
  let i = 0
  while (i < PLATES - 1 && w < LINES[i + 1]) i++
  const v = clamp((LINES[i] - w) / (LINES[i] - LINES[i + 1]), 0, 1),
    edge = (side(i, v) - angle) * ROUND,
    long = length * 0.95
  const when = whenever(reached(clamp(angle / side(i, v), 0, 1), unfolds(i)))
  out.set(0, 1, 0)
  if (edge < -0.9 || rear < -0.6) return out
  if (front < 0) {
    const over = long + front
    return over > 0.3 ? out.set(when, max(0.2, (0.3 - front) / long), 0) : out
  }
  if (edge < 0) return out.set(when, 1, 0.3 * exp(edge * 6))
  if (rear < 0.4 && edge > 0.2) return out.set(when, rear < 0 ? 1 : 0.85, rear < 0 ? 0.8 * exp(rear * 4) : 0)
  return out.set(when, 0, 0)
}

export const SLEEVES: Span[] = [
    [0.13, 0.885],
    [0.115, 0.9],
    [0.11, 0.66],
  ],
  THICK: Taper[] = [
    [0.8, 0.6],
    [0.6, 0.36],
    [0.34, 0.15],
  ]
export function underLeg(row: number, bone: number, t: number, out: T.Vector3) {
  const k = clamp(t, 0, 1),
    when = -whenever(reached(k, extends_(row, bone)))
  return out.set(when, 0, 0)
}
export const LAMPS: {shell: Rgb; legs: Rgb} = {shell: [0.1, 0.95, 0.78], legs: [0.5, 0.3, 1.5]}

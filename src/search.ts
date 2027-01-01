import {HIT} from './swatter.ts'
import {tall} from './cook/plan.ts'
export interface Spot {
  x: number
  z: number
  yaw: number
}
export interface Search {
  hid: number
  out: number
  tries: number
  left: Spot[]
  seen: boolean
}
type At = readonly number[]
type Find = Spot & {a: number; k: number}

const {PI, abs, atan2, cos, hypot, max, min, sin} = Math
export const BLOWS = 3,
  BLIND = 1.5
const WAIT = [4, 9, 7, 5, 4]
const GLIMPSE = 0.3,
  FORGET = 6

export const blank = (): Search => ({hid: 0, out: 0, tries: 0, left: [], seen: false})
export function look(s: Search, dt: number, covered: boolean, ready: boolean | number, places: () => Spot[]) {
  s.seen = false
  if (!covered) {
    if ((s.out += dt) > GLIMPSE) {
      s.seen = s.left.length > 0
      s.left = []
      s.hid = 0
      if (s.out > FORGET) s.tries = 0
    }
    return null
  }
  s.out = 0
  s.hid += dt
  if (!ready || (!s.left.length && s.hid < WAIT[min(s.tries, WAIT.length - 1)])) return null
  if (!s.left.length) {
    s.left = places()
    s.tries++
    s.hid = 0
  }
  const next = s.left.shift()
  if (!s.left.length) s.hid = 0
  return next || null
}

function flat(x: number, z: number, yaw: number) {
  const c = cos(yaw),
    s = sin(yaw),
    middle = tall(x, z)
  let off = 0
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const a = (i / 3) * HIT[0],
        b = (j / 3) * HIT[1]
      off = max(off, abs(tall(x + a * c + b * s, z - a * s + b * c) - middle))
    }
  return [off, middle]
}
const turned = (a: number, b: number) => abs(atan2(sin(a - b), cos(a - b))),
  SIDE = [0.84, 0.46]
export function places(
  at: At,
  seen = at,
  {random = Math.random, free = () => true}: {random?: () => number; free?: (x: number, z: number) => boolean} = {},
) {
  const swing = () => (random() - 0.5) * 0.9,
    dx = seen[0] - at[0],
    dz = seen[2] - at[2],
    d = hypot(dx, dz),
    k = d > 1e-3 ? min(0.02, d / 2) / d : 0
  const out = [{x: at[0] + dx * k, z: at[2] + dz * k, yaw: swing()}],
    found: Find[] = [],
    first = (random() * PI) / 4,
    back = d > 0.01 ? atan2(dx, dz) : null
  for (let n = 0; n < 16; n++) {
    const a = first + (n * PI) / 8,
      yaw = swing()
    let best: Find | null = null
    for (let r = 0.07; r < 0.26; r += 0.012) {
      const x = at[0] + sin(a) * r,
        z = at[2] + cos(a) * r
      if (abs(x) > SIDE[0] || abs(z) > SIDE[1]) break
      const [off, high] = flat(x, z, yaw)
      if (!free(x, z)) continue
      const open = off <= 0.012 && high <= at[1] + 0.012,
        k = r + random() * 0.05 + (back === null ? 0 : turned(a, back) * 0.012) + (open ? 0 : 1 + off * 4)
      if (open || (r > 0.08 && r < 0.17 && k < (best?.k ?? 9))) best = {x, z, yaw, a, k}
      if (open) break
    }
    if (best) found.push(best)
  }
  found.sort((a, b) => a.k - b.k)
  const one = found[0],
    two = one && found.find(p => turned(p.a, one.a) > PI / 3)
  for (const p of [one, two]) if (p) out.push({x: p.x, z: p.z, yaw: p.yaw})
  while (out.length < BLOWS) out.push({...out[0], yaw: swing()})
  return out
}

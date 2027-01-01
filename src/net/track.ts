import {ridingPose} from './tower.ts'
import type {PackedPose} from './wire.ts'

export type Point = [x: number, y: number, z: number]
export type Turn = [x: number, y: number, z: number, w: number]
export type Mode = 'ground' | 'push' | 'air' | 'reel' | 'silk'
export type Flag = boolean | 0 | 1
export type Clear = (from: Point, to: Point) => boolean

export interface Riding {
  t: number
  distance: number
  blend: number
  charge: number
  leaving?: boolean
}

export interface Stance<R extends Partial<Riding> = Partial<Riding>> {
  mode: Mode
  riding?: R | null
  flight: number
  crouch: number
  ready: number
  reach?: boolean
}

export interface Body<R extends Partial<Riding> = Partial<Riding>> {
  mode: Mode
  riding?: R | null
  flight?: number
  airTime?: number
  landing?: number
  charging?: boolean
  ready?: number
  grab?: number | boolean
  backStep?: number
  stackBase?: {id: number; live?: boolean} | null
  stackLevel?: number
  stackClaim?: number
  onBack?: {sampled?: number | null} | null
}

export interface Report extends Stance {
  t: number
  at: readonly number[]
  q: readonly number[]
  look?: number | null
  here?: Flag
  chosen?: number | boolean
  flat?: Flag
  away?: Flag
  over?: Flag
  learning?: Flag
  nerve?: number
  safe?: Flag
  hurt?: Flag
  beaten?: Flag
  wave?: Flag
  threat?: Flag
  score: number
  run: number
  caught: number
  colour: number
  signal?: number
  level?: number
  spring?: number
  title?: number
  stars?: number
  shield?: Flag
  bionic?: Flag
}

export interface Pose {
  at: Point
  q: Turn
  mode: Mode
  flight: number
  crouch: number
  ready: number
  riding?: Riding
  reach?: boolean
  here?: boolean
  flat?: boolean
  away?: boolean
  over?: boolean
  hurt?: boolean
  beaten?: boolean
  wave?: boolean
  threat?: boolean
  score?: number
  run?: number
  caught?: number
  support?: Point
  stackKey?: number
  stackLevel?: number
}

export interface Sample extends Pose {
  t: number
}

export interface Snapshot extends Sample {
  look: number | null
  here: boolean
  chosen: boolean
  flat: boolean
  away: boolean
  over: boolean
  learning: boolean
  nerve: number
  safe: boolean
  hurt: boolean
  beaten: boolean
  wave: boolean
  threat: boolean
  signal: number
  level: number
  spring: number
  title: number
  stars: number
  shield: boolean
  bionic: boolean
  score: number
  run: number
  caught: number
  colour: number
}

export interface Motion {
  vel: Point
  speed: number
  cut: boolean
  sampled?: number
  soon?: number
}

const MODES: Mode[] = ['ground', 'push', 'air', 'reel'],
  WRAP = 1e7,
  KEEP = 16
export const LAG = {least: 90, most: 450},
  JUMP = 0.25
export const PRESENT_MS = 5000
export const present = (p: Pick<Snapshot, 'here' | 't'> & {away?: boolean}, now: number) =>
  p.here && !p.away && Math.abs(now - p.t) < PRESENT_MS
export const STATE = 16,
  HUES = 15
const {round, abs, hypot, max, min, PI} = Math,
  clamp = (v: number, a: number, b: number) => max(a, min(b, v))

const WAYS = 36,
  lengthen = (look: number) => {
    const n = ((round((look / PI / 2) * WAYS) % WAYS) + WAYS) % WAYS
    return 1000 + 5 * (n < WAYS / 2 ? n - WAYS / 2 : n - WAYS / 2 + 1)
  }
const looking = (size: number) => {
  const n = round((size - 1000) / 5)
  return !n || abs(n) > WAYS / 2 ? null : ((n < 0 ? n + WAYS / 2 : n + WAYS / 2 - 1) * 2 * PI) / WAYS
}
export function pack({
  t,
  at,
  q,
  look = null,
  mode,
  riding,
  flight,
  crouch,
  ready,
  reach = false,
  here,
  chosen,
  flat,
  away,
  over,
  learning,
  nerve = 0,
  safe,
  hurt,
  beaten,
  wave,
  threat,
  score,
  run,
  caught,
  colour,
  signal = 0,
  level = 0,
  spring = 0,
  title = 0,
  stars = 0,
  shield = false,
  bionic = false,
}: Report): PackedPose {
  if (mode === 'silk') {
    mode = 'air'
    const mm = round(clamp(riding?.distance || 0, 0, 0.8) * 1000)
    flight = (mm >> 2) / 100
    crouch = clamp(riding?.t || 0, 0, 1)
    ready = (1 + (mm & 3) + 4 * round(24 * clamp(riding?.blend || 0, 0, 1))) / 100
    threat = (riding?.charge as number) > 0.05
  } else if (mode === 'air') threat = !!reach
  const flags =
    MODES.indexOf(mode) |
    ((here as number) << 2) |
    ((!!chosen as never) << 3) |
    ((flat as number) << 4) |
    ((away as number) << 5) |
    ((over as number) << 6) |
    ((learning as number) << 7) |
    ((nerve & 3) << 8) |
    ((safe as number) << 10) |
    ((hurt as number) << 11) |
    ((beaten as number) << 12) |
    ((wave as number) << 13) |
    ((threat as number) << 14) |
    ((signal & 7) << 15) |
    ((level & 15) << 18) |
    ((spring & 3) << 22) |
    ((title & 15) << 24) |
    (clamp(stars, 0, 3) << 28) |
    ((shield as number) << 30) |
    ((bionic as number) << 31)
  return [
    ((round(t) % WRAP) + WRAP) % WRAP,
    ...at.map(v => round(v * 1e5)),
    ...q.map(v => round(v * (look === null ? 1000 : lengthen(look)))),
    flags,
    round(clamp(flight, 0, 2) * 100),
    round(crouch * 100),
    round(ready * 100),
    score,
    run,
    caught,
    colour,
  ] as PackedPose
}
export function unpack(a: unknown, now: number): Snapshot | null {
  if (!Array.isArray(a) || a.length !== STATE || !a.every(Number.isFinite)) return null
  const [stamp, x, y, z, qx, qy, qz, qw, flags, flight, crouch, ready, score, run, caught, colour] = a as PackedPose,
    size = hypot(qx, qy, qz, qw)
  if (abs(x) > 4e5 || abs(y) > 4e5 || abs(z) > 4e5 || size < 100) return null
  const silk = (flags & 3) === 2 && ready >= 1 && ready <= 100
  const pose: Snapshot = {
    t: stamp + round((now - stamp) / WRAP) * WRAP,
    at: [x / 1e5, y / 1e5, z / 1e5],
    q: [qx / size, qy / size, qz / size, qw / size],
    look: looking(size),
    mode: MODES[flags & 3],
    here: !!(flags & 4),
    chosen: !!(flags & 8),
    flat: !!(flags & 16),
    away: !!(flags & 32),
    over: !!(flags & 64),
    learning: !!(flags & 128),
    nerve: (flags >> 8) & 3,
    safe: !!(flags & 1024),
    hurt: !!(flags & 2048),
    beaten: !!(flags & 4096),
    wave: !!(flags & 8192),
    threat: !!(flags & 16384),
    signal: ((flags >> 15) & 7) <= 4 ? (flags >> 15) & 7 : 0,
    level: min(10, (flags >> 18) & 15),
    spring: (flags >> 22) & 3,
    title: (flags >> 24) & 15,
    stars: (flags >> 28) & 3,
    shield: !!(flags & (1 << 30)),
    bionic: !!(flags & (1 << 31)),
    flight: clamp(flight / 100, 0, 2),
    crouch: clamp(crouch / 100, 0, 1),
    ready: clamp(ready / 100, 0, 1),
    score: max(0, round(score)),
    run: max(0, round(run)),
    caught: max(0, round(caught)),
    colour: clamp(round(colour), 0, HUES),
  }
  if (silk && !pose.flat && !pose.beaten) {
    pose.mode = 'silk'
    pose.riding = {
      distance: (4 * clamp(flight, 0, 200) + ((ready - 1) & 3)) / 1000,
      t: pose.crouch,
      blend: ((ready - 1) >> 2) / 24,
      charge: pose.threat ? 1 : 0,
    }
    pose.flight = pose.crouch = pose.ready = 0
  }
  pose.reach = pose.mode === 'air' && pose.threat
  if (pose.mode === 'silk' || pose.mode === 'air') pose.threat = false
  return pose
}
export function between(a: Turn, b: Turn, k: number): Turn {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1,
    q = a.map((v, i) => v + (b[i] * s - v) * k),
    l = hypot(...q) || 1
  return q.map(v => v / l) as Turn
}

const ease = (v: number, most: number) => {
  v = clamp(v / most, 0, 1)
  return v * v * (3 - 2 * v)
}
export function posture<R extends Partial<Riding>>(p: Body<R>, now?: number): Stance<R> {
  const {mode, riding} = p
  if (mode === 'silk' && riding) {
    return {mode, riding, flight: 0.4, crouch: 0, ready: 0, reach: false}
  }
  const air = mode === 'air' || mode === 'push'
  let flight = air ? p.airTime! / max(0.02, p.flight!) : mode === 'ground' ? p.backStep || 0 : 0
  if (mode === 'ground' && flight && now != null) {
    if (p.stackBase?.live && p.stackLevel! >= 2) return ridingPose(p) as Stance<R>
    const age = now - (p.onBack?.sampled ?? NaN)
    const bin = Number.isFinite(age) ? clamp(round((age - 100) / 20), 0, 18) : 19
    flight = (10 * bin + clamp(round(flight * 10), 1, 10)) / 100
  }
  return {
    mode,
    riding,
    flight,
    crouch: max(p.landing!, p.charging ? ease(p.ready!, 0.12) : 0),
    ready: p.charging ? ease(p.ready!, 0.16) : 0,
    reach: air && !!p.grab,
  }
}
export function amid<P extends Sample>(a: P | null | undefined, b: P, t: number): P & Motion {
  if (!a || t >= b.t) return {...b, vel: [0, 0, 0], speed: 0, cut: false}
  const far = hypot(b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]),
    span = max(1, b.t - a.t) / 1000
  if (far > JUMP || !a.here) return {...b, vel: [0, 0, 0], speed: 0, cut: true}
  const early = t < a.t,
    k = clamp((t - a.t) / (span * 1000), 0, 1),
    vel: Point = !early ? (b.at.map((v, n) => (v - a.at[n]) / span) as Point) : [0, 0, 0],
    mix = (n: 'flight' | 'crouch' | 'ready') => a[n] + (b[n] - a[n]) * k
  const pose: P & Motion = {
    ...a,
    at: a.at.map((v, n) => v + (b.at[n] - v) * k) as Point,
    q: between(a.q, b.q, k),
    flight: a.mode === b.mode ? max(a.flight, mix('flight')) : a.flight,
    crouch: mix('crouch'),
    ready: mix('ready'),
    score: b.score,
    caught: b.caught,
    run: b.run,
    vel,
    speed: early ? 0 : far / span,
    cut: false,
  }
  pose.sampled = early ? a.t : t
  if (a.mode === 'ground' && b.mode === 'ground') {
    pose.flight = mix('flight')
    if (k >= 0.5 || (a.stackKey == null && b.stackKey != null && pose.flight > 0)) {
      pose.stackKey = b.stackKey
      pose.stackLevel = b.stackLevel
    }
    if (a.support && b.support) pose.support = a.support.map((v, i) => v + (b.support![i] - v) * k) as Point
    else pose.support = a.support || b.support
  }
  pose.soon = b.riding && !a.riding ? k : 0
  if (a.riding) {
    const from = a.riding,
      to = b.riding || from,
      m = (n: 't' | 'distance' | 'blend' | 'charge') => from[n] + (to[n] - from[n]) * k
    pose.riding = {
      t: m('t'),
      distance: m('distance'),
      blend: m('blend'),
      charge: m('charge'),
      leaving: b.mode === 'air',
    }
  }
  return pose
}

export function createPath<P extends Sample = Snapshot>(
  open?: Clear,
): (a: P | null | undefined, b: P, t: number) => P & Motion {
  if (!open) return amid
  let from: P | null | undefined,
    to: P | undefined,
    blocked: boolean | null | undefined,
    held: P | null | undefined,
    cutAt: number | undefined
  return (a, b, t) => {
    if (from !== a || to !== b) {
      from = a
      to = b
      blocked = a && (a.run !== b.run || !open(a.at, b.at))
    }
    if (!a) held = null
    if (held && t >= held.t) {
      cutAt = t
      held = null
    }
    const cut = t === cutAt
    if (blocked && t < b.t) {
      held = b
      return {...a!, vel: [0, 0, 0], speed: 0, cut}
    }
    const pose = amid(a, b, t)
    if (cut) pose.cut = true
    return pose
  }
}

export function createTrack<P extends Sample = Snapshot>(open?: Clear) {
  const list: P[] = [],
    sample = createPath<P>(open)
  let lag = 160
  return {
    list,
    get lag() {
      return lag
    },
    get newest() {
      return list.at(-1)
    },
    push(p: P, now: number) {
      const last = list.at(-1)
      if (last && p.t <= last.t) return
      if (last) {
        const need = clamp(now - last.t + 8, LAG.least, LAG.most)
        lag = need > lag ? need : lag + (need - lag) * 0.04
      }
      list.push(p)
      if (list.length > KEEP) list.shift()
    },
    at(now: number): (P & Motion) | null {
      if (!list.length) return null
      const t = now - lag
      let i = list.length - 1
      while (i > 0 && list[i - 1].t > t) i--
      return sample(list[i - 1], list[i], t)
    },
  }
}

export type Path<P extends Sample = Snapshot> = ReturnType<typeof createPath<P>>
export type Track<P extends Sample = Snapshot> = ReturnType<typeof createTrack<P>>

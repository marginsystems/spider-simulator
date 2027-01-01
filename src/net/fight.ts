import type {Clear, Point} from './track.ts'
import type {FightEvent, GameEvent} from './wire.ts'

export const MOST = 3
export const MERCY = 1500,
  HEAL = 9000,
  SAFE = 4000,
  AFTER = 8000,
  SETTLED = 30_000
export const HIT = 50,
  BEAT = 300,
  RESCUE = 250
export const NEAR = 0.021,
  FAR = 0.16,
  GONE = 2500
export const NOTHING = 0,
  STRUCK = 1,
  BEATEN = 2,
  CLASH = 3,
  SAVED = 4
export type Outcome = typeof NOTHING | typeof STRUCK | typeof BEATEN | typeof CLASH | typeof SAVED

export interface Fighter {
  id: number
  at: Point
  up: boolean
  leaping?: boolean
  saved?: boolean
}

export interface Opponent {
  at: Point
  t?: number
  fights: boolean | number
}

export interface FightSetup {
  mine: () => Fighter
  rival: (id: number) => Opponent | null | undefined
  send: (e: FightEvent) => void
  open?: Clear
  thrown?: (from: number, dir: Point, what: Outcome) => void
  answered?: (id: number, what: Outcome, left: number) => void
  seen?: (from: number, to: number, what: Outcome) => void
}

interface Pounce {
  id: number
  t: number
}

const CROSSING = 350
const LAST_POSE = 1000

const {hypot, round, max, min} = Math,
  whole = (v: unknown, a: number, b: number): v is number =>
    Number.isInteger(v) && (v as number) >= a && (v as number) <= b,
  WIDE = 30_000
const gap = (a: readonly number[], b: readonly number[]) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  three = (a: unknown): a is Point => Array.isArray(a) && a.length === 3 && a.every(n => whole(n, -WIDE, WIDE))

export function createNerve() {
  const s = {
    left: MOST,
    last: -1e15,
    until: -1e15,
    come(t: number, safe = SAFE) {
      s.left = MOST
      s.last = -1e15
      s.until = t + safe
    },
    safe: (t: number): boolean => t < s.until || t - s.last < MERCY,
    take(t: number, leaping = false): Outcome {
      if (s.safe(t) || !s.left) return NOTHING
      s.last = t
      if (leaping) return CLASH
      s.left--
      return s.left ? STRUCK : BEATEN
    },
    heal(t: number, mend = 0): boolean {
      if (!s.left || s.left >= MOST || t - s.last < HEAL - mend * 1000) return false
      s.left++
      s.last = t
      return true
    },
    shift(ms: number) {
      s.last += ms
      s.until += ms
    },
  }
  return s
}
export function passed(a: Point, b: Point, p: Point) {
  const d = b.map((v, i) => v - a[i]),
    l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2,
    k = l ? max(0, min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l)) : 0
  return gap(
    a.map((v, i) => v + d[i] * k),
    p,
  )
}

export function createFight({
  mine,
  rival,
  send,
  open = () => true,
  thrown = () => {},
  answered = () => {},
  seen = () => {},
}: FightSetup) {
  const nerve = createNerve(),
    waiting = new Map<number, Pounce>(),
    received = new Map<number, number>()
  let n = 0
  const settled = new Map<number, number>(),
    spared = new Map<number, number>()
  function challenge(id: number, t: number) {
    settled.delete(id)
    nerve.until = Math.min(nerve.until, t)
  }
  function strike(id: number, at: Point, dir: Point, t: number) {
    challenge(id, t)
    waiting.set(++n, {id, t})
    send({k: 'h', to: id, n, p: at.map(v => round(v * 1e4)) as Point, d: dir.map(v => round(v * 100)) as Point})
  }
  function suffer(from: number, at: Point, dir: Point, t: number): Outcome {
    const m = mine()
    if (!m.up || gap(at, m.at) > FAR) return NOTHING
    spared.delete(from)
    if (t - nerve.last < MERCY || !nerve.left) return NOTHING
    if (m.saved) {
      nerve.last = t
      thrown(from, dir, SAVED)
      return SAVED
    }
    if (settled.get(from)! > t) return NOTHING
    settled.delete(from)
    for (const w of waiting.values()) if (w.id === from && t - w.t <= CROSSING) return nerve.take(t, true)
    const what = nerve.take(t, m.leaping)
    if (what === BEATEN) settled.set(from, t + SETTLED)
    if (what) thrown(from, dir, what)
    return what
  }
  function hear(from: number, e: GameEvent, t: number) {
    if (e.k === 'h') {
      const m = mine()
      if (e.to !== m.id || !whole(e.n, 1, 1e9) || !three(e.p) || !three(e.d)) return
      const r = rival(from)
      if (!r?.fights) return
      if ((received.get(from) || 0) >= e.n) return
      received.set(from, e.n)
      const at = e.p.map(v => v / 1e4) as Point,
        l = hypot(...e.d) || 1
      const plausible =
        (r.t === undefined || Math.abs(t - r.t) <= LAST_POSE) &&
        gap(r.at, at) <= FAR &&
        gap(r.at, m.at) <= FAR &&
        open(r.at, m.at)
      const what = plausible ? suffer(from, at, e.d.map(v => v / l) as Point, t) : NOTHING
      send({k: 'r', to: from, n: e.n, r: what, l: nerve.left})
    } else if (e.k === 'r') {
      if (!whole(e.r, NOTHING, SAVED) || !whole(e.l, 0, MOST) || !whole(e.to, 1, 1e15)) return
      if ((e.r === BEATEN && e.l !== 0) || (e.r === STRUCK && (!e.l || e.l === MOST))) return
      if (e.to !== mine().id) {
        if (e.r) seen(e.to, from, e.r as Outcome)
        return
      }
      const w = waiting.get(e.n)
      if (w?.id !== from) return
      waiting.delete(e.n)
      if (t - w.t > GONE) return
      if (e.r === BEATEN) spared.set(from, t + SETTLED)
      answered(from, e.r as Outcome, e.l)
    }
  }
  function step(t: number, mend?: number) {
    for (const [k, w] of waiting) if (t - w.t > GONE) waiting.delete(k)
    for (const [id, until] of settled) if (t >= until) settled.delete(id)
    for (const [id, until] of spared) if (t >= until) spared.delete(id)
    return nerve.heal(t, mend)
  }
  return {
    nerve,
    challenge,
    strike,
    suffer,
    hear,
    step,
    answer: answered,
    spared: (id: number, t: number) => spared.get(id)! > t,
    forget(id: number, recorded = false) {
      if (recorded) settled.delete(id)
      received.delete(id)
      for (const [k, w] of waiting) if (w.id === id) waiting.delete(k)
    },
    reset() {
      waiting.clear()
    },
    get waiting() {
      return waiting.size
    },
    shift(ms: number) {
      nerve.shift(ms)
      for (const truce of [settled, spared]) for (const [id, until] of truce) truce.set(id, until + ms)
      for (const w of waiting.values()) w.t += ms
    },
  }
}

export type Nerve = ReturnType<typeof createNerve>
export type Fight = ReturnType<typeof createFight>

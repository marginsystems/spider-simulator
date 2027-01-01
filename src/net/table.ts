import type {Vector3} from 'three'
import type {Search} from '../search.ts'
import type {Errand} from './seats.ts'
import type {Catch, Tape} from './tape.ts'
import type {Mode, Point, Snapshot} from './track.ts'
import type {
  BeatEvent,
  ClaimEvent,
  GameEvent,
  PackedBlow,
  PackedDrop,
  PackedDrops,
  PackedFly,
  PackedGuide,
  PackedWeb,
  TableEvent,
  VerdictEvent,
} from './wire.ts'

export const COUNT = 18
export const LONGEST = 1e9,
  STALE = 8e8
export const CALM = 13_000,
  VACANT = 2500
export const AHEAD = 120
export const CONTEST = 150,
  REACH = 0.1,
  FAR = 0.15
export const BEAT = 500,
  FLUSH = 66,
  SILENT = 2000,
  RETRY = 400,
  GIVE_UP = 3000,
  BYTES = 480
export const SUPPLY_MS = 30_000
export const DRY = 20_000
export const SNARED = 12_000
const FRESH_POSE = 350
export const PUT = 0,
  FLY = 1,
  CAUGHT = 2

export type FlyKind = typeof PUT | typeof FLY | typeof CAUGHT
export type Weaver = [id: number, life: number]

export interface Goal {
  home: Point
  up: Point
}

export interface Route extends Goal {
  from?: Point
  time?: number
  arch?: number
}

export interface FlyRecord extends Goal {
  v: number
  kind: FlyKind
  t: number
  dur: number
  by: number
  from: Point
  arch?: number
  fled?: boolean
  web?: Weaver
  retry?: number
}

export interface Blow {
  n: number
  who: number
  t: number
  speed: number
  yaw: number
  at: Point
  locked: Point | null
}

export type Earlier = Pick<Snapshot, 't' | 'at' | 'run'> &
  Partial<Pick<Snapshot, 'mode' | 'over' | 'away' | 'beaten' | 'flat' | 'shield' | 'bionic'>>

export interface Hunter {
  id: number
  life?: number
  recorded?: boolean
  away?: boolean
  hunting?: boolean
  learning?: boolean
  novice?: boolean
  caught?: number
  at: Point
  way?: Point | null
  speed: number
  air: boolean
  level: number
  t?: number
  earlier?: Earlier | null
  mode?: Mode
  down?: boolean
  shield?: boolean
  bionic?: boolean
  web?: Goal | null | false
}

export interface Swoop {
  life: number
  at: Vector3
  air: boolean
  bite: ReturnType<Tape['bite']> | undefined
}

export interface Bite {
  v: number
  t: number
  n: number
  first: number
  sent: number
  extra: Swoop
}

export interface Swing {
  x: number
  z: number
  yaw: number
  top: number
  speed: number
}

export interface RivalCatch extends Catch {
  by: number
}

export interface RivalBlow {
  by: number
  t: number
  at: Point
}

export interface Cast {
  catches?: RivalCatch[]
  blows?: RivalBlow[]
}

export interface TableSetup {
  seat(i: number, how: Errand, away: Point | null, was: FlyRecord | null, goal?: Goal | null): Route | null
  send: (e: TableEvent) => void
  touches?: (i: number, at: Point, t: number) => boolean
  ahead?: (at: Point, way?: Point | null) => Goal | null
  cast?: (at: number) => Cast | null
  exposed?: (at: Point) => boolean
  search?: (
    s: Partial<Search>,
    dt: number,
    covered: boolean,
    ready: boolean,
    at: Point,
    seen: Point,
    free: (x: number, z: number) => boolean,
  ) => Swing | null
  random?: () => number
  won?: (i: number, bite: Bite) => void
  lost?: (i: number, by: number) => void
}

interface Kitchen {
  me: number
  host: number
  term: number
  round: {n: number; start: number}
  flies: (FlyRecord | null)[]
  strike: Blow | null
}

interface Care {
  alarm: number
  stay: number
  wait: number
}

interface Bid {
  id: number
  t: number
}

interface Contact extends Bid {
  life: number
  seen: boolean
}

interface Contest {
  slot: number
  since: number
  all: Map<number, Contact>
}

interface Guide {
  i: number
  life?: number
  v?: number
  next?: number
}

interface Meal {
  life: number | undefined
  caught: number
  since: number
}

interface Nest {
  at: Point
  since: number
  came: number
  life: number | undefined
  seen: number
  peek: number
  last: Point
  hunt: Partial<Search>
}

interface DueCatch extends RivalCatch {
  i: number
  v: number
  need: number
  air: boolean
  goal: Goal
  next: number
  going: boolean
  done: boolean
  got: boolean
}

interface DueBlow extends RivalBlow {
  age: number
  done: boolean
}

const {abs, floor, hypot, max, min, round, sin, sqrt, PI} = Math
const clamp = (v: number, a: number, b: number) => max(a, min(b, v)),
  lerp = (a: number, b: number, k: number) => a + (b - a) * k
const tidy = (v: number) => round(v * 1e4) / 1e4,
  gap = (a: readonly number[], b: readonly number[]) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const whole = (v: unknown, a: number, b: number): v is number =>
    Number.isInteger(v) && (v as number) >= a && (v as number) <= b,
  FIELDS = 15,
  WIDE = 30_000
const TOP = 1e6,
  EARLY = 10_000,
  next = (n: number) => (n >= TOP ? 1 : n + 1)

export function pack(i: number, r: FlyRecord): PackedFly {
  return [
    i,
    r.v,
    r.kind,
    r.t,
    r.dur,
    r.by,
    ...[...r.from, ...r.home].map(v => round(v * 1e4)),
    round(r.up[0] * 100),
    round(r.up[2] * 100),
    round((r.arch || 0) * 1000) * 2 + (r.fled ? 1 : 0),
  ] as PackedFly
}
export function unpack(a: unknown): {i: number; r: FlyRecord} | null {
  if (!Array.isArray(a) || a.length !== FIELDS || !a.every(v => whole(v, -LONGEST, LONGEST))) return null
  const [i, v, kind, t, dur, by] = a as PackedFly,
    p = (a as PackedFly).slice(6, 14),
    way = (a as PackedFly)[14]
  if (
    !whole(i, 0, COUNT - 1) ||
    v < 1 ||
    !whole(kind, PUT, CAUGHT) ||
    dur < 0 ||
    by < 0 ||
    p.some(n => abs(n) > WIDE) ||
    !whole(way, 0, 2001)
  )
    return null
  const x = p[6] / 100,
    z = p[7] / 100
  return {
    i,
    r: {
      v,
      kind: kind as FlyKind,
      t,
      dur,
      by,
      from: p.slice(0, 3).map(n => n / 1e4) as Point,
      home: p.slice(3, 6).map(n => n / 1e4) as Point,
      up: [x, sqrt(max(0, 1 - x * x - z * z)), z],
      arch: floor(way / 2) / 1000,
      fled: way % 2 === 1,
    },
  }
}
export const landed = (r: Pick<FlyRecord, 't' | 'dur'>, t: number) => t >= r.t + r.dur
export function spot(r: Pick<FlyRecord, 't' | 'dur' | 'from' | 'home' | 'arch' | 'fled'>, t: number): Point {
  const k = r.dur ? clamp((t - r.t) / r.dur, 0, 1) : 1,
    u = (1.05 * k * k) / (k + 0.05),
    e = r.fled ? 1 - (1 - u) * (1 - u) : k * k * (3 - 2 * k),
    at = r.home.map((h, n) => lerp(r.from[n], h, e)) as Point
  at[1] += sin(PI * e) * (r.arch || 0)
  return at
}
export const settle = <C extends Bid>(claims: C[]): C =>
  claims.reduce((a, b) => (b.t < a.t || (b.t === a.t && b.id < a.id) ? b : a))
export const SOON = 9000,
  LATE = 1500,
  NEXT_TO = 0.12,
  OFF = 0.06
const SLAM = 75,
  STAY = 500,
  SPOKEN = 5200,
  PEEK = 200
const pace = (ms: number) => round(lerp(0.72, 1.6, clamp(ms / 110_000, 0, 1)) * 100) / 100,
  offTable = (p: Point) => abs(p[0]) > 0.9 || abs(p[2]) > 0.5
export const swatTimes = (speed: number) => ({hover: 1350 / speed, lock: 300 + 140 / speed, rest: 1175})

export function createTable({
  seat,
  send,
  touches,
  ahead = () => null,
  cast = () => null,
  exposed = () => true,
  search = () => null,
  random = Math.random,
  won = () => {},
  lost = () => {},
}: TableSetup) {
  const s: Kitchen = {
    me: 1,
    host: 1,
    term: 0,
    round: {n: 0, start: 0},
    flies: Array<FlyRecord | null>(COUNT).fill(null),
    strike: null,
  }
  let heard = 0,
    last = 0,
    flushed = 0,
    beaten = 0,
    turn = 0,
    ready = 0,
    blows = 0,
    vacant = 0
  let people: Hunter[] = []
  const changed = new Set<number>(),
    bites = new Map<number, Bite>(),
    claims = new Map<number, {at: number; all: Bid[]}>(),
    verdicts = new Map<string, number>(),
    nests = new Map<number, Nest>(),
    guides = new Map<number, Guide>(),
    fed = new Map<number, Meal>(),
    needy = new Set<number>(),
    old = new Set<number>()
  const care = Array.from({length: COUNT}, (): Care => ({alarm: 0, stay: 0, wait: 0}))

  let catches: DueCatch[] = [],
    blowsDue: DueBlow[] = []
  const sent = (i: number) => catches.some(c => c.i === i && !c.done),
    recorded = (id: number) => people.some(p => p.id === id && p.recorded)

  const hosting = () => s.host === s.me,
    running = (t: number) => s.round.n > 0 && t >= s.round.start
  function put(i: number, r: FlyRecord) {
    s.flies[i] = r
    changed.add(i)
    Object.assign(care[i], {alarm: 0, stay: 7000 + random() * 9000, wait: 2300 + random() * 1200})
  }
  const calm = (p: Hunter) => (needy.has(p.id) ? 0.4 : 1)
  const tell = (to: number, e: VerdictEvent): boolean | void =>
    to === s.me ? hear(s.me, e, last) : recorded(to) || send(e)

  const drops = Array<PackedDrop | null>(4).fill(null),
    waiting = Array<Contest | null>(4).fill(null)
  const index = (i: number, slot: number) => i + (slot % 2) * 2
  let shared = false
  function supplies(now: number, hunters: Hunter[], slot: number) {
    for (let i = 0; i < 2; i++) {
      const key = index(i, slot)
      if ((drops[key]?.[0] as number) >= slot) continue
      let pending = waiting[key]
      if (pending && pending.slot !== slot) pending = waiting[key] = null
      if (pending) for (const c of pending.all.values()) c.seen = false
      let eligible = 0
      for (const p of hunters) {
        if (p.recorded || p.down || p.mode === 'reel' || (i ? p.bionic : p.shield) || !whole(p.life, 1, TOP)) continue
        eligible++
        const prior = pending?.all.get(p.id)
        if (prior?.life === p.life) {
          prior.seen = true
          continue
        }
        const a = p.earlier
        let stamp = p.id === s.me ? now : p.t!
        if (
          a &&
          a.run === p.life &&
          !a.over &&
          !a.away &&
          !a.beaten &&
          !a.flat &&
          a.mode !== 'reel' &&
          !(i ? a.bionic : a.shield) &&
          contact(i, slot, a.at, a.t, now)
        )
          stamp = a.t
        else if (!contact(i, slot, p.at, stamp, now)) continue
        if (!pending) pending = waiting[key] = {slot, since: now, all: new Map()}
        pending.all.set(p.id, {id: p.id, life: p.life, t: min(round(stamp), round(now)), seen: true})
      }
      if (!pending) continue
      for (const [id, c] of pending.all) if (!c.seen) pending.all.delete(id)
      if (!pending.all.size) {
        waiting[key] = null
        continue
      }
      if (pending.all.size < eligible && now - pending.since < CONTEST) continue
      const first = settle([...pending.all.values()])
      drops[key] = [slot, first.id, first.life]
      waiting[key] = null
      flushed = beaten = 0
    }
  }
  function contact(i: number, slot: number, pos: Point, stamp: number, now: number) {
    const at = stamp - s.round.start
    return abs(now - stamp) <= FRESH_POSE && floor(at / SUPPLY_MS) === slot && touches!(i, pos, at)
  }
  function suppliesIn(records: PackedDrops, at: number) {
    if (!Array.isArray(records) || records.length !== 2) return
    shared = true
    for (const [i, d] of records.entries()) {
      if (
        !Array.isArray(d) ||
        d.length !== 3 ||
        !whole(d[0], 0, floor((at + FRESH_POSE) / SUPPLY_MS)) ||
        !whole(d[1], 1, 36 ** 8 - 1) ||
        !whole(d[2], 1, TOP)
      )
        continue
      const key = index(i, d[0])
      if (!drops[key] || drops[key][0] < d[0]) drops[key] = d.slice() as PackedDrop
    }
  }
  function drop(i: number, now: number, life: number, previous = false) {
    if (!s.host || (!hosting() && !shared)) return 'taken'
    const at = now - s.round.start,
      slot = floor(at / SUPPLY_MS) - Number(previous)
    if (slot < 0 || (previous && at % SUPPLY_MS > GIVE_UP)) return 'taken'
    const d = drops[index(i, slot)]
    if (!d || d[0] < slot) return 'open'
    return d[0] === slot && d[1] === s.me && d[2] === life ? 'won' : 'taken'
  }

  function arrive(me: number, others: number[], t: number) {
    const alone = !others.length
    waiting.fill(null)
    shared = false
    s.me = me
    s.host = alone ? me : 0
    heard = t
    claims.clear()
    if (!alone) s.term = 0
    if (alone) {
      renumber()
      for (let i = 0; i < COUNT; i++) changed.add(i)
    }
  }
  const renumber = () =>
    s.flies.forEach((r, i) => {
      if ((r?.v as number) > TOP / 2) s.flies[i] = {...r!, v: 1}
    })
  function take(t: number) {
    s.host = s.me
    s.term = min(TOP, s.term + 1)
    heard = t
    renumber()
    claims.clear()
    verdicts.clear()
    nests.clear()
    guides.clear()
    fed.clear()
    ready = max(ready, t + 3000)
    vacant = t - s.round.start + VACANT
    for (let i = 0; i < COUNT; i++) {
      changed.add(i)
      care[i].alarm = 0
      care[i].wait ||= 2300 + random() * 1200
      care[i].stay ||= 7000 + random() * 9000
    }
  }
  function elect(t: number, awake: Hunter[], slept: boolean) {
    const here = awake.some(p => p.id === s.me),
      gone = s.host && !awake.some(p => p.id === s.host)
    if (hosting()) {
      if (!here) s.host = 0
      return
    }
    if (here && awake.length === 1) return take(t)
    if (gone && (!here || slept)) {
      s.host = 0
      return
    }
    if (!(gone || t - heard > SILENT) || !here) return
    if (min(...awake.filter(p => p.id !== s.host).map(p => p.id)) === s.me || t - heard > SILENT * 2) take(t)
    else if (gone) s.host = 0
  }

  function begin(t: number, alone: boolean, fresh: Hunter | undefined) {
    drops.fill(null)
    waiting.fill(null)
    s.round = {n: next(s.round.n), start: round(t)}
    s.strike = null
    claims.clear()
    verdicts.clear()
    nests.clear()
    guides.clear()
    fed.clear()
    ready = t + 6000
    catches = []
    blowsDue = []
    for (let i = 0; i < COUNT; i++) s.flies[i] = null
    if (alone) invite(0)
    else vacant = VACANT
    const first: DueCatch[] = [],
      guide = fresh && ahead(fresh.at)
    for (const c of [...catches].sort((a, b) => a.need - b.need))
      if (!c.air && c.need < SOON && first.length < COUNT / 2 && !first.some(o => gap(o.goal.home, c.goal.home) < 0.05))
        first.push(c)
    const last = COUNT - 1
    for (let i = 0; i < COUNT; i++) {
      const c = first[i],
        {home, up} = seat(i, 'place', null, null, (i === last && guide) || c?.goal)!,
        h = home.map(tidy) as Point
      if (c) {
        c.i = i
        c.v = 1
      }
      put(i, {v: 1, kind: PUT, t: 0, dur: 0, by: 0, from: h, home: h, up})
      if (i === last && guide) lead(fresh!, i, 0)
    }
  }
  function invite(at: number) {
    vacant = at + VACANT
    const {catches: all = [], blows: due = []} = cast(at) || {}
    blowsDue = due.map(b => ({...b, age: b.t, t: b.t + at, done: false}))
    catches = all.map((c): DueCatch => {
      const air = !c.sits && offTable(c.from),
        need = at + (c.sits ? c.t : c.t - c.trip * c.dur)
      return {
        ...c,
        t: c.t + at,
        i: -1,
        v: 0,
        need,
        air,
        goal: c.sits ? {home: c.home, up: c.up} : {home: c.from, up: [0, 1, 0]},
        next: 0,
        going: false,
        done: false,
        got: false,
      }
    })
  }
  function fly(i: number, t: number, how: Errand, away: Point | null, by: number, goal?: Goal) {
    const was: Partial<FlyRecord> & Pick<FlyRecord, 'v'> = s.flies[i] || {v: 0},
      c = care[i],
      way = seat(i, how, away, was as FlyRecord, goal)
    if (!way) {
      if (!goal) {
        c.alarm = 0
        c.stay = 1000 + random() * 2000
        c.wait += 300
      }
      return false
    }
    const from = (way.from || was.home || way.home).map(tidy) as Point,
      home = way.home.map(tidy) as Point
    put(i, {
      v: was.v + 1,
      kind: FLY,
      t: round(t + AHEAD),
      dur: round(1000 * (way.time || 0.7 + gap(from, home) * 1.1)),
      by,
      from,
      home,
      up: way.up,
      arch: way.arch || 0,
      fled: how === 'flee',
    })
    return true
  }
  function hungry(t: number, hunters: Hunter[]) {
    needy.clear()
    for (const p of hunters)
      if (!p.recorded) {
        const f = fed.get(p.id)
        if (whole(p.caught, 0, LONGEST) && (!f || f.life !== p.life || f.caught !== p.caught))
          fed.set(p.id, {life: p.life, caught: p.caught, since: t})
        if (p.learning || p.novice || t - (fed.get(p.id)?.since as number) > DRY) needy.add(p.id)
      }
    for (const id of fed.keys()) if (!people.some(p => p.id === id)) fed.delete(id)
  }
  function lead(p: Hunter, i: number, t: number) {
    guides.set(p.id, {life: p.life, i, v: s.flies[i]?.v, next: t + 2500})
    if (i >= 0) care[i].stay = 45_000
  }
  const guided = (i: number) => [...guides.values()].some(g => g.i === i && g.v === s.flies[i]!.v)
  function guide(t: number, hunters: Hunter[]) {
    hungry(t, hunters)
    for (const p of hunters)
      if (needy.has(p.id) && !p.air && p.level > 0.9) {
        const g = guides.get(p.id),
          r = g && s.flies[g.i]
        if (
          g &&
          g.life === p.life &&
          (t < g.next! || (r && r.v === g.v && !claims.has(g.i) && gap(r.home, p.at) < 0.4))
        )
          continue
        const goal = ahead(p.at, p.way)
        lead(p, -1, t)
        if (goal)
          for (const i of spare(goal, t, hunters))
            if (go(i, t, goal)) {
              lead(p, i, t)
              break
            }
      }
    for (const id of guides.keys()) if (!needy.has(id)) guides.delete(id)
  }
  const webs = new WeakMap<Goal, number>()
  function belongs(r: FlyRecord | null, p: Hunter) {
    return r?.web && r.web[0] === p.id && r.web[1] === p.life && p.web && gap(r.home, p.web.home) < 0.001
  }
  function snare(t: number, hunters: Hunter[]) {
    for (const p of hunters) {
      const web = p.web
      if (!web || p.recorded || !whole(p.life, 1, TOP) || !whole(p.id, 1, 36 ** 8 - 1)) continue
      if (!webs.has(web)) webs.set(web, t + 1000)
      if (t < webs.get(web)!) continue
      if (s.flies.some(r => belongs(r, p))) {
        webs.set(web, Infinity)
        continue
      }
      webs.set(web, t + 1500)
      for (const i of spare(web, t, hunters))
        if (go(i, t, web)) {
          s.flies[i]!.web = [p.id, p.life]
          webs.set(web, Infinity)
          break
        }
    }
  }
  const stuck = (r: FlyRecord, t: number, hunters: Hunter[]) =>
    r.web && t < r.t + r.dur + SNARED && hunters.some(p => belongs(r, p))
  function tend(dt: number, t: number, hunters: Hunter[]) {
    for (let i = 0; i < COUNT; i++) {
      const r = s.flies[i],
        c = care[i],
        held = sent(i)
      if (claims.has(i)) continue
      if (!r) {
        if ((c.wait -= dt * 1000) < 0) fly(i, t, 'arrive', null, 0)
        continue
      }
      if (r.kind === CAUGHT) {
        if (t > r.t + c.wait) fly(i, t, 'arrive', null, 0)
        continue
      }
      if (!landed(r, t)) continue
      if (r.web) {
        if (!stuck(r, t, hunters) && t >= (r.retry || 0) && !fly(i, t, 'leave', null, 0)) r.retry = t + 1000
        continue
      }
      if (!held && (c.stay -= dt * 1000) < 0) {
        fly(i, t, 'leave', null, 0)
        continue
      }
      let rate = -0.8,
        who: Hunter | null = null
      const kept = held || guided(i)
      for (const p of hunters)
        if (!p.air && !(p.level < -0.3) && !(kept && p.recorded)) {
          const d = gap(r.home, p.at),
            k = d < 0.12 && p.speed > 0.06 ? (1 - d / 0.15) * 5 * calm(p) : d < 0.035 ? 2 * calm(p) : -0.8
          if (k > rate) {
            rate = k
            who = p
          }
        }
      c.alarm = max(0, c.alarm + dt * rate)
      if (c.alarm > 1) fly(i, t, 'flee', who!.at, who!.id)
    }
  }
  function lure(c: DueCatch, t: number, hunters: Hunter[]) {
    if (
      near(c.goal.home, NEXT_TO, hunters) ||
      catches.some(o => o !== c && o.i >= 0 && !o.done && gap(o.goal.home, c.goal.home) < 0.04)
    )
      return
    for (const i of spare(c.goal, t, hunters))
      if (go(i, t, c.goal)) {
        c.i = i
        c.v = s.flies[i]!.v
        return
      }
  }
  const near = (at: Point, far: number, hunters: Hunter[]) => hunters.some(p => !p.recorded && gap(p.at, at) < far),
    go = (i: number, t: number, goal: Goal) =>
      fly(i, t, s.flies[i]!.kind === CAUGHT ? 'arrive' : 'leave', null, 0, goal)
  function spare(goal: Goal, t: number, hunters: Hunter[]) {
    const free: {i: number; far: number}[] = []
    s.flies.forEach((r, i) => {
      if (!r || claims.has(i) || sent(i) || guided(i)) return
      const gone = r.kind === CAUGHT
      if (gone ? t > r.t + 1900 : !r.web && landed(r, t) && care[i].alarm < 0.2 && !near(r.home, 0.25, hunters))
        free.push({i, far: gone ? 0 : gap(r.home, goal.home)})
    })
    return free
      .sort((a, b) => a.far - b.far)
      .slice(0, 3)
      .map(f => f.i)
  }
  function replay(t: number, now: number, hunters: Hunter[]) {
    for (const c of catches) {
      if (c.done) continue
      const r = c.i < 0 ? null : s.flies[c.i]
      if (r && (r.v !== c.v || claims.has(c.i))) {
        c.i = -1
        c.done = c.going
        continue
      }
      if (!r) {
        if (t > c.need - (c.air ? AHEAD : LATE)) {
          const i = c.air
            ? s.flies.findIndex((r, i) => r?.kind === CAUGHT && t > r.t + 1900 && !claims.has(i) && !sent(i))
            : -1
          if (i < 0) {
            c.done = true
            continue
          }
          c.i = i
          c.v = s.flies[i]!.v
        } else {
          if (!c.air && t > c.need - SOON && t > c.next) {
            c.next = t + 350
            lure(c, t, hunters)
          }
          continue
        }
      }
      if (!c.sits && !c.going && t >= c.need - AHEAD) {
        c.going = true
        put(c.i, {
          v: ++c.v,
          kind: FLY,
          t: round(c.need),
          dur: round(c.dur),
          by: 0,
          from: c.from.map(tidy) as Point,
          home: c.home.map(tidy) as Point,
          up: c.up,
          arch: c.arch,
          fled: c.fled,
        })
      }
      if (t < c.t) continue
      c.done = true
      const p = people.find(p => p.id === c.by)
      if (p?.hunting && gap(p.at, spot(s.flies[c.i]!, t)) < OFF) claim(c.by, c.i, c.v, t, now, people)
    }
  }
  function claim(id: number, i: number, v: number, bite: number, now: number, people: Hunter[]): boolean | void {
    const r = s.flies[i],
      t = now - s.round.start,
      key = i + '.' + v
    if (!r) return
    if (verdicts.has(key)) return tell(id, {k: 'v', to: id, i, v, by: verdicts.get(key)!})
    const known = r.kind !== CAUGHT && (r.v === v || (r.v === v + 1 && r.kind === FLY && bite <= r.t)),
      p = people.find(p => p.id === id)
    if (!known || bite < 0 || bite > LONGEST || !p?.at || gap(p.at, spot(r, bite)) > FAR)
      return tell(id, {k: 'v', to: id, i, v, by: r.kind === CAUGHT ? r.by : 0})
    if (!claims.has(i)) claims.set(i, {at: t, all: []})
    const {all} = claims.get(i)!
    if (!all.some(c => c.id === id)) all.push({id, t: clamp(bite, t - 800, t)})
  }
  function judge(t: number, hunters: Hunter[]) {
    for (const [i, {at, all}] of claims) {
      const r = s.flies[i]!,
        first = settle(all),
        by = first.id,
        place = spot(r, first.t)
      if (
        t - at < CONTEST &&
        hunters.some(p => !p.recorded && !all.some(c => c.id === p.id) && gap(p.at, place) < REACH)
      )
        continue
      verdicts.set(i + '.' + r.v, by)
      if (r.kind === FLY) verdicts.set(i + '.' + (r.v - 1), by)
      if (verdicts.size > 128) verdicts.delete(verdicts.keys().next().value!)
      const c = catches.find(c => c.by === by && c.i === i && c.v === r.v)
      if (c) c.got = true
      const silk = stuck(r, first.t, hunters) && gap(place, r.home) <= 0.014 && !recorded(by)
      const home = silk ? r.home : (place.map(tidy) as Point)
      claims.delete(i)
      put(i, {v: r.v + 1, kind: CAUGHT, t: round(t), dur: 0, by, from: home, home, up: r.up})
      if (silk) s.flies[i]!.web = r.web
    }
  }
  function hunt(now: number, hunters: Hunter[]) {
    for (const b of blowsDue)
      if (!b.done) {
        const t = now - s.round.start,
          speed = pace(b.age),
          {hover, lock, rest} = swatTimes(speed),
          start = b.t - SLAM - lock - hover
        if (t < start - SPOKEN) continue
        if (t < start - AHEAD) return
        b.done = true
        if (!people.some(p => p.id === b.by && p.hunting) || hunters.some(p => p.learning && gap(p.at, b.at) < 0.25))
          continue
        s.strike = {
          n: (blows = next(blows)),
          who: b.by,
          t: round(max(start, t)),
          speed,
          yaw: round((random() - 0.5) * 90) / 100,
          at: b.at.map(tidy) as Point,
          locked: null,
        }
        ready = now + AHEAD + hover + lock + rest + 3000
        beaten = 0
        return
      }
    let worst: Hunter | null = null,
      most = 1,
      age = 0,
      blind: (Swing & {id: number}) | null = null
    for (const p of hunters)
      if (!p.recorded) {
        let n = nests.get(p.id)
        if (!n || n.life !== p.life)
          nests.set(
            p.id,
            (n = {at: p.at, since: now, came: now, life: p.life, seen: now, peek: now, last: p.at, hunt: {}}),
          )
        if (gap(n.at, p.at) > 0.16 || now - n.seen > 500) {
          n.at = p.at
          n.since = now
        }
        n.seen = now
        if (p.learning) n.came = n.since = now
        const alive = now - n.came,
          k = clamp(alive / 90_000, 0, 1),
          over = (now - n.since) / lerp(7000, 3400, k),
          onTop = abs(p.at[0]) < 0.86 && abs(p.at[2]) < 0.48 && p.at[1] > -0.005
        if (now - n.peek >= PEEK && !blind) {
          const covered = onTop && ((!p.air && p.level <= 0.5) || !exposed(p.at))
          if (!covered) n.last = p.at
          const found = search(
            n.hunt,
            min(now - n.peek, 1000) / 1000,
            covered && alive >= CALM && !p.learning,
            now >= ready,
            p.at,
            n.last,
            (x, z) => !hunters.some(o => o.learning && hypot(o.at[0] - x, o.at[2] - z) < 0.25),
          )
          n.peek = now
          if (n.hunt.seen) {
            n.at = p.at
            n.since = now - 1e5
          }
          if (found) blind = {id: p.id, ...found}
        }
        if (alive >= CALM && over > most && !p.air && p.level > 0.5 && onTop && exposed(p.at)) {
          worst = p
          most = over
          age = alive
        }
      }
    for (const id of nests.keys()) if (!people.some(p => p.id === id)) nests.delete(id)
    if (blind) {
      const {id, x, z, top, yaw, speed} = blind,
        {hover, lock} = swatTimes(speed),
        at = [x, top, z].map(tidy) as Point
      s.strike = {
        n: (blows = next(blows)),
        who: id,
        t: round(now - s.round.start + AHEAD),
        speed,
        yaw: round(yaw * 100) / 100,
        at,
        locked: at,
      }
      ready = now + AHEAD + hover + lock + SLAM + STAY + 300
      beaten = 0
      return
    }
    if (!worst || now < ready) return
    const speed = pace(age),
      {hover, lock, rest} = swatTimes(speed)
    s.strike = {
      n: (blows = next(blows)),
      who: worst.id,
      t: round(now - s.round.start + AHEAD),
      speed,
      yaw: round((random() - 0.5) * 90) / 100,
      at: worst.at.map(tidy) as Point,
      locked: null,
    }
    ready = now + AHEAD + hover + lock + rest + lerp(6000, 3000, clamp(age / 90_000, 0, 1))
    nests.get(worst.id)!.since = now
    beaten = 0
  }

  const strikeOut = () => {
    const k = s.strike
    return (
      k &&
      ([
        k.n,
        k.who,
        k.t,
        round(k.speed * 100),
        round(k.yaw * 100),
        ...k.at.map(v => round(v * 1e4)),
        ...(k.locked || []).map(v => round(v * 1e4)),
      ] as PackedBlow)
    )
  }
  function strikeIn(a: PackedBlow, at: number) {
    if (
      !Array.isArray(a) ||
      (a.length !== 8 && a.length !== 11) ||
      !a.every(v => whole(v, -LONGEST, LONGEST)) ||
      !whole(a[0], 1, TOP) ||
      a[2] > at + EARLY ||
      !whole(a[3], 50, 300) ||
      a.slice(5).some(v => abs(v) > WIDE)
    )
      return
    blows = max(blows, a[0])
    const locked = a.length === 11 ? (a.slice(8).map(v => v / 1e4) as Point) : null
    if (s.strike?.n === a[0]) s.strike.locked ||= locked
    else
      s.strike = {
        n: a[0],
        who: a[1],
        t: a[2],
        speed: a[3] / 100,
        yaw: a[4] / 100,
        at: a.slice(5, 8).map(v => v / 1e4) as Point,
        locked,
      }
  }
  function flush(t: number) {
    if (t - flushed < FLUSH || (!changed.size && t - beaten < BEAT)) return
    const e: BeatEvent = {k: 'b', h: s.term, n: s.round.n, s: s.round.start, f: []},
      k = strikeOut()
    if (k) e.w = k
    if (touches) {
      const at = t - s.round.start,
        slot = floor(at / SUPPLY_MS)
      const pair = (n: number) =>
        [0, 1].map(i => {
          const d = drops[index(i, n)]
          return d?.[0] === n ? d : null
        }) as PackedDrops
      e.d = pair(slot)
      if (slot > 0 && at % SUPPLY_MS <= GIVE_UP) {
        const previous = pair(slot - 1)
        if (previous.some(Boolean)) e.p = previous
      }
    }
    const g = [...guides].filter(([, g]) => g.i >= 0).map(([id, g]): PackedGuide => [id, g.i])
    if (g.length) e.g = g
    let size = JSON.stringify(e).length
    const add = (i: number) => {
      const r = s.flies[i]
      if (!r) return true
      const a = pack(i, r),
        y: PackedWeb | undefined = r.web && [i, ...r.web]
      const n = JSON.stringify(a).length + 1 + (y ? JSON.stringify(y).length + (e.y ? 1 : 7) : 0)
      if (size + n > BYTES) return false
      size += n
      e.f.push(a)
      if (y) (e.y ||= []).push(y)
      return true
    }
    const sent = new Set<number>()
    for (const i of [...changed].sort((a, b) => a - b)) {
      if (!add(i)) break
      changed.delete(i)
      sent.add(i)
    }
    if (!changed.size)
      for (let n = 0; n < COUNT; n++) {
        const i = turn % COUNT
        if (!sent.has(i) && !add(i)) break
        turn++
      }
    flushed = t
    beaten = t
    send(e)
  }
  function hear(from: number, e: GameEvent, t: number): void {
    if (e.k === 'b') {
      if (
        !whole(e.h, 0, TOP) ||
        !whole(e.n, 0, TOP) ||
        !whole(e.s, 0, t + EARLY) ||
        !Array.isArray(e.f) ||
        from === s.me
      )
        return
      if (s.host && (e.h < s.term || (e.h === s.term && from > s.host))) return
      const anew = e.h !== s.term || from !== s.host
      s.host = from
      s.term = e.h
      heard = t
      if (anew) {
        claims.clear()
        changed.clear()
        for (let i = 0; i < COUNT; i++) old.add(i)
      }
      if (anew) {
        waiting.fill(null)
        shared = false
      }
      if (e.n !== s.round.n || e.s !== s.round.start) {
        if (e.n !== s.round.n || abs(e.s - s.round.start) > 1000) {
          s.flies.fill(null)
          s.strike = null
          verdicts.clear()
          drops.fill(null)
        }
        s.round = {n: e.n, start: e.s}
      }
      if (touches) {
        suppliesIn(e.d!, t - e.s)
        if (e.p) suppliesIn(e.p, t - e.s)
      }
      const websIn = new Map<number, Weaver>()
      if (Array.isArray(e.y))
        for (const y of e.y.slice(0, COUNT))
          if (
            Array.isArray(y) &&
            y.length === 3 &&
            whole(y[0], 0, COUNT - 1) &&
            whole(y[1], 1, 36 ** 8 - 1) &&
            whole(y[2], 1, TOP)
          )
            websIn.set(y[0], y.slice(1) as Weaver)
      for (const a of e.f.slice(0, COUNT)) {
        const got = unpack(a)
        if (
          got &&
          got.r.v <= TOP &&
          got.r.dur <= EARLY &&
          got.r.t <= t - e.s + EARLY &&
          (old.delete(got.i) || !s.flies[got.i] || got.r.v > s.flies[got.i]!.v)
        ) {
          if (got.r.kind !== PUT && websIn.has(got.i)) {
            got.r.web = websIn.get(got.i)
            const owner = people.find(p => belongs(got.r, p))
            if (owner) webs.set(owner.web as Goal, Infinity)
          }
          s.flies[got.i] = got.r
          care[got.i].wait = care[got.i].stay = 0
        }
      }
      if (e.w) strikeIn(e.w, t - e.s)
      guides.clear()
      if (Array.isArray(e.g))
        for (const g of e.g.slice(0, COUNT))
          if (Array.isArray(g) && whole(g[0], 1, 1e15) && whole(g[1], 0, COUNT - 1)) guides.set(g[0], {i: g[1]})
    } else if (e.k === 'c') {
      if (
        hosting() &&
        e.n === s.round.n &&
        whole(e.i, 0, COUNT - 1) &&
        whole(e.v, 1, 1e6) &&
        whole(e.t, -LONGEST, LONGEST)
      )
        claim(from, e.i, e.v, e.t, t, people)
    } else if (e.k === 'v' && from === s.host && e.to === s.me) {
      const b = bites.get(e.i)
      if (b && b.n === s.round.n && b.v === e.v) end(e.i, b, e.by)
    } else if (
      e.k === 'l' &&
      s.strike?.n === e.n &&
      from === s.strike!.who &&
      Array.isArray(e.at) &&
      e.at.length === 3 &&
      e.at.every(v => whole(v, -WIDE, WIDE))
    )
      s.strike!.locked ||= e.at.map(v => v / 1e4) as Point
  }

  function end(i: number, b: Bite, by: number) {
    bites.delete(i)
    if (by === s.me) won(i, b)
    else lost(i, by)
  }
  function bite(i: number, t: number, extra?: Swoop) {
    const r = s.flies[i]
    if (!r || bites.has(i)) return false
    bites.set(i, {v: r.v, t: round(t - s.round.start), n: s.round.n, first: t, sent: -1e15, extra: extra!})
    return true
  }
  function chase(t: number) {
    for (const [i, b] of bites) {
      const r = s.flies[i]
      if (b.n !== s.round.n) end(i, b, 0)
      else if (r && r.v > b.v && (r.kind === CAUGHT || r.kind === PUT || r.t < b.t))
        end(i, b, r.kind === CAUGHT ? r.by : 0)
      else if (t - b.first > GIVE_UP) end(i, b, 0)
      else if (t - b.sent > RETRY && s.host) {
        b.sent = t
        const e: ClaimEvent = {k: 'c', n: b.n, i, v: b.v, t: b.t}
        if (hosting()) claim(s.me, i, b.v, b.t, t, people)
        else send(e)
      }
    }
  }
  function lock(n: number, at: Point) {
    if (s.strike?.n !== n || (s.strike.who !== s.me && !recorded(s.strike.who)) || s.strike.locked) return
    const w = at.map(v => round(v * 1e4)) as Point
    s.strike.locked = w.map(v => v / 1e4) as Point
    send({k: 'l', n, at: w})
  }

  function step(t: number, crowd: Hunter[]) {
    const dt = clamp(t - last, 0, 100) / 1000,
      slept = t - last > 1000
    if (slept) heard = max(heard, t)
    last = t
    people = crowd
    const live = crowd.filter(p => !p.recorded)
    elect(
      t,
      live.filter(p => !p.away),
      slept,
    )
    if (hosting()) {
      const hunters = crowd.filter(p => p.hunting && !p.away),
        alone = live.length === 1,
        mine = hunters.some(p => p.id === s.me)
      if (s.round.n ? t - s.round.start > STALE || s.round.start > t + EARLY : hunters.some(p => !p.recorded))
        begin(
          t,
          alone && mine,
          hunters.find(p => p.learning && !p.recorded),
        )
      const at = t - s.round.start
      if (!alone || crowd.length > 1) vacant = at + VACANT
      else if (mine && at >= vacant && running(t)) invite(at)
      if (running(t)) {
        if (touches) {
          const slot = floor(at / SUPPLY_MS)
          if (slot && at % SUPPLY_MS <= GIVE_UP) supplies(t, hunters, slot - 1)
          supplies(t, hunters, slot)
        }
        judge(at, hunters)
        replay(at, t, hunters)
        guide(at, hunters)
        snare(at, hunters)
        tend(dt, at, hunters)
        hunt(t, hunters)
      }
    } else waiting.fill(null)
    chase(t)
    if (hosting()) flush(t)
  }
  return Object.assign(s, {
    step,
    hear,
    arrive,
    bite,
    lock,
    drop,
    hosting,
    running,
    biting: (i: number) => bites.has(i),
    guiding: (id: number) => guides.get(id)?.i ?? -1,
    earned: (id: number) =>
      catches.reduce((a, c) => (c.by === id && c.got ? {score: a.score + c.points, caught: a.caught + 1} : a), {
        score: 0,
        caught: 0,
      }),
    dismiss(id: number) {
      for (const c of catches) if (c.by === id && !c.done) c.done = true
      blowsDue = blowsDue.filter(b => b.by !== id)
    },
    greet() {
      for (let i = 0; i < COUNT; i++) changed.add(i)
    },
    shift(ms: number) {
      if (hosting() && s.round.n) s.round.start = round(s.round.start + ms)
      last += ms
      heard += ms
      ready += ms
      flushed = beaten = 0
      for (const b of bites.values()) {
        b.first += ms
        b.sent += ms
      }
      for (const n of nests.values()) {
        n.since += ms
        n.came += ms
        n.seen += ms
        n.peek += ms
      }
    },
  })
}

export type Table = ReturnType<typeof createTable>

import {Vector3} from 'three'
import {present, PRESENT_MS} from './track.ts'
import {LIFE as SECONDS, WEAVE_LEVEL, GRACE} from '../return-line.ts'
import {HANG} from '../line-path.ts'
import {createSway} from '../sway.ts'
import type {SilkLine, Strand, Sway} from '../sway.ts'
import type {Motion, Pose, Riding, Sample, Snapshot, Track} from './track.ts'
import type {GameEvent, SilkEvent} from './wire.ts'

export interface SharedLine extends Strand {
  sway: Sway
  path: string
  run: number
  local: boolean
  until: number
  at: Vector3
  glow: number
  left?: number
  age?: number
  grip?: Vector3 | null
}

export type VisibleLine = SharedLine & {left: number; age: number}

export interface LineOwner {
  here?: boolean
  recorded?: boolean
  street?: Pick<Track<Sample>, 'newest'> | null
  state?:
    | (Pick<Snapshot, 'here' | 't' | 'run' | 'level'> &
        Partial<Pick<Snapshot, 'away' | 'over' | 'beaten' | 'flat'>> & {riding?: Partial<Riding> | null})
    | null
  silk?: SharedLine | null
  silkStamp?: number
  body?: {
    pose?: {run?: number; riding?: Partial<Riding> | null} | null
    riding?: {line?: SilkLine; grip: Vector3} | null
  } | null
}

type Climb = Pick<Riding, 't' | 'distance'>
type NearSilk = Partial<Pick<Pose, 'mode' | 'reach'> & Pick<Motion, 'soon'>> & {
  riding?: (Climb & Partial<Riding>) | null
}

const MAX = 48,
  SCALE = 10000,
  LIFE = SECONDS * 1000,
  REPEAT = 2000
const {round, min, max} = Math

function encode(points: Vector3[] | undefined) {
  if (!Array.isArray(points) || points.length < 2 || points.length > MAX) return ''
  const data = new DataView(new ArrayBuffer(6 * points.length))
  let offset = 0
  for (const point of points)
    for (const n of [point.x, point.y, point.z]) {
      if (!Number.isFinite(n) || Math.abs(n) > 1.6) return ''
      data.setInt16(offset, round(n * SCALE))
      offset += 2
    }
  return btoa(String.fromCharCode(...new Uint8Array(data.buffer)))
}

function decode(path: string): Strand | null {
  if (
    typeof path !== 'string' ||
    path.length > 8 * MAX ||
    path.length < 16 ||
    path.length % 8 ||
    /[^A-Za-z0-9+/]/.test(path)
  )
    return null
  const data = new DataView(Uint8Array.from(atob(path), c => c.charCodeAt(0)).buffer),
    points: Vector3[] = []
  const read = (i: number) => data.getInt16(i) / SCALE
  const size: number[] = []
  let length = 0
  for (let i = 0; i < data.byteLength; i += 6) {
    const p = new Vector3(read(i), read(i + 2), read(i + 4))
    if (max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) > 1.6) return null
    const last = points.at(-1)
    if (last) {
      if (last.equals(p)) continue
      length += last.distanceTo(p)
      if (length > 0.81) return null
    }
    points.push(p)
    size.push(length)
  }
  return length >= 0.003 ? {points, size, length} : null
}

const u = new Vector3()
export function along(sway: Pick<Sway, 'length' | 'points' | 'near' | 'along'>, ride: Climb, hold: Vector3) {
  const {length, points} = sway,
    d = min(length, ride.distance),
    rough = ride.t * length,
    {a} = sway.near(hold, hold)
  const by = (v: number) => (Math.abs(length - 2 * d) < 0.03 ? Math.abs(v - a) : Math.abs(v - rough)),
    s = by(d) <= by(length - d) ? d : length - d
  if (s < 0.0015) {
    const off = u.subVectors(hold, points[0]).dot(sway.along(0, v))
    if (off < 0) return max(-0.015, off)
  }
  if (s > length - 0.0015) {
    const off = u.subVectors(hold, points.at(-1)!).dot(sway.along(length, v))
    if (off > 0) return length + min(0.015, off)
  }
  return min(length, max(0, min(s + 0.0012, max(s - 0.0012, a))))
}
const v = new Vector3()

const hold = new Vector3(),
  point = new Vector3()
export function riderLine(
  lines: Iterable<Pick<SharedLine, 'sway'>>,
  pose: NearSilk,
  body: {pos: Vector3; up: Vector3},
  last?: SilkLine | null,
) {
  const ride = pose.riding
  if (!ride && !(pose.mode === 'air' && (pose.reach || pose.soon))) return null
  hold.copy(body.pos)
  if (ride) hold.addScaledVector(body.up, 0.0028 * (ride.charge || 0) - HANG)
  let best: Sway | null = null,
    score = 0.06
  for (const {sway} of lines) {
    const {length} = sway
    let error
    if (ride) {
      const a = ride.t * length
      const mismatch = min(Math.abs(a - ride.distance), Math.abs(length - a - ride.distance))
      error = sway.rest(a, point).distanceTo(hold) + mismatch
      if (sway === last) error -= 0.003
    } else error = sway.reach(hold, hold).d
    if (error < score) {
      best = sway
      score = error
    }
  }
  return best
}

const active = (r: LineOwner | undefined, now: number) =>
  r?.here &&
  !r.recorded &&
  !r.street &&
  (r.state?.level as number) >= WEAVE_LEVEL &&
  present(r.state!, now) &&
  !r.state!.over &&
  !r.state!.beaten &&
  !r.state!.flat

export function createLines(rivals: Map<number, LineOwner>, send?: (e: SilkEvent) => boolean | number) {
  let source: Vector3[] | undefined,
    path = '',
    left = 0,
    previous = '',
    sent = -Infinity,
    due = 0
  const visible: VisibleLine[] = []
  function show(line: Pick<Strand, 'points'> | null | undefined, seconds?: number) {
    const points = line?.points
    if (source !== points) {
      source = points
      path = encode(points)
    }
    left = path && Number.isFinite(seconds) ? round(max(0, min(LIFE, seconds! * 1000))) : 0
  }
  function step(now: number, run: number) {
    if (now - sent < 500) return
    if (path && !left) return
    const current = left ? path : ''
    if (current === previous && (!current || now < due)) return
    sent = now
    if (send!({k: 'silk', run, at: round(now), left, path: current})) {
      previous = current
      due = now + REPEAT
    }
  }
  function hear(from: number, e: GameEvent | null | undefined, now: number) {
    if (e?.k !== 'silk') return
    const r = rivals.get(from)!
    if (
      !active(r, now) ||
      e.run !== r.state!.run ||
      !Number.isInteger(e.at) ||
      Math.abs(now - e.at) >= PRESENT_MS ||
      e.at <= r.silkStamp! ||
      !Number.isInteger(e.left) ||
      e.left < 0 ||
      e.left > LIFE
    )
      return
    if (!e.left && e.path === '') {
      r.silk = null
      r.silkStamp = e.at
      return
    }
    if (e.at + e.left <= now || !e.left) return
    let line = r.silk
    if (!line || line.path !== e.path || line.run !== e.run) {
      const shape = decode(e.path)
      if (!shape) return
      line = r.silk = {
        ...shape,
        sway: createSway(shape),
        path: e.path,
        run: e.run,
        local: false,
        until: Infinity,
        at: new Vector3(),
        glow: 0,
      }
    }
    line.until = min(line.until, e.at + e.left, now + LIFE)
    r.silkStamp = e.at
  }
  function read(now: number) {
    visible.length = 0
    for (const r of rivals.values()) {
      const line = r.silk
      if (!line) continue
      const finishing = (r.state?.riding || line.sway.loaded || line.grip) && now - line.until < GRACE * 1000
      if (
        !active(r, now) ||
        r.state!.run !== line.run ||
        now - r.silkStamp! >= PRESENT_MS ||
        (now >= line.until && !finishing)
      ) {
        r.silk = null
        continue
      }
      line.left = max(0, (line.until - now) / 1000)
      line.age = (now - line.until + LIFE) / 1000
      line.grip =
        r.body?.pose?.run === line.run &&
        r.body.pose.riding &&
        (!r.body.riding?.line || r.body.riding.line === line.sway)
          ? r.body.riding?.grip || null
          : null
      visible.push(line as VisibleLine)
    }
    return visible
  }
  function reset() {
    sent = -Infinity
    due = 0
    previous = ''
    for (const r of rivals.values()) {
      r.silk = null
      r.silkStamp = undefined
    }
  }
  return {
    show,
    step,
    hear,
    read,
    reset,
    greet() {
      due = 0
    },
  }
}

export type Lines = ReturnType<typeof createLines>

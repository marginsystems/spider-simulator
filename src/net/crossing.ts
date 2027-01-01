import {createRaid} from '../../adventure/raiders.ts'
import {BYTES} from './table.ts'
import type {RaidEvent, RaidPose} from '../../adventure/raiders.ts'
import type {Point, Snapshot} from './track.ts'
import type {PackedContact, RaidPacket} from './wire.ts'

export type StreetPose = Snapshot & {seq: number; leaping: boolean}
export type Passer = Pick<StreetPose, 't' | 'at' | 'seq' | 'leaping'> & {id: number; over?: boolean; away?: boolean}
export interface Room {
  me: number
  host?: number
  term: number
  hosting(): boolean
}

const OFFSET = 2.75,
  FIRST = 1.95
const kinds: RaidEvent['kind'][] = ['hit', 'win', 'bump']
const whole = (v: number, lo: number, hi: number) => Number.isSafeInteger(v) && v >= lo && v <= hi
const {round, max, min, hypot} = Math

export function streetPose(at: Point, seq: number, leaping: boolean) {
  const wide = at[0] < -0.78 || at[0] > 1.23 || at[2] > 3.94
  const point: Point = wide ? [3 + at[0] * 0.44, 2 + at[1], 0.64 * at[2]] : [at[0] + OFFSET, at[1], at[2]]
  return {at: point, caught: seq * 2 + Number(leaping), nerve: 0, safe: true, learning: false}
}

export function readStreet(p: Snapshot): StreetPose | null {
  if (p.at[0] < FIRST) return null
  const [x, y, z] = p.at
  return {
    ...p,
    at: y >= 1.95 ? [(x - 3) / 0.44, y - 2, z / 0.64] : [x - OFFSET, y, z],
    seq: Math.floor(p.caught / 2),
    leaping: p.caught % 2 === 1 && (p.mode === 'push' || p.mode === 'air'),
  }
}

function validContact(e: number[], packet: RaidPacket): e is PackedContact {
  if (!Array.isArray(e) || e.length !== 8 || !e.every(Number.isSafeInteger)) return false
  const [n, stamp, kind, id, bot, seq, x, z] = e
  return (
    whole(n, 1, packet.n) &&
    whole(stamp, packet.s, packet.t) &&
    kinds[kind] &&
    whole(id, 1, 36 ** 8 - 1) &&
    whole(bot, 0, 1) &&
    whole(seq, 0, 1e9) &&
    Math.abs(hypot(x, z) - 1000) <= 1
  )
}

export function createCrossing(table: Room, send: (packet: RaidPacket, reserve: number) => boolean) {
  const raid = createRaid(),
    pending: RaidEvent[] = []
  let started = 0,
    time = 0,
    last = 0,
    sent = -Infinity,
    received = -Infinity,
    sequence = 0,
    wins = 0
  let contacts: PackedContact[] = [],
    urgent = false,
    visible = false,
    since = 0,
    firstLeap = 0
  function reset() {
    started = time = last = sequence = wins = 0
    sent = received = -Infinity
    contacts = []
    urgent = false
    pending.length = 0
    raid.restore(createRaid().save())
  }
  function visit(active: boolean, now: number, seq = firstLeap) {
    if (visible === active && seq === firstLeap) return
    visible = active
    since = round(now)
    firstLeap = seq
    pending.length = 0
  }
  function notify([, stamp, kind, id, bot, seq, x, z]: PackedContact, now: number) {
    if (!visible || stamp < since || now - stamp > 750 || (id === table.me && seq < firstLeap)) return
    pending.push({kind: kinds[kind], id, bot, dx: x / 1000, dz: z / 1000})
  }
  function shift(ms: number) {
    if (!started) return
    const delta = round(ms)
    started += delta
    last += delta
    sent = received = -Infinity
    since += delta
    contacts = contacts.map(c => [c[0], c[1] + delta, ...c.slice(2)] as PackedContact)
  }
  function hear(from: number, e: RaidPacket, now: number) {
    if (
      from !== table.host ||
      table.hosting() ||
      e?.k !== 'raid' ||
      e.h !== table.term ||
      !whole(e.t, now - 2000, now + 350) ||
      e.t <= received ||
      !whole(e.s, 1, e.t) ||
      !whole(e.n, 0, 1e9) ||
      !whole(e.w, 0, e.n) ||
      !Array.isArray(e.e) ||
      (e.s === started && (e.n < sequence || e.w < wins)) ||
      e.e.length > 6 ||
      !e.e.every((c, i) => validContact(c, e) && (!i || c[0] > e.e[i - 1][0]))
    )
      return
    if (!raid.restore(e.b)) return
    if (started !== e.s) {
      sequence = time = 0
      pending.length = 0
    }
    started = e.s
    last = received = e.t
    wins = e.w
    contacts = e.e as PackedContact[]
    time = max(time, (now - started) / 1000)
    for (const c of contacts) if (c[0] > sequence) notify(c, now)
    sequence = e.n
  }
  function broadcast(t: number) {
    const packet: RaidPacket = {
      k: 'raid',
      h: table.term,
      s: started,
      t,
      w: wins,
      n: sequence,
      b: raid.save(),
      e: contacts.slice(),
    }
    while (packet.e.length && JSON.stringify(packet).length > BYTES) packet.e.shift()
    if (send(packet, urgent ? 0 : 3)) {
      sent = t
      urgent = false
    }
  }
  function step(now: number, poses: Passer[]) {
    const t = round(now),
      host = table.hosting()
    if (!started) {
      if (!host || !poses.length || t <= 0) return
      started = last = t
    }
    time = max(time, (t - started) / 1000)
    const dt = min(0.2, max(0, t - last) / 1000)
    last = max(last, t)
    if (!host) {
      if (t - received < 400) raid.step(dt)
      return
    }
    contacts = contacts.filter(c => t - c[1] < 1200)
    const players: RaidPose[] = []
    for (const p of poses) {
      if (!whole(p.seq, 0, 1e9) || !Number.isFinite(p.t) || Math.abs(t - p.t) > 350 || p.over || p.away) continue
      if (contacts.some(c => c[3] === p.id && (c[2] === 2 ? !p.leaping : c[5] === p.seq && p.leaping))) continue
      players.push({id: p.id, x: p.at[0], y: p.at[1], z: p.at[2], leaping: p.leaping, seq: p.seq})
    }
    const [a, b] = raid.actors,
      first = a.phase,
      second = b.phase
    const events = raid.step(dt, players)
    if ((first !== a.phase && a.phase === 'windup') || (second !== b.phase && b.phase === 'windup')) urgent = true
    for (const e of events) {
      const seq = players.find(p => p.id === e.id)!.seq
      const c: PackedContact = [
        ++sequence,
        t,
        kinds.indexOf(e.kind),
        e.id,
        e.bot,
        seq,
        round(e.dx * 1000),
        round(e.dz * 1000),
      ]
      if (e.kind === 'win') wins++
      contacts.push(c)
      if (contacts.length > 6) contacts.shift()
      notify(c, t)
      urgent = true
    }
    if (urgent || t - sent >= (poses.length ? 150 : 1600)) broadcast(t)
  }
  function view() {
    return {actors: started ? raid.actors : [], time, wins, events: pending.splice(0)}
  }
  return {hear, step, visit, view, reset, shift}
}

export type Crossing = ReturnType<typeof createCrossing>

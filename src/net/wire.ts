import type {Point} from './track.ts'

export type PackedPose = [
  time: number,
  x: number,
  y: number,
  z: number,
  qx: number,
  qy: number,
  qz: number,
  qw: number,
  flags: number,
  flight: number,
  crouch: number,
  ready: number,
  score: number,
  run: number,
  caught: number,
  colour: number,
]
export type PackedFly = [
  i: number,
  version: number,
  kind: number,
  time: number,
  duration: number,
  by: number,
  fromX: number,
  fromY: number,
  fromZ: number,
  homeX: number,
  homeY: number,
  homeZ: number,
  upX: number,
  upZ: number,
  archAndFled: number,
]
export type PackedBlow =
  | [n: number, who: number, time: number, speed: number, yaw: number, ...at: Point]
  | [n: number, who: number, time: number, speed: number, yaw: number, ...at: Point, ...locked: Point]
export type PackedDrop = [slot: number, player: number, life: number]
export type PackedDrops = [shell: PackedDrop | null, legs: PackedDrop | null]
export type PackedGuide = [player: number, fly: number]
export type PackedWeb = [fly: number, weaver: number, life: number]
export type PackedContact = [
  n: number,
  time: number,
  kind: number,
  player: number,
  bot: number,
  seq: number,
  dx: number,
  dz: number,
]

export type StrikeEvent = {k: 'h'; to: number; n: number; p: Point; d: Point}
export type AnswerEvent = {k: 'r'; to: number; n: number; r: number; l: number}
export type SilkEvent = {k: 'silk'; run: number; at: number; left: number; path: string}
export type RaidPacket = {
  k: 'raid'
  h: number
  s: number
  t: number
  w: number
  n: number
  b: number[][]
  e: number[][]
}
export type BeatEvent = {
  k: 'b'
  h: number
  n: number
  s: number
  f: PackedFly[]
  w?: PackedBlow
  d?: PackedDrops
  p?: PackedDrops
  g?: PackedGuide[]
  y?: PackedWeb[]
}
export type ClaimEvent = {k: 'c'; n: number; i: number; v: number; t: number}
export type VerdictEvent = {k: 'v'; to: number; i: number; v: number; by: number}
export type LockEvent = {k: 'l'; n: number; at: Point}
export type TableEvent = BeatEvent | ClaimEvent | VerdictEvent | LockEvent
export type FightEvent = StrikeEvent | AnswerEvent
export type GameEvent = TableEvent | FightEvent | SilkEvent | RaidPacket

export type Peer = {id: number; name: string; supporter: boolean; state: number[]}
export type Welcome = {
  t: 'welcome'
  id: number
  room: string
  cosmetics?: boolean
  supporter?: boolean
  players: Peer[]
}
export type ServerMessage = (
  | Welcome
  | {t: 'cosmetics'; id: number; supporter: boolean}
  | {t: 'join'; player: Peer}
  | {t: 'leave'; id: number}
  | {t: 'event'; from: number; e: GameEvent}
  | {t: 'snap'; time: number; players: [id: number, state: number[]][]}
  | {t: 'error'; code: string}
) & {jump?: number}

type RelayPlayer = {id: string; name?: string | null; supporter?: boolean; state?: number[]}
type RelayMessage =
  | {t: 'welcome'; id: string; room?: string; cosmetics?: boolean; supporter?: boolean; players?: RelayPlayer[]}
  | {t: 'cosmetics'; id: string; supporter: boolean}
  | {t: 'join'; player?: RelayPlayer}
  | {t: 'leave'; id: string}
  | {t: 'event'; from: string; e: GameEvent}
  | {t: 'snap'; time: number; players: [id: string, ...state: number[]][]}
  | {t: 'error'; code?: string}
  | {t?: undefined}
export type ClientMessage =
  | {t: 'hello'; v: number; ticket: string; world: string; profile: Record<string, never>}
  | {t: 'cosmetics'; ticket: string}
  | {t: 'state'; s: readonly number[]}
  | {t: 'event'; e: {k: string}}

export type Pass = ArcadeSession
type TicketRequest = {owa: 'realtime-ticket'; id: string}
type TicketAnswer = {owa?: string; id?: string; ok?: boolean} & Partial<Pass>
type TicketOwner = {game?: string; name?: string; sub?: string}
type HearTicket = (e: MessageEvent<TicketAnswer>) => void
export type LineStatus = 'connecting' | 'online' | 'offline' | 'none' | 'full' | 'elsewhere' | 'refused'
export interface WireEvents {
  status(name: LineStatus, detail?: string, alone?: boolean): void
  message(m: ServerMessage, now: number): void
  identity?(text: string): void
}
export interface Line {
  readyState: number
  send(text: string): void
  close(): void
  onopen?: (() => void) | null
  onmessage?: ((e: {data: string | ArrayBuffer | Blob}) => void) | null
  onclose?: ((e: {code?: number}) => void) | null
}
export interface TicketWindow {
  location: {search: string; host?: string; protocol?: string}
  OWA?: Pick<OpenWebArcade, 'realtime'>
  parent?: TicketWindow
  postMessage?(message: TicketRequest, target: string): void
  addEventListener?(type: 'message', hear: HearTicket): void
  removeEventListener?(type: 'message', hear: HearTicket): void
}

type Timer = ReturnType<typeof setTimeout> | 0

export const GAME = 'spider-simulator',
  AGAIN = [1000, 2000, 4000, 8000, 15000, 30000, 60000],
  ANSWER = 8000,
  PATIENCE = 4000,
  WELCOME = 10_000,
  REPLACED = 4409,
  FINAL = [REPLACED, 4426, 4503],
  EVENTS = 18
export const OPEN = 'kitchen'
export const roomOf = (room?: string | null) => {
  const name = String(room ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 30)
    .replace(/^-+|-+$/g, '')
  return !name || name === 'breakfast' ? OPEN : name
}
export const worldOf = (room?: string | null) => roomOf(room) + '-s'
const isObject = <Shape>(v: Shape): v is NonNullable<Shape> => typeof v === 'object' && v !== null && !Array.isArray(v),
  number = (id?: string) => (typeof id === 'string' && /^[0-9a-z]{1,8}$/.test(id) ? parseInt(id, 36) : 0)
const player = (p?: RelayPlayer): Peer | null =>
  isObject(p) && number(p.id)
    ? {
        id: number(p.id),
        name: String(p.name ?? '').slice(0, 24) || 'Spider',
        supporter: p.supporter === true,
        state: Array.isArray(p.state) ? p.state : [],
      }
    : null

export function read(text: string): ServerMessage | null {
  let m: RelayMessage
  try {
    m = JSON.parse(text) as RelayMessage
  } catch {
    return null
  }
  if (!isObject(m)) return null
  switch (m.t) {
    case 'welcome':
      return number(m.id)
        ? {
            t: m.t,
            id: number(m.id),
            room: String(m.room ?? ''),
            cosmetics: m.cosmetics === true,
            supporter: m.supporter === true,
            players: (Array.isArray(m.players) ? m.players : []).map(player).filter(Boolean) as Peer[],
          }
        : null
    case 'cosmetics':
      return number(m.id) && typeof m.supporter === 'boolean'
        ? {t: m.t, id: number(m.id), supporter: m.supporter}
        : null
    case 'join': {
      const p = player(m.player)
      return p && {t: m.t, player: p}
    }
    case 'leave':
      return number(m.id) ? {t: m.t, id: number(m.id)} : null
    case 'event':
      return number(m.from) && isObject(m.e) ? {t: m.t, from: number(m.from), e: m.e} : null
    case 'snap':
      return Number.isFinite(m.time) && Array.isArray(m.players)
        ? {
            t: m.t,
            time: m.time,
            players: m.players.filter(r => Array.isArray(r) && number(r[0])).map(([id, ...s]) => [number(id), s]),
          }
        : null
    case 'error':
      return {t: m.t, code: String(m.code ?? '')}
  }
  return null
}

export function createClock(start = 0) {
  let offset = start,
    set = false
  const seen: number[] = []
  return {
    get set() {
      return set
    },
    at: (now: number) => now + offset,
    forget() {
      seen.length = 0
    },
    hear(time: number, now: number) {
      seen.push(time - now)
      if (seen.length > 64) seen.shift()
      const best = Math.max(...seen),
        off = best - offset
      if (!set || Math.abs(off) > 400) {
        set = true
        offset = best
        return off
      }
      offset += Math.max(-2, Math.min(2, off))
      return 0
    },
  }
}

export async function ticket(win: TicketWindow, {dev = false}: {dev?: boolean} = {}): Promise<Pass | null> {
  const usable = (r: Partial<Pass> | null): Pass | null =>
    isObject(r) && typeof r.ticket === 'string' && typeof r.server === 'string' && r.server.startsWith('wss://')
      ? {server: r.server, ticket: r.ticket}
      : null
  if (dev) {
    const q = new URLSearchParams(win.location.search),
      server = q.get('mp')
    if (server && /^ws:\/\/(127\.0\.0\.1|localhost)[:/]/.test(server))
      return {server, ticket: 'dev:' + (q.get('name') || 'Spider ' + Math.floor(Math.random() * 1e4)).slice(0, 24)}
  }
  if (win.OWA?.realtime?.session)
    return usable(
      await Promise.resolve()
        .then(() => win.OWA!.realtime!.session())
        .catch(() => null),
    )
  if (win.parent === win) {
    const address = win.location?.host
    if (win.location?.protocol === 'http:' && /^(localhost|127\.0\.0\.1):\d+$/.test(address!))
      return {server: 'ws://' + address + '/kitchen', ticket: 'dev:Spider'}
    return null
  }
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
  return new Promise(done => {
    const end = (r: Pass | null) => {
      win.removeEventListener!('message', hear)
      clearTimeout(timer)
      done(r)
    }
    const hear = (e: MessageEvent<TicketAnswer>) => {
      if (e.source === win.parent && isObject(e.data) && e.data.owa === 'realtime-ticket' && e.data.id === id)
        end(e.data.ok === true ? usable(e.data) : null)
    }
    const timer = setTimeout(() => end(null), ANSWER)
    win.addEventListener!('message', hear)
    win.parent!.postMessage!({owa: 'realtime-ticket', id}, '*')
  })
}

export function roomName(token: string) {
  try {
    const [kind, body] = token.split('.')
    if (kind !== 'owa1' || !body || body.length > 4096) return ''
    const bytes = atob(body.replace(/-/g, '+').replace(/_/g, '/'))
    const {game, name, sub} = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(bytes, c => c.charCodeAt(0))),
    ) as TicketOwner
    if (game !== GAME || typeof name !== 'string' || typeof sub !== 'string') return ''
    const handle = name.trim().slice(0, 24)
    if (!handle) return ''
    return sub.startsWith('u:') ? 'Playing as ' + handle : sub.startsWith('g:') ? 'Guest · ' + handle : ''
  } catch {
    return ''
  }
}

export function createWire({
  world,
  session,
  on,
  hosted = false,
  open = url => new WebSocket(url) as Line,
  clock = createClock(),
  now = () => performance.now(),
}: {
  world: string
  session: () => Promise<Pass | null>
  on: WireEvents
  hosted?: boolean
  open?: (url: string) => Line
  clock?: Clock
  now?: () => number
}) {
  let socket: Line | null = null,
    tries = 0,
    over = false,
    timer: Timer = 0,
    alone = false,
    joined = false,
    patience: Timer = 0
  const sent: number[] = []
  let renewal: Timer = 0,
    check: ((owned: boolean) => void) | null = null
  const write = (m: ClientMessage) => {
    if (socket?.readyState !== 1) return false
    socket.send(JSON.stringify(m))
    return true
  }
  function solo() {
    clearTimeout(patience)
    if (!hosted || over || alone || joined) return
    alone = true
    if (!clock.set) clock.hear(Date.now(), now())
    on.status('online', OPEN, true)
    on.message({t: 'welcome', id: 1, room: OPEN, players: []}, now())
  }
  async function connect() {
    if (!alone) on.status('connecting')
    if (hosted && !patience) patience = setTimeout(solo, PATIENCE)
    const pass = await session()
    if (over) return
    if (!pass) {
      if (hosted || tries) {
        if (!alone) on.status('offline')
        return later()
      }
      over = true
      return on.status('none')
    }
    const mine = (socket = open(pass.server))
    let code = ''
    const answer = setTimeout(() => {
      if (socket === mine) {
        mine.onclose!({})
        mine.close()
      }
    }, WELCOME)
    let supporter = false,
      refresh = 0
    async function renew() {
      if (socket !== mine || mine.readyState !== 1) return
      const attempt = ++refresh
      const fresh = await session().catch(() => null)
      if (socket !== mine || mine.readyState !== 1 || attempt !== refresh) return
      const valid = fresh && fresh.server === pass!.server
      if (valid) write({t: 'cosmetics', ticket: fresh.ticket})
      if (supporter) renewal = setTimeout(renew, valid ? 180000 : 30000)
    }
    mine.onopen = () => write({t: 'hello', v: 1, ticket: pass.ticket, world, profile: {}})
    mine.onmessage = e => {
      if (socket !== mine || typeof e.data !== 'string') return
      const m = read(e.data)
      if (!m) return
      if (m.t === 'error') {
        code = m.code
        return
      }
      if (m.t === 'welcome' && m.cosmetics) {
        supporter = m.supporter!
        if (supporter) renewal = setTimeout(renew, 180000)
        check = owned => {
          if (owned === supporter) return
          supporter = owned
          clearTimeout(renewal)
          void renew()
        }
      }
      if (m.t === 'welcome') {
        clearTimeout(answer)
        clearTimeout(patience)
        tries = 0
        joined = true
        alone = false
        clock.forget()
        on.status('online', m.room, false)
        on.identity?.(roomName(pass.ticket))
      }
      if (m.t === 'snap') m.jump = clock.hear(m.time, now())
      on.message(m, now())
    }
    mine.onclose = e => {
      clearTimeout(answer)
      if (socket !== mine) return
      clearTimeout(renewal)
      check = socket = null
      joined = false
      if (over) return
      const full = code === 'full' || e.code === 4503
      if ((FINAL.includes(e.code!) && !(full && hosted)) || code === 'version' || (full && !hosted)) {
        over = true
        clearTimeout(patience)
        on.status(e.code === REPLACED ? 'elsewhere' : full ? 'full' : 'refused')
        return
      }
      if (!alone) on.status('offline')
      if (full) tries = AGAIN.length - 2
      solo()
      later()
    }
  }
  const later = () => {
    clearTimeout(timer)
    timer = setTimeout(connect, AGAIN[Math.min(tries++, AGAIN.length - 1)])
  }
  return {
    clock,
    connect,
    write,
    hosted,
    get online() {
      return socket?.readyState === 1
    },
    get alone() {
      return alone
    },
    refreshSupporter(owned: boolean) {
      check?.(owned)
    },
    state: (s: readonly number[]) => !alone && write({t: 'state', s}),
    event(e: {k: string}, reserve = 0) {
      const t = now()
      if (alone) return true
      while (sent.length && sent[0] <= t - 1000) sent.shift()
      if (sent.length >= EVENTS - reserve || !write({t: 'event', e})) return false
      sent.push(t)
      return true
    },
    leave() {
      socket?.close()
    },
    close() {
      over = true
      clearTimeout(timer)
      clearTimeout(patience)
      clearTimeout(renewal)
      socket?.close()
      check = socket = null
    },
  }
}

export type Clock = ReturnType<typeof createClock>
export type Wire = ReturnType<typeof createWire>

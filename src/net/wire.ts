// @ts-nocheck
export const GAME = 'spider-simulator',
  AGAIN = [1000, 2000, 4000, 8000, 15000, 30000, 60000],
  ANSWER = 8000,
  PATIENCE = 4000,
  WELCOME = 10_000,
  REPLACED = 4409,
  FINAL = [REPLACED, 4426, 4503],
  EVENTS = 18
export const OPEN = 'kitchen'
export const roomOf = room => {
  const name = String(room ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 30)
    .replace(/^-+|-+$/g, '')
  return !name || name === 'breakfast' ? OPEN : name
}
export const worldOf = room => roomOf(room) + '-s'
const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v),
  number = id => (typeof id === 'string' && /^[0-9a-z]{1,8}$/.test(id) ? parseInt(id, 36) : 0)
const player = p =>
  isObject(p) && number(p.id)
    ? {
        id: number(p.id),
        name: String(p.name ?? '').slice(0, 24) || 'Spider',
        supporter: p.supporter === true,
        state: Array.isArray(p.state) ? p.state : [],
      }
    : null

export function read(text) {
  let m
  try {
    m = JSON.parse(text)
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
            players: (Array.isArray(m.players) ? m.players : []).map(player).filter(Boolean),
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
  const seen = []
  return {
    get set() {
      return set
    },
    at: now => now + offset,
    forget() {
      seen.length = 0
    },
    hear(time, now) {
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

export async function ticket(win, {dev = false} = {}) {
  const usable = r =>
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
        .then(() => win.OWA.realtime.session())
        .catch(() => null),
    )
  if (win.parent === win) {
    const address = win.location?.host
    if (win.location?.protocol === 'http:' && /^(localhost|127\.0\.0\.1):\d+$/.test(address))
      return {server: 'ws://' + address + '/kitchen', ticket: 'dev:Spider'}
    return null
  }
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
  return new Promise(done => {
    const end = r => {
      win.removeEventListener('message', hear)
      clearTimeout(timer)
      done(r)
    }
    const hear = e => {
      if (e.source === win.parent && isObject(e.data) && e.data.owa === 'realtime-ticket' && e.data.id === id)
        end(e.data.ok === true ? usable(e.data) : null)
    }
    const timer = setTimeout(() => end(null), ANSWER)
    win.addEventListener('message', hear)
    win.parent.postMessage({owa: 'realtime-ticket', id}, '*')
  })
}

export function roomName(token) {
  try {
    const [kind, body] = token.split('.')
    if (kind !== 'owa1' || !body || body.length > 4096) return ''
    const bytes = atob(body.replace(/-/g, '+').replace(/_/g, '/'))
    const {game, name, sub} = JSON.parse(new TextDecoder().decode(Uint8Array.from(bytes, c => c.charCodeAt(0))))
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
  open = url => new WebSocket(url),
  clock = createClock(),
  now = () => performance.now(),
}) {
  let socket = null,
    tries = 0,
    over = false,
    timer = 0,
    alone = false,
    joined = false,
    patience = 0
  const sent = []
  let renewal = 0,
    check = null
  const write = m => {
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
        mine.onclose({})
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
      const valid = fresh && fresh.server === pass.server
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
        supporter = m.supporter
        if (supporter) renewal = setTimeout(renew, 180000)
        check = owned => {
          if (owned === supporter) return
          supporter = owned
          clearTimeout(renewal)
          renew()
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
      if ((FINAL.includes(e.code) && !(full && hosted)) || code === 'version' || (full && !hosted)) {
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
    refreshSupporter(owned) {
      check?.(owned)
    },
    state: s => !alone && write({t: 'state', s}),
    event(e, reserve = 0) {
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

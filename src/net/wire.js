// The connection to the arcade's realtime server, protocol version 1: a ticket from the page around the game,
// a room, one state of up to 16 numbers per player, and small events for everybody else. See PROTOCOL.md in owa-realtime.
export const GAME = 'spider-simulator', AGAIN = [1000, 2000, 4000, 8000, 15000], ANSWER = 8000, REPLACED = 4409, FINAL = [REPLACED, 4426, 4503], EVENTS = 18
// Legacy links may contain room codes. Keep their normalization available to
// link readers. The game always calls worldOf() with no code, including on
// those links, so all spiders meet in the same public kitchen.
export const OPEN = 'kitchen'
export const roomOf = room => { const name = String(room ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30).replace(/^-+|-+$/g, ''); return !name || name === 'breakfast' ? OPEN : name }
// The suffix identifies the shared-pickups protocol.
export const worldOf = room => roomOf(room) + '-s'
const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v), number = id => typeof id === 'string' && /^[0-9a-z]{1,8}$/.test(id) ? parseInt(id, 36) : 0
// Only the relay can add this flag. Profiles, events and snapshots are player-controlled.
const player = p => isObject(p) && number(p.id) ? {id: number(p.id), name: String(p.name ?? '').slice(0, 24) || 'Spider', supporter: p.supporter === true, state: Array.isArray(p.state) ? p.state : []} : null

// A message the game can use, or null.
export function read(text) {
  let m; try { m = JSON.parse(text) } catch { return null }
  if (!isObject(m)) return null
  switch (m.t) {
    case 'welcome': return number(m.id) ? {t: m.t, id: number(m.id), room: String(m.room ?? ''), cosmetics: m.cosmetics === true, supporter: m.supporter === true, players: (Array.isArray(m.players) ? m.players : []).map(player).filter(Boolean)} : null
    case 'cosmetics': return number(m.id) && typeof m.supporter === 'boolean' ? {t: m.t, id: number(m.id), supporter: m.supporter} : null
    case 'join': { const p = player(m.player); return p && {t: m.t, player: p} }
    case 'leave': return number(m.id) ? {t: m.t, id: number(m.id)} : null
    case 'event': return number(m.from) && isObject(m.e) ? {t: m.t, from: number(m.from), e: m.e} : null
    case 'snap': return Number.isFinite(m.time) && Array.isArray(m.players) ? {t: m.t, time: m.time, players: m.players.filter(r => Array.isArray(r) && number(r[0])).map(([id, ...s]) => [number(id), s])} : null
    case 'error': return {t: m.t, code: String(m.code ?? '')}
  }
  return null
}

// The clock on the server, read from its snapshots. A message can only be late, never early, so the least late of
// the last few is the one to believe. Small corrections are eased in. Returns how far it jumped, if it had to.
export function createClock(start = 0) {
  let offset = start, set = false; const seen = []
  return {get set() { return set }, at: now => now + offset, forget() { seen.length = 0 },
    hear(time, now) {
      seen.push(time - now); if (seen.length > 64) seen.shift()
      const best = Math.max(...seen), off = best - offset; if (!set || Math.abs(off) > 400) { set = true; offset = best; return off }
      offset += Math.max(-2, Math.min(2, off)); return 0
    }}
}

// A ticket from Open Web Arcade: from its shim in a hosted game, or from the page that frames this one.
export async function ticket(win, {dev = false} = {}) {
  const usable = r => isObject(r) && typeof r.ticket === 'string' && typeof r.server === 'string' && r.server.startsWith('wss://') ? {server: r.server, ticket: r.ticket} : null
  if (dev) { const q = new URLSearchParams(win.location.search), server = q.get('mp'); if (server && /^ws:\/\/(127\.0\.0\.1|localhost)[:/]/.test(server)) return {server, ticket: 'dev:' + (q.get('name') || 'Spider ' + Math.floor(Math.random() * 1e4)).slice(0, 24)} }
  if (win.OWA?.realtime?.session) return usable(await Promise.resolve().then(() => win.OWA.realtime.session()).catch(() => null))
  if (win.parent === win) {
    const address = win.location?.host
    if (win.location?.protocol === 'http:' && /^(localhost|127\.0\.0\.1):\d+$/.test(address)) return {server: 'ws://' + address + '/kitchen', ticket: 'dev:Spider'}
    return null
  }
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
  return new Promise(done => {
    const end = r => { win.removeEventListener('message', hear); clearTimeout(timer); done(r) }
    const hear = e => { if (e.source === win.parent && isObject(e.data) && e.data.owa === 'realtime-ticket' && e.data.id === id) end(e.data.ok === true ? usable(e.data) : null) }
    const timer = setTimeout(() => end(null), ANSWER); win.addEventListener('message', hear); win.parent.postMessage({owa: 'realtime-ticket', id}, '*')
  })
}

// Display only, after the room accepts the ticket. No account IDs or tokens
// are copied into the game save. Older relays may supply no display name.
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
  } catch { return '' }
}

// on: {status(name, detail), message(m, now)}. Status is connecting, online, offline, or for good: none, full, elsewhere, refused.
export function createWire({world, session, on, hosted = false, open = url => new WebSocket(url), clock = createClock(), now = () => performance.now()}) {
  let socket = null, tries = 0, misses = 0, over = false, timer = 0; const sent = []
  let renewal = 0, check = null
  const write = m => { if (socket?.readyState !== 1) return false; socket.send(JSON.stringify(m)); return true }
  async function connect() {
    on.status('connecting'); const pass = await session(); if (over) return
    // A cold WebGL start can delay the arcade's first ticket past its timeout.
    // Ask again after the scene settles. Keep Reconnect available if the
    // arcade is down, and keep standalone copies without a host offline.
    if (!pass) {
      if (hosted && ++misses >= 3) { over = true; return on.status('refused') }
      if (hosted || tries) { on.status('offline'); return later() }
      over = true; return on.status('none')
    }
    misses = 0
    const mine = socket = open(pass.server); let code = ''
    // A badge expires with its five-minute ticket. Renew without rejoining the room.
    // Old relays close on unknown messages, so wait for explicit support.
    let supporter = false, refresh = 0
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
      if (socket !== mine || typeof e.data !== 'string') return; const m = read(e.data); if (!m) return
      if (m.t === 'error') { code = m.code; return }
      if (m.t === 'welcome' && m.cosmetics) {
        supporter = m.supporter
        if (supporter) renewal = setTimeout(renew, 180000)
        // A webhook can arrive after joining. A status change only requests
        // another signed ticket. The relay never takes our word for ownership.
        check = owned => {
          if (owned === supporter) return
          supporter = owned
          clearTimeout(renewal)
          renew()
        }
      }
      if (m.t === 'welcome') { tries = 0; clock.forget(); on.status('online', m.room); on.identity?.(roomName(pass.ticket)) }
      if (m.t === 'snap') m.jump = clock.hear(m.time, now())
      on.message(m, now())
    }
    mine.onclose = e => {
      if (socket !== mine) return; clearTimeout(renewal); check = socket = null; if (over) return
      if (FINAL.includes(e.code) || code === 'full' || code === 'version') { over = true; on.status(e.code === REPLACED ? 'elsewhere' : code === 'full' || e.code === 4503 ? 'full' : 'refused'); return }
      on.status('offline'); later()
    }
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(connect, AGAIN[Math.min(tries++, AGAIN.length - 1)]) }
  return {clock, connect, write, get online() { return socket?.readyState === 1 },
    refreshSupporter(owned) { check?.(owned) },
    state: s => write({t: 'state', s}),
    // The server drops what goes over its limit without a word, so it is kept under it here. What is held back is sent again anyway.
    event(e, reserve = 0) { const t = now(); while (sent.length && sent[0] <= t - 1000) sent.shift(); if (sent.length >= EVENTS - reserve || !write({t: 'event', e})) return false; sent.push(t); return true },
    // Leaves the table for now. A page that comes back finds its way in again by itself.
    leave() { socket?.close() },
    close() { over = true; clearTimeout(timer); clearTimeout(renewal); socket?.close(); check = socket = null }}
}

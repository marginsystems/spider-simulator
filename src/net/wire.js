// The connection to the arcade's realtime server, protocol version 1: a ticket from the page around the game,
// a room, one state of up to 16 numbers per player, and small events for everybody else. See PROTOCOL.md in owa-realtime.
export const GAME = 'spider-simulator', AGAIN = [1000, 2000, 4000, 8000, 15000, 30000, 60000], ANSWER = 8000, PATIENCE = 4000, WELCOME = 10_000, REPLACED = 4409, FINAL = [REPLACED, 4426, 4503], EVENTS = 18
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

// on: {status(name, detail, alone), message(m, now)}. Status is connecting, online, offline, or for good: none, full, elsewhere, refused.
// Nobody has to wait for the others to hunt. On the arcade (`hosted`) the kitchen opens by itself when they have not been reached after PATIENCE
// ms, or as soon as the line breaks: online and `alone`, the way still.js does it without any server. The search goes on behind that,
// and a real welcome puts this player at the table with everybody else.
export function createWire({world, session, on, hosted = false, open = url => new WebSocket(url), clock = createClock(), now = () => performance.now()}) {
  let socket = null, tries = 0, over = false, timer = 0, alone = false, joined = false, patience = 0; const sent = []
  let renewal = 0, check = null
  const write = m => { if (socket?.readyState !== 1) return false; socket.send(JSON.stringify(m)); return true }
  function solo() {
    clearTimeout(patience); if (!hosted || over || alone || joined) return
    alone = true; if (!clock.set) clock.hear(Date.now(), now())
    on.status('online', OPEN, true); on.message({t: 'welcome', id: 1, room: OPEN, players: []}, now())
  }
  async function connect() {
    if (!alone) on.status('connecting')
    if (hosted && !patience) patience = setTimeout(solo, PATIENCE)
    const pass = await session(); if (over) return
    // A cold WebGL start can delay the arcade's first ticket past its timeout.
    // Ask again after the scene settles, and keep asking if the arcade is down.
    // Standalone copies without a host stay offline.
    if (!pass) {
      if (hosted || tries) { if (!alone) on.status('offline'); return later() }
      over = true; return on.status('none')
    }
    const mine = socket = open(pass.server); let code = ''
    // Some networks neither let a socket through nor say so, and a browser may take its time to report such a line as closed.
    const answer = setTimeout(() => { if (socket === mine) { mine.onclose({}); mine.close() } }, WELCOME)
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
      if (m.t === 'welcome') { clearTimeout(answer); clearTimeout(patience); tries = 0; joined = true; alone = false; clock.forget(); on.status('online', m.room, false); on.identity?.(roomName(pass.ticket)) }
      if (m.t === 'snap') m.jump = clock.hear(m.time, now())
      on.message(m, now())
    }
    mine.onclose = e => {
      clearTimeout(answer); if (socket !== mine) return; clearTimeout(renewal); check = socket = null; joined = false; if (over) return
      const full = code === 'full' || e.code === 4503
      if (FINAL.includes(e.code) && !(full && hosted) || code === 'version' || full && !hosted) { over = true; clearTimeout(patience); on.status(e.code === REPLACED ? 'elsewhere' : full ? 'full' : 'refused'); return }
      if (!alone) on.status('offline')
      if (full) tries = AGAIN.length - 2 // it takes somebody to leave first
      solo(); later()
    }
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(connect, AGAIN[Math.min(tries++, AGAIN.length - 1)]) }
  return {clock, connect, write, hosted, get online() { return socket?.readyState === 1 }, get alone() { return alone },
    refreshSupporter(owned) { check?.(owned) },
    // A line may be open while this player is still alone. Until the relay has let them in, it wants to hear nothing but the hello.
    state: s => !alone && write({t: 'state', s}),
    // The server drops what goes over its limit without a word, so it is kept under it here. What is held back is sent again anyway.
    event(e, reserve = 0) { const t = now(); if (alone) return true; while (sent.length && sent[0] <= t - 1000) sent.shift(); if (sent.length >= EVENTS - reserve || !write({t: 'event', e})) return false; sent.push(t); return true },
    // Leaves the table for now. A page that comes back finds its way in again by itself.
    leave() { socket?.close() },
    close() { over = true; clearTimeout(timer); clearTimeout(patience); clearTimeout(renewal); socket?.close(); check = socket = null }}
}

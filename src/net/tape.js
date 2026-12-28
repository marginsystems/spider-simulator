// A round, written down while somebody plays it, so it can hunt again at a table where nobody else is. A recording is
// where the spider was, and which flies it caught and how those sat or flew. Open Web Arcade keeps it, see `keep`.
// It comes back over the network, so everything in it is checked before it is used. Nothing here knows about three.js.
import {createPath, posture} from './track.js'

export const REV = 1 // of the table and the way a spider moves on it: another number, and older recordings are never asked for
export const LONG = 75_000, SHORT = 20_000, FEW = 3 // ms a recording lasts at most and at least; flies it needs
const FORM = 1, HEAD = 10, STEP = 14, CATCH = 26, TICK = 8, FAR = 1.6, GROUND = 100, AIR = 33 // bytes, ms, m, ms between two places
const MODES = ['ground', 'push', 'air', 'reel'], {round, abs, hypot, max, min} = Math, clamp = (v, a, b) => max(a, min(b, v))

export function createTape(player, random = Math.random) {
  let on = false, t = 0, steps = [], catches = [], id = 0
  function add() { const {mode, flight, crouch, ready} = posture(player); steps.push({t, at: player.pos.toArray(), q: player.orientation.toArray(), mode, flight, crouch, ready}) }
  return {
    get on() { return on }, get length() { return t },
    get enough() { return on && t >= SHORT && catches.length >= FEW }, // to be kept, if it had to end here
    start() { on = true; t = 0; steps = []; catches = []; id = 1 + Math.floor(random() * 0xfffffffe); add() },
    step(real) {
      if (!on) return; if (t + real * 1000 > LONG) { add(); on = false; return }
      t += real * 1000; const last = steps.at(-1); if (player.mode !== last.mode || t - last.t >= (player.mode === 'ground' || player.mode === 'silk' && player.vel.length() < .05 ? GROUND : AIR)) add()
    },
    // The fly as it is bitten. It only counts once it is sure who had it first.
    bite: f => !on ? null : {t, trip: f.trip, sits: f.trip >= 1, home: f.home.toArray(), up: f.up.toArray(), from: f.from.toArray(), arch: f.arch, dur: f.time * 1000, fled: f.fled},
    caught(bite, points) { if (bite) catches.push({...bite, points}) },
    // What was written down, or null if it is not much of a round.
    end(swatted = false) {
      const cut = !on && t < LONG - 1000; if (on) add(); on = false; const all = steps, got = catches; steps = []; catches = []
      if (cut || all.length < 2 || got.length < FEW || t < SHORT) return null
      return {id, swatted: swatted && t < LONG - 1000, steps: all, catches: got.sort((a, b) => a.t - b.t)}
    }}
}

// ---------- as text ----------
const text = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.subarray(i, i + 4096)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
const bytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const FINE = 32767 / FAR
export function encode({id, swatted, steps, catches}) {
  const some = catches.slice(0, 120), v = new DataView(new ArrayBuffer(HEAD + steps.length * STEP + some.length * CATCH)); let o = 0
  const place = p => { for (const n of p) { v.setInt16(o, round(clamp(n, -FAR, FAR) * FINE)); o += 2 } }, small = n => { v.setInt8(o++, round(clamp(n, -1, 1) * 127)) }
  v.setUint8(0, FORM); v.setUint8(1, swatted ? 1 : 0); v.setUint32(2, id); v.setUint16(6, steps.length); v.setUint16(8, some.length); o = HEAD
  let was = 0
  for (const s of steps) {
    const gap = clamp(round((s.t - was) / TICK), 0, 255); was += gap * TICK // the rounding does not add up
    // Recordings have no live strand. Keep the original airborne pose and timing.
    v.setUint8(o++, gap); place(s.at); s.q.forEach(small); v.setUint8(o++, MODES.indexOf(s.mode === 'silk' ? 'air' : s.mode)); v.setUint8(o++, round(clamp(s.flight, 0, 2) * 100)); v.setUint8(o++, round(clamp(s.crouch, 0, 1) * 15) << 4 | round(clamp(s.ready, 0, 1) * 15))
  }
  for (const c of some) {
    v.setUint16(o, round(c.t / 2)); v.setUint16(o + 2, clamp(round(c.points), 0, 65535)); v.setUint8(o + 4, c.sits | c.fled << 1); o += 5; place(c.home); small(c.up[0]); small(c.up[2]); place(c.sits ? [0, 0, 0] : c.from)
    v.setUint16(o, clamp(round(c.arch * 1e4), 0, 65535)); v.setUint16(o + 2, clamp(round(c.dur), 0, 65535)); v.setUint16(o + 4, round(clamp(c.trip, 0, 1) * 65535)); v.setUint8(o + 6, 0); o += 7
  }
  return text(new Uint8Array(v.buffer))
}
// The recording in a piece of text, or null if anything about it is off.
export function decode(data) {
  try {
    if (typeof data !== 'string' || !data || data.length > 65536) return null
    const b = bytes(data), v = new DataView(b.buffer); if (v.getUint8(0) !== FORM || v.getUint8(1) > 1) return null
    const n = v.getUint16(6), m = v.getUint16(8), steps = [], catches = [], swatted = !!v.getUint8(1); if (n < 2 || m < FEW || m > 120 || b.length !== HEAD + n * STEP + m * CATCH) return null
    let o = HEAD, t = 0; const place = () => [0, 0, 0].map(() => { const r = v.getInt16(o) / FINE; o += 2; return r }), small = () => v.getInt8(o++) / 127
    for (let i = 0; i < n; i++) {
      t += v.getUint8(o++) * TICK; const at = place(), q = [small(), small(), small(), small()], size = hypot(...q), mode = MODES[v.getUint8(o++)], flight = v.getUint8(o++) / 100, both = v.getUint8(o++)
      if (size < .5 || !mode || flight > 2) return null
      steps.push({t, at, q: q.map(k => k / size), mode, flight, crouch: (both >> 4) / 15, ready: (both & 15) / 15})
    }
    if (t < SHORT - 1000 || t > LONG + 1000) return null
    for (let i = 0, was = 0; i < m; i++) {
      const at = v.getUint16(o) * 2, points = v.getUint16(o + 2), kind = v.getUint8(o + 4); o += 5; const home = place(), x = small(), z = small(), from = place(), arch = v.getUint16(o) / 1e4, dur = v.getUint16(o + 2), trip = v.getUint16(o + 4) / 65535, sits = !!(kind & 1); o += 7
      if (at < was || at > t + 500 || points > 1600 || kind > 3 || x * x + z * z > 1 || arch > 1 || !sits && (dur < 100 || dur > 6000) || home[1] < -.05) return null
      was = at; catches.push({t: at, points, sits, fled: !!(kind & 2), home, up: [x, Math.sqrt(1 - x * x - z * z), z], from, arch, dur, trip})
    }
    return {id: v.getUint32(2), swatted, steps, catches}
  } catch { return null }
}

// ---------- on the shelf of the arcade ----------
// A list there has the lowest number first and one round per player. Ours count down with the minutes, so the newest
// come first. There is a list for each kind of round: who catches three flies does not have to hunt against thirty.
const LISTS = ['few', 'some', 'many'], kind = n => n < 7 ? 0 : n < 15 ? 1 : 2, name = k => `hunt-${REV}-${LISTS[k]}`
const memory = {get(k) { try { return localStorage.getItem(k) } catch { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch {} }}
const mine = () => (memory.get('spider-tapes') || '').split(',').filter(Boolean)
export const stamp = now => clamp(3_600_000 - Math.floor((now - Date.UTC(2026, 11, 1)) / 60_000), 1000, 3_600_000)
let kept = 0
export function keep(shelf, tape, now = Date.now()) {
  if (!tape) return false; memory.set('spider-pace', tape.catches.length)
  if (!shelf?.save || kept >= 3) return false; kept++; memory.set('spider-tapes', [tape.id, ...mine()].slice(0, 24).join())
  try { return shelf.save(stamp(now), encode(tape), {board: name(kind(tape.catches.length))}) } catch { return false }
}
// Rounds of others, first those about as good as this player's last one.
export async function borrow(shelf, {want = 4, pace = Number(memory.get('spider-pace')) || 0, own = mine()} = {}) {
  const first = kind(pace), found = []; if (!shelf?.list) return found
  for (const k of [first, first === 0 ? 1 : first - 1, first === 0 ? 2 : first === 1 ? 2 : 0]) {
    const list = await Promise.resolve().then(() => shelf.list({board: name(k), limit: 5})).catch(() => [])
    for (const g of Array.isArray(list) ? list : []) { const tape = decode(g?.data); if (tape && !own.includes(String(tape.id)) && !found.some(f => f.id === tape.id)) found.push({...tape, name: String(g.name || 'Guest').slice(0, 24)}) }
    if (found.length >= want) break
  }
  return found
}

// As long as hardly anybody has been recorded, nobody hunts alone: these were played by a pretend player (tools/recorded.mjs
// --bots) and say so. First those about as good as this player's last round. They are fetched only when they are needed.
export async function bots(pace = Number(memory.get('spider-pace')) || 0) {
  const {BOTS} = await import('./bots.js'), off = b => abs(b.catches.length - pace)
  return BOTS.map(([name, data]) => ({...decode(data), name, bot: true})).sort((a, b) => off(a) - off(b))
}

// ---------- played back ----------
// Everyone starts at the same place. This one starts at another, and is back on its own way within the first steps.
export function aside(steps, by, until = Infinity) {
  const [first] = steps, off = steps.find(s => s.mode === 'ground' && abs(s.at[1] - first.at[1]) > .003), end = max(300, min(until, off ? off.t : Infinity) - 200); let gone = 0, last = first
  return steps.map(s => { gone += hypot(s.at[0] - last.at[0], s.at[2] - last.at[2]); last = s; const u = min(1, max(gone / .1, s.t / end)), k = 1 - u * u * (3 - 2 * u); return k ? {...s, at: [s.at[0] + by[0] * k, s.at[1], s.at[2] + by[1] * k]} : s })
}
// The same handle as the track of a live rival. `start()` is when the round began. After its end it stays where it is.
export function createReel(steps, start, open) {
  let i = 1; const list = steps.map(s => ({...s, here: true})), sample = createPath(open)
  return {list,
    at(now) { now -= start(); if (i > 1 && list[i - 1].t > now) i = 1; while (i < list.length - 1 && list[i].t <= now) i++; return sample(list[i - 1], list[i], now) }}
}

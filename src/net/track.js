// Where another spider is, from the few snapshots a second that arrive. Each carries the moment it was taken,
// so the other spider is shown a little in the past, always between two places it really was at. How little is
// measured: as long as one snapshot has to last until the next one comes in.
import {ridingPose} from './tower.js'
const MODES = ['ground', 'push', 'air', 'reel'], WRAP = 1e7, KEEP = 16
export const LAG = {least: 90, most: 450}, JUMP = .25 // ms; m, further than anything moves between two snapshots
// A relay can keep echoing a sleeping peer's last pose. Count its timestamp, never
// the number of messages. Active players send roughly 75 poses in this window.
export const PRESENT_MS = 5000
export const present = (p, now) => p.here && !p.away && Math.abs(now - p.t) < PRESENT_MS
export const STATE = 16, HUES = 15 // numbers a player sends; colours to pick from
const {round, abs, hypot, max, min, PI} = Math, clamp = (v, a, b) => max(a, min(b, v))

// `nerve` is how many hits it still takes, 0 for somebody who cannot be fought: an older version of the game, or one that is out.
// The high bits carry an emote, level and pounce strength, then a title ID, stars and both upgrades. The sign bit is the leg drive. Keep the low bits and the
// 16-number message usable by older clients. Level zero identifies their snapshots.
// Which way a beginner looks travels in the length of `q`, in steps of ten degrees. Every version sets that to one again, and the
// relay lets 900 to 1100 pass. A length of 1000 says nothing about it: an older version, or one that needs no fly in sight.
const WAYS = 36, lengthen = look => { const n = ((round(look / PI / 2 * WAYS) % WAYS) + WAYS) % WAYS; return 1000 + 5 * (n < WAYS / 2 ? n - WAYS / 2 : n - WAYS / 2 + 1) }
const looking = size => { const n = round((size - 1000) / 5); return !n || abs(n) > WAYS / 2 ? null : (n < 0 ? n + WAYS / 2 : n + WAYS / 2 - 1) * 2 * PI / WAYS }
export function pack({t, at, q, look = null, mode, riding, flight, crouch, ready, reach = false, here, chosen, flat, away, over, learning, nerve = 0, safe, hurt, beaten, wave, threat, score, run, caught, colour, signal = 0, level = 0, spring = 0, title = 0, stars = 0, shield = false, bionic = false}) {
  // An airborne spider never charges a pounce. Reuse ready 1..100 for a rider
  // so older peers still see a targetable spider in the air. Keep all 16 ranges.
  // `distance` is the place on the strand from its first knot, `t` the same as a part of its length. Without ground under it nobody
  // rears up, and older peers ignore that flag there: on silk it says a leap is coming, in the air that it feels for a strand.
  if (mode === 'silk') {
    mode = 'air'
    const mm = round(clamp(riding?.distance || 0, 0, .8) * 1000)
    flight = (mm >> 2) / 100
    crouch = clamp(riding?.t || 0, 0, 1)
    ready = (1 + (mm & 3) + 4 * round(24 * clamp(riding?.blend || 0, 0, 1))) / 100
    threat = riding?.charge > .05
  } else if (mode === 'air') threat = !!reach
  const flags = MODES.indexOf(mode) | here << 2 | !!chosen << 3 | flat << 4 | away << 5 | over << 6 | learning << 7 | (nerve & 3) << 8 | safe << 10 | hurt << 11 | beaten << 12 | wave << 13 | threat << 14
    | (signal & 7) << 15 | (level & 15) << 18 | (spring & 3) << 22 | (title & 15) << 24 | clamp(stars, 0, 3) << 28 | shield << 30 | bionic << 31
  return [((round(t) % WRAP) + WRAP) % WRAP, ...at.map(v => round(v * 1e5)), ...q.map(v => round(v * (look === null ? 1000 : lengthen(look)))), flags, round(clamp(flight, 0, 2) * 100), round(crouch * 100), round(ready * 100), score, run, caught, colour]
}
export function unpack(a, now) {
  if (!Array.isArray(a) || a.length !== STATE || !a.every(Number.isFinite)) return null
  const [stamp, x, y, z, qx, qy, qz, qw, flags, flight, crouch, ready, score, run, caught, colour] = a, size = hypot(qx, qy, qz, qw)
  if (abs(x) > 4e5 || abs(y) > 4e5 || abs(z) > 4e5 || size < 100) return null
  const silk = (flags & 3) === 2 && ready >= 1 && ready <= 100
  const pose = {t: stamp + round((now - stamp) / WRAP) * WRAP, at: [x / 1e5, y / 1e5, z / 1e5], q: [qx / size, qy / size, qz / size, qw / size], look: looking(size), mode: MODES[flags & 3],
    here: !!(flags & 4), chosen: !!(flags & 8), flat: !!(flags & 16), away: !!(flags & 32), over: !!(flags & 64), learning: !!(flags & 128),
    nerve: flags >> 8 & 3, safe: !!(flags & 1024), hurt: !!(flags & 2048), beaten: !!(flags & 4096), wave: !!(flags & 8192), threat: !!(flags & 16384),
    signal: (flags >> 15 & 7) <= 4 ? flags >> 15 & 7 : 0, level: min(10, flags >> 18 & 15), spring: flags >> 22 & 3, title: flags >> 24 & 15, stars: flags >> 28 & 3, shield: !!(flags & (1 << 30)), bionic: !!(flags & (1 << 31)),
    flight: clamp(flight / 100, 0, 2), crouch: clamp(crouch / 100, 0, 1), ready: clamp(ready / 100, 0, 1), score: max(0, round(score)), run: max(0, round(run)), caught: max(0, round(caught)), colour: clamp(round(colour), 0, HUES)}
  if (silk && !pose.flat && !pose.beaten) {
    pose.mode = 'silk'
    pose.riding = {distance: (4 * clamp(flight, 0, 200) + ((ready - 1) & 3)) / 1000, t: pose.crouch, blend: ((ready - 1) >> 2) / 24, charge: pose.threat ? 1 : 0}
    pose.flight = pose.crouch = pose.ready = 0
  }
  pose.reach = pose.mode === 'air' && pose.threat; if (pose.mode === 'silk' || pose.mode === 'air') pose.threat = false
  return pose
}
// The short way round between two orientations, straight and then set to length. Fine for steps this small.
export function between(a, b, k) { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => v + (b[i] * s - v) * k), l = hypot(...q) || 1; return q.map(v => v / l) }

// How the player's spider holds itself, for everyone else.
const ease = (v, most) => { v = clamp(v / most, 0, 1); return v * v * (3 - 2 * v) }
export function posture(p, now) {
  const {mode, riding} = p
  if (mode === 'silk' && riding) {
    // A tape stores an airborne pose, and a rider may hang there for as long as it likes: legs halfway between leaping and landing.
    return {mode, riding, flight: .4, crouch: 0, ready: 0, reach: false}
  }
  const air = mode === 'air' || mode === 'push'
  // Ground poses have no flight progress. Live rides encode the base and
  // requested tier (tower.js). Other contacts use the older grip and age
  // bins. The actual height stays in the full precision position. Local
  // recordings need only the grip, since the other player isn't replayed.
  let flight = air ? p.airTime / max(.02, p.flight) : mode === 'ground' ? p.backStep || 0 : 0
  if (mode === 'ground' && flight && now != null) {
    if (p.stackBase?.live && p.stackLevel >= 2) return ridingPose(p)
    const age = now - (p.onBack?.sampled ?? NaN)
    const bin = Number.isFinite(age) ? clamp(round((age - 100) / 20), 0, 18) : 19
    flight = (10 * bin + clamp(round(flight * 10), 1, 10)) / 100
  }
  return {mode, riding, flight,
    crouch: max(p.landing, p.charging ? ease(p.ready, .12) : 0), ready: p.charging ? ease(p.ready, .16) : 0, reach: air && !!p.grab}
}
// The pose between two that are known. `speed` in m/s and `vel` come from the two.
export function amid(a, b, t) {
  if (!a || t >= b.t) return {...b, vel: [0, 0, 0], speed: 0, cut: false}
  const far = hypot(b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]), span = max(1, b.t - a.t) / 1000
  if (far > JUMP || !a.here) return {...b, vel: [0, 0, 0], speed: 0, cut: true}
  const early = t < a.t, k = clamp((t - a.t) / (span * 1000), 0, 1), vel = !early ? b.at.map((v, n) => (v - a.at[n]) / span) : [0, 0, 0], mix = n => a[n] + (b[n] - a[n]) * k
  const pose = {...a, at: a.at.map((v, n) => v + (b.at[n] - v) * k), q: between(a.q, b.q, k), flight: a.mode === b.mode ? max(a.flight, mix('flight')) : a.flight, crouch: mix('crouch'), ready: mix('ready'), score: b.score, caught: b.caught, run: b.run, vel, speed: early ? 0 : far / span, cut: false}
  pose.sampled = early ? a.t : t
  if (a.mode === 'ground' && b.mode === 'ground') {
    pose.flight = mix('flight')
    // Choose the nearer sample for discrete seat changes. Blend grip and
    // body position continuously, including the first step onto a back.
    if (k >= .5 || (a.stackKey == null && b.stackKey != null && pose.flight > 0)) {
      pose.stackKey = b.stackKey; pose.stackLevel = b.stackLevel
    }
    if (a.support && b.support) pose.support = a.support.map((v, i) => v + (b.support[i] - v) * k)
    else pose.support = a.support || b.support
  }
  // It holds on until the pose without a strand is due. `leaving`: it leaps somewhere on the way there. `soon`: it is about to take hold.
  pose.soon = b.riding && !a.riding ? k : 0
  if (a.riding) { const from = a.riding, to = b.riding || from, m = n => from[n] + (to[n] - from[n]) * k; pose.riding = {t: m('t'), distance: m('distance'), blend: m('blend'), charge: m('charge'), leaving: b.mode === 'air'} }
  return pose
}

// Two real positions can be on opposite sides of a curved object after a gap.
// Test the straight shortcut once per segment. If it crosses the kitchen mesh,
// hold the first pose until the second is due, then replant the feet there.
export function createPath(open) {
  if (!open) return amid
  let from, to, blocked, held, cutAt
  return (a, b, t) => {
    if (from !== a || to !== b) {
      from = a; to = b
      blocked = a && (a.run !== b.run || !open(a.at, b.at))
    }
    // The simulation and the mesh may both read a recording in one frame.
    if (!a) held = null
    if (held && t >= held.t) { cutAt = t; held = null }
    const cut = t === cutAt
    if (blocked && t < b.t) {
      held = b
      return {...a, vel: [0, 0, 0], speed: 0, cut}
    }
    const pose = amid(a, b, t)
    if (cut) pose.cut = true
    return pose
  }
}

export function createTrack(open) {
  const list = [], sample = createPath(open); let lag = 160
  return {list, get lag() { return lag }, get newest() { return list.at(-1) },
    push(p, now) {
      const last = list.at(-1); if (last && p.t <= last.t) return
      if (last) { const need = clamp(now - last.t + 8, LAG.least, LAG.most); lag = need > lag ? need : lag + (need - lag) * .04 }
      list.push(p); if (list.length > KEEP) list.shift()
    },
    // The pose at this moment.
    at(now) {
      if (!list.length) return null
      const t = now - lag; let i = list.length - 1; while (i > 0 && list[i - 1].t > t) i--
      return sample(list[i - 1], list[i], t)
    }}
}

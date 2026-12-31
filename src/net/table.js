// One kitchen shared by everybody who plays. It has no clock and no rounds: it goes on as long as somebody is there, and
// whoever comes in hunts at once. The realtime server only passes messages on, so one of the players is the host: the one
// who has been there longest. The host owns the flies and the swatter, and settles who caught what. Nothing here knows
// about three.js or sockets, so all of it is tested.
//
// Nothing that moves is streamed. A fly is a record: where from, where to, how high over things, when. Everybody works out the same
// flight from it, whenever they came in. Records are repeated all the time, so a lost message heals by itself.
// Times are ms on the clock of the server, which everyone reads from its snapshots. In a record they count from
// the start of this world, `round`. Places are metres, sent as tenths of a millimetre.
export const COUNT = 18
export const LONGEST = 1e9, STALE = 8e8 // ms: no time in a record is further from the start than this, and a world this old starts anew (after nine days without a break)
export const CALM = 13_000, VACANT = 2500 // ms the swatter leaves somebody alone who has just come in, and ms without anybody else before recorded rivals come
export const AHEAD = 120 // flies and swatter are announced this long before they move, so everyone sees it start at once
export const CONTEST = 150, REACH = .1, FAR = .15 // how long a catch stays open for an earlier one, how near a rival has to be for that, and how far off a claim may be
export const BEAT = 500, FLUSH = 66, SILENT = 2000, RETRY = 400, GIVE_UP = 3000, BYTES = 480
export const SUPPLY_MS = 30_000
export const DRY = 20_000 // ms without a catch, after which anybody gets a fly in plain sight
export const SNARED = 12_000 // ms to collect a fly once it touches silk
const FRESH_POSE = 350
export const PUT = 0, FLY = 1, CAUGHT = 2

const {abs, floor, hypot, max, min, round, sin, sqrt, PI} = Math
const clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, k) => a + (b - a) * k
const tidy = v => round(v * 1e4) / 1e4, gap = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, FIELDS = 15, WIDE = 30_000
// Everybody is in one kitchen, so nothing that a single player sends may break it for the others once that player is gone. Numbers that
// only ever grow have a top far above what is reached in earnest, and start over there. Nothing begins further ahead than this, ms.
const TOP = 1e6, EARLY = 10_000, next = n => n >= TOP ? 1 : n + 1

export function pack(i, r) { return [i, r.v, r.kind, r.t, r.dur, r.by, ...[...r.from, ...r.home].map(v => round(v * 1e4)), round(r.up[0] * 100), round(r.up[2] * 100), round((r.arch || 0) * 1000) * 2 + (r.fled ? 1 : 0)] }
export function unpack(a) {
  if (!Array.isArray(a) || a.length !== FIELDS || !a.every(v => whole(v, -LONGEST, LONGEST))) return null
  const [i, v, kind, t, dur, by] = a, p = a.slice(6, 14), way = a[14]
  if (!whole(i, 0, COUNT - 1) || v < 1 || !whole(kind, PUT, CAUGHT) || dur < 0 || by < 0 || p.some(n => abs(n) > WIDE) || !whole(way, 0, 2001)) return null
  const x = p[6] / 100, z = p[7] / 100
  return {i, r: {v, kind, t, dur, by, from: p.slice(0, 3).map(n => n / 1e4), home: p.slice(3, 6).map(n => n / 1e4), up: [x, sqrt(max(0, 1 - x * x - z * z)), z], arch: floor(way / 2) / 1000, fled: way % 2 === 1}}
}
export const landed = (r, t) => t >= r.t + r.dur
// Where it is: the same way as in flies.js, without the wobble that is only for show.
export function spot(r, t) {
  const k = r.dur ? clamp((t - r.t) / r.dur, 0, 1) : 1, u = 1.05 * k * k / (k + .05), e = r.fled ? 1 - (1 - u) * (1 - u) : k * k * (3 - 2 * k), at = r.home.map((h, n) => lerp(r.from[n], h, e))
  at[1] += sin(PI * e) * (r.arch || 0); return at
}
// The bite that came first in time wins, not the message that came first. A dead heat goes to whoever has been here longer.
export const settle = claims => claims.reduce((a, b) => b.t < a.t || b.t === a.t && b.id < a.id ? b : a)
export const SOON = 9000, LATE = 1500, NEXT_TO = .12, OFF = .06 // recorded rivals: ms before a bite that a fly is sent there, and when it is too late for that; m the player has to be away from there, and the fly may be off
const SLAM = 75, STAY = 500, SPOKEN = 5200, PEEK = 200 // ms: the swatter on its way down, and how long before a recorded blow it goes for nobody else. How often it is checked who is out of sight
const pace = ms => round(lerp(.72, 1.6, clamp(ms / 110_000, 0, 1)) * 100) / 100, offTable = p => abs(p[0]) > .9 || abs(p[2]) > .5
export const swatTimes = speed => ({hover: 1350 / speed, lock: 300 + 140 / speed, rest: 1175})

// seat(i, how, away, was, goal) finds fly i somewhere to go, or the way to `goal`: {home, up}, and for a flight {from, time, arch}. `how` is 'place', 'leave', 'flee' or
// 'arrive', `was` its record so far. It gives nothing if there is no free way. send(e) reaches everyone else. won/lost tell this player about its own bites.
// ahead(at, way) finds a place in plain sight for somebody at `at`: {home, up}, or nothing.
// search(s, dt, covered, ready, at, seen, free) gives the next blind blow for somebody out of sight at `at`, last seen at `seen`: {x, z, yaw, top, speed}, or nothing.
// It keeps what it has to remember in `s`, and sets `s.seen` when somebody runs out in the middle of it. See search.js.
// cast(at) is asked while nobody else is here. It names recorded rivals who start now, `at` ms after the start, with the times of their own
// round: {catches: [{by, t, home, up, ...}], blows: [{by, t, at}]}, see tape.js.
export function createTable({seat, send, touches, ahead = () => null, cast = () => null, exposed = () => true, search = () => null, random = Math.random, won = () => {}, lost = () => {}}) {
  const s = {me: 1, host: 1, term: 0, round: {n: 0, start: 0}, flies: Array(COUNT).fill(null), strike: null}
  let heard = 0, last = 0, flushed = 0, beaten = 0, turn = 0, ready = 0, blows = 0, vacant = 0
  let people = []
  const changed = new Set(), bites = new Map(), claims = new Map(), verdicts = new Map(), nests = new Map(), guides = new Map(), fed = new Map(), needy = new Set(), old = new Set() // `old`: flies the host of now has not told about yet
  const care = Array.from({length: COUNT}, () => ({alarm: 0, stay: 0, wait: 0})) // what only the host needs to know about a fly

  // What the recorded rivals are going to catch, `i` being the fly that was sent there, and when the swatter comes for them.
  let catches = [], blowsDue = []
  const sent = i => catches.some(c => c.i === i && !c.done), recorded = id => people.some(p => p.id === id && p.recorded)

  const hosting = () => s.host === s.me, running = t => s.round.n > 0 && t >= s.round.start
  function put(i, r) { s.flies[i] = r; changed.add(i); Object.assign(care[i], {alarm: 0, stay: 7000 + random() * 9000, wait: 2300 + random() * 1200}) }
  const calm = p => needy.has(p.id) ? .4 : 1
  const tell = (to, e) => to === s.me ? hear(s.me, e, last) : recorded(to) || send(e)

  // One shell and one pair of legs per stop. Only the host judges contacts,
  // using actual player poses, never a claim about a site or a rendered rival.
  // Repeat [slot, player, life] on every beat for late arrivals and successors.
  // Keep adjacent stops separate. The old contest can finish while somebody
  // else is already touching the next stop. Two alternating pairs suffice.
  const drops = Array(4).fill(null), waiting = Array(4).fill(null)
  const index = (i, slot) => i + (slot % 2) * 2
  let shared = false
  function supplies(now, hunters, slot) {
    for (let i = 0; i < 2; i++) {
      const key = index(i, slot)
      if (drops[key]?.[0] >= slot) continue
      let pending = waiting[key]
      if (pending && pending.slot !== slot) pending = waiting[key] = null
      if (pending) for (const c of pending.all.values()) c.seen = false
      // Allow an earlier contact to arrive over the wire. Keep it if the spider
      // ran past, but discard it if it died, paused, left or started a new life.
      let eligible = 0
      for (const p of hunters) {
        if (p.recorded || p.down || p.mode === 'reel' || (i ? p.bionic : p.shield) || !whole(p.life, 1, TOP)) continue
        eligible++
        const prior = pending?.all.get(p.id)
        if (prior?.life === p.life) { prior.seen = true; continue }
        // Two snapshots can arrive between frames. Check the earlier one
        // first. Freshness matters on admission, not while awaiting a verdict.
        const a = p.earlier
        let stamp = p.id === s.me ? now : p.t
        if (a && a.run === p.life && !a.over && !a.away && !a.beaten && !a.flat && a.mode !== 'reel' &&
            !(i ? a.bionic : a.shield) && contact(i, slot, a.at, a.t, now)) stamp = a.t
        else if (!contact(i, slot, p.at, stamp, now)) continue
        if (!pending) pending = waiting[key] = {slot, since: now, all: new Map()}
        pending.all.set(p.id, {id: p.id, life: p.life, t: min(round(stamp), round(now)), seen: true})
      }
      if (!pending) continue
      for (const [id, c] of pending.all) if (!c.seen) pending.all.delete(id)
      if (!pending.all.size) { waiting[key] = null; continue }
      if (pending.all.size < eligible && now - pending.since < CONTEST) continue
      const first = settle([...pending.all.values()])
      drops[key] = [slot, first.id, first.life]
      // Publish before equipping locally, even if the host leaves next frame.
      waiting[key] = null; flushed = beaten = 0
    }
  }
  function contact(i, slot, pos, stamp, now) {
    const at = stamp - s.round.start
    return abs(now - stamp) <= FRESH_POSE && floor(at / SUPPLY_MS) === slot && touches(i, pos, at)
  }
  function suppliesIn(records, at) {
    if (!Array.isArray(records) || records.length !== 2) return
    shared = true
    for (const [i, d] of records.entries()) {
      if (!Array.isArray(d) || d.length !== 3 || !whole(d[0], 0, floor((at + FRESH_POSE) / SUPPLY_MS)) ||
          !whole(d[1], 1, 36 ** 8 - 1) || !whole(d[2], 1, TOP)) continue
      const key = index(i, d[0])
      if (!drops[key] || drops[key][0] < d[0]) drops[key] = d.slice()
    }
  }
  function drop(i, now, life, previous = false) {
    if (!s.host || !hosting() && !shared) return 'taken'
    const at = now - s.round.start, slot = floor(at / SUPPLY_MS) - Number(previous)
    if (slot < 0 || previous && at % SUPPLY_MS > GIVE_UP) return 'taken'
    const d = drops[index(i, slot)]
    if (!d || d[0] < slot) return 'open'
    return d[0] === slot && d[1] === s.me && d[2] === life ? 'won' : 'taken'
  }

  // ---------- coming and going ----------
  // `others` are the ids already hunting here. Who is only in the menu is not among them. With nobody there this player keeps what it had and hosts.
  function arrive(me, others, t) {
    const alone = !others.length
    waiting.fill(null); shared = false
    s.me = me; s.host = alone ? me : 0; heard = t; claims.clear(); if (!alone) s.term = 0
    if (alone) { renumber(); for (let i = 0; i < COUNT; i++) changed.add(i) }
  }
  // Whoever becomes the host goes on counting from what is there, so it must leave room to count.
  const renumber = () => s.flies.forEach((r, i) => { if (r?.v > TOP / 2) s.flies[i] = {...r, v: 1} })
  function take(t) { s.host = s.me; s.term = min(TOP, s.term + 1); heard = t; renumber(); claims.clear(); verdicts.clear(); nests.clear(); guides.clear(); fed.clear(); ready = max(ready, t + 3000); vacant = t - s.round.start + VACANT; for (let i = 0; i < COUNT; i++) { changed.add(i); care[i].alarm = 0; care[i].wait ||= 2300 + random() * 1200; care[i].stay ||= 7000 + random() * 9000 } }
  function elect(t, awake, slept) {
    const here = awake.some(p => p.id === s.me), gone = s.host && !awake.some(p => p.id === s.host); if (hosting()) { if (!here) s.host = 0; return }
    if (here && awake.length === 1) return take(t) // nobody to wait for
    // Who only looks on, or was asleep, has missed who came after a host that is gone. It listens first, or it would put its own old world in the place of theirs.
    if (gone && (!here || slept)) { s.host = 0; return }
    // A host that is known and gone is replaced at once. Not having heard from it, or not knowing it yet, takes patience.
    if (!(gone || t - heard > SILENT) || !here) return
    // The next in line takes over. If that one says nothing either, anyone does; of two hosts the later term or the lower id stays.
    if (min(...awake.filter(p => p.id !== s.host).map(p => p.id)) === s.me || t - heard > SILENT * 2) take(t); else if (gone) s.host = 0 // whoever is next speaks up in a moment, and is believed whatever the number
  }

  // ---------- the host ----------
  function begin(t, alone, fresh) {
    drops.fill(null); waiting.fill(null)
    s.round = {n: next(s.round.n), start: round(t)}; s.strike = null; claims.clear(); verdicts.clear(); nests.clear(); guides.clear(); fed.clear(); ready = t + 6000; catches = []; blowsDue = []
    for (let i = 0; i < COUNT; i++) s.flies[i] = null
    if (alone) invite(0); else vacant = VACANT
    // What a recorded rival catches early sits there from the start, and so does the first fly of somebody new.
    const first = [], guide = fresh && ahead(fresh.at); for (const c of [...catches].sort((a, b) => a.need - b.need)) if (!c.air && c.need < SOON && first.length < COUNT / 2 && !first.some(o => gap(o.goal.home, c.goal.home) < .05)) first.push(c)
    const last = COUNT - 1; for (let i = 0; i < COUNT; i++) { const c = first[i], {home, up} = seat(i, 'place', null, null, i === last && guide || c?.goal), h = home.map(tidy); if (c) { c.i = i; c.v = 1 } put(i, {v: 1, kind: PUT, t: 0, dur: 0, by: 0, from: h, home: h, up}); if (i === last && guide) lead(fresh, i, 0) }
  }
  function invite(at) {
    vacant = at + VACANT; const {catches: all = [], blows: due = []} = cast(at) || {}
    blowsDue = due.map(b => ({...b, age: b.t, t: b.t + at, done: false}))
    catches = all.map(c => { const air = !c.sits && offTable(c.from), need = at + (c.sits ? c.t : c.t - c.trip * c.dur); return {...c, t: c.t + at, i: -1, v: 0, need, air, goal: c.sits ? {home: c.home, up: c.up} : {home: c.from, up: [0, 1, 0]}, next: 0, going: false, done: false, got: false} })
  }
  function fly(i, t, how, away, by, goal) {
    const was = s.flies[i] || {v: 0}, c = care[i], way = seat(i, how, away, was, goal)
    if (!way) { if (!goal) { c.alarm = 0; c.stay = 1000 + random() * 2000; c.wait += 300 } return false } // boxed in: it tries again later
    const from = (way.from || was.home || way.home).map(tidy), home = way.home.map(tidy)
    put(i, {v: was.v + 1, kind: FLY, t: round(t + AHEAD), dur: round(1000 * (way.time || .7 + gap(from, home) * 1.1)), by, from, home, up: way.up, arch: way.arch || 0, fled: how === 'flee'}); return true
  }
  // Whoever is still learning always has a fly in plain sight, and it stays for a while. So has a novice, who has caught one or two
  // in all: on a phone the second fly was the hard one to find. And so has anybody who has gone without for too long.
  function hungry(t, hunters) {
    needy.clear()
    for (const p of hunters) if (!p.recorded) {
      const f = fed.get(p.id); if (whole(p.caught, 0, LONGEST) && (!f || f.life !== p.life || f.caught !== p.caught)) fed.set(p.id, {life: p.life, caught: p.caught, since: t})
      if (p.learning || p.novice || t - fed.get(p.id)?.since > DRY) needy.add(p.id)
    }
    for (const id of fed.keys()) if (!people.some(p => p.id === id)) fed.delete(id)
  }
  function lead(p, i, t) { guides.set(p.id, {life: p.life, i, v: s.flies[i]?.v, next: t + 2500}); if (i >= 0) care[i].stay = 45_000 }
  const guided = i => [...guides.values()].some(g => g.i === i && g.v === s.flies[i].v)
  function guide(t, hunters) {
    hungry(t, hunters)
    for (const p of hunters) if (needy.has(p.id) && !p.air && p.level > .9) {
      const g = guides.get(p.id), r = g && s.flies[g.i]; if (g && g.life === p.life && (t < g.next || r && r.v === g.v && !claims.has(g.i) && gap(r.home, p.at) < .4)) continue
      const goal = ahead(p.at, p.way); lead(p, -1, t); if (goal) for (const i of spare(goal, t, hunters)) if (go(i, t, goal)) { lead(p, i, t); break }
    }
    for (const id of guides.keys()) if (!needy.has(id)) guides.delete(id)
  }
  // Aim one spare fly at each new strand. It must find an open flight,
  // and cannot displace a learner's guide fly or a recorded hunt.
  const webs = new WeakMap()
  function belongs(r, p) {
    return r?.web && r.web[0] === p.id && r.web[1] === p.life && p.web && gap(r.home, p.web.home) < .001
  }
  function snare(t, hunters) {
    for (const p of hunters) {
      const web = p.web
      if (!web || p.recorded || !whole(p.life, 1, TOP) || !whole(p.id, 1, 36 ** 8 - 1)) continue
      if (!webs.has(web)) webs.set(web, t + 1000)
      if (t < webs.get(web)) continue
      if (s.flies.some(r => belongs(r, p))) { webs.set(web, Infinity); continue } // inherited when the host changed
      webs.set(web, t + 1500)
      for (const i of spare(web, t, hunters)) if (go(i, t, web)) {
        s.flies[i].web = [p.id, p.life]
        webs.set(web, Infinity)
        break
      }
    }
  }
  const stuck = (r, t, hunters) => r.web && t < r.t + r.dur + SNARED && hunters.some(p => belongs(r, p))
  // Running at a fly scares it, creeping up does not, but sitting right next to it for half a second does. Those of a beginner put up with more,
  // and a recorded rival running past does not take the one that sits there for somebody new. Nobody is heard through the table.
  function tend(dt, t, hunters) {
    for (let i = 0; i < COUNT; i++) {
      const r = s.flies[i], c = care[i], held = sent(i); if (claims.has(i)) continue
      if (!r) { if ((c.wait -= dt * 1000) < 0) fly(i, t, 'arrive', null, 0); continue } // it took over before it had heard of this one
      if (r.kind === CAUGHT) { if (t > r.t + c.wait) fly(i, t, 'arrive', null, 0); continue }
      if (!landed(r, t)) continue
      if (r.web) {
        if (!stuck(r, t, hunters) && t >= (r.retry || 0) && !fly(i, t, 'leave', null, 0)) r.retry = t + 1000
        continue
      }
      if (!held && (c.stay -= dt * 1000) < 0) { fly(i, t, 'leave', null, 0); continue }
      let rate = -.8, who = null; const kept = held || guided(i)
      for (const p of hunters) if (!p.air && !(p.level < -.3) && !(kept && p.recorded)) { const d = gap(r.home, p.at), k = d < .12 && p.speed > .06 ? (1 - d / .15) * 5 * calm(p) : d < .035 ? 2 * calm(p) : -.8; if (k > rate) { rate = k; who = p } }
      c.alarm = max(0, c.alarm + dt * rate); if (c.alarm > 1) fly(i, t, 'flee', who.at, who.id)
    }
  }
  // The flies are not those of the recording, so one is sent to where the recorded rival caught its own. If the player eats
  // it first or scares it away, another may still make it. If not, the rival leaps at nothing.
  function lure(c, t, hunters) {
    if (near(c.goal.home, NEXT_TO, hunters) || catches.some(o => o !== c && o.i >= 0 && !o.done && gap(o.goal.home, c.goal.home) < .04)) return
    for (const i of spare(c.goal, t, hunters)) if (go(i, t, c.goal)) { c.i = i; c.v = s.flies[i].v; return }
  }
  // Flies nobody would miss, the nearest first, and one of them on its way.
  const near = (at, far, hunters) => hunters.some(p => !p.recorded && gap(p.at, at) < far), go = (i, t, goal) => fly(i, t, s.flies[i].kind === CAUGHT ? 'arrive' : 'leave', null, 0, goal)
  function spare(goal, t, hunters) {
    const free = []; s.flies.forEach((r, i) => { if (!r || claims.has(i) || sent(i) || guided(i)) return; const gone = r.kind === CAUGHT; if (gone ? t > r.t + 1900 : !r.web && landed(r, t) && care[i].alarm < .2 && !near(r.home, .25, hunters)) free.push({i, far: gone ? 0 : gap(r.home, goal.home)}) })
    return free.sort((a, b) => a.far - b.far).slice(0, 3).map(f => f.i)
  }
  function replay(t, now, hunters) {
    for (const c of catches) {
      if (c.done) continue
      const r = c.i < 0 ? null : s.flies[c.i]; if (r && (r.v !== c.v || claims.has(c.i))) { c.i = -1; c.done = c.going; continue }
      if (!r) {
        if (t > c.need - (c.air ? AHEAD : LATE)) { const i = c.air ? s.flies.findIndex((r, i) => r?.kind === CAUGHT && t > r.t + 1900 && !claims.has(i) && !sent(i)) : -1; if (i < 0) { c.done = true; continue } c.i = i; c.v = s.flies[i].v }
        else { if (!c.air && t > c.need - SOON && t > c.next) { c.next = t + 350; lure(c, t, hunters) } continue }
      }
      // It was caught in flight: off it goes, the way it went then.
      if (!c.sits && !c.going && t >= c.need - AHEAD) { c.going = true; put(c.i, {v: ++c.v, kind: FLY, t: round(c.need), dur: round(c.dur), by: 0, from: c.from.map(tidy), home: c.home.map(tidy), up: c.up, arch: c.arch, fled: c.fled}) }
      if (t < c.t) continue
      c.done = true; const p = people.find(p => p.id === c.by); if (p?.hunting && gap(p.at, spot(s.flies[c.i], t)) < OFF) claim(c.by, c.i, c.v, t, now, people)
    }
  }
  function claim(id, i, v, bite, now, people) {
    const r = s.flies[i], t = now - s.round.start, key = i + '.' + v; if (!r) return
    if (verdicts.has(key)) return tell(id, {k: 'v', to: id, i, v, by: verdicts.get(key)})
    // Bitten just before it took off, by someone who had not heard yet: that counts.
    const known = r.kind !== CAUGHT && (r.v === v || r.v === v + 1 && r.kind === FLY && bite <= r.t), p = people.find(p => p.id === id)
    if (!known || bite < 0 || bite > LONGEST || !p?.at || gap(p.at, spot(r, bite)) > FAR) return tell(id, {k: 'v', to: id, i, v, by: r.kind === CAUGHT ? r.by : 0})
    if (!claims.has(i)) claims.set(i, {at: t, all: []})
    const {all} = claims.get(i); if (!all.some(c => c.id === id)) all.push({id, t: clamp(bite, t - 800, t)})
  }
  function judge(t, hunters) {
    for (const [i, {at, all}] of claims) {
      const r = s.flies[i], first = settle(all), by = first.id, place = spot(r, first.t)
      if (t - at < CONTEST && hunters.some(p => !p.recorded && !all.some(c => c.id === p.id) && gap(p.at, place) < REACH)) continue
      verdicts.set(i + '.' + r.v, by); if (r.kind === FLY) verdicts.set(i + '.' + (r.v - 1), by); if (verdicts.size > 128) verdicts.delete(verdicts.keys().next().value)
      const c = catches.find(c => c.by === by && c.i === i && c.v === r.v); if (c) c.got = true
      // A spider waiting at the midpoint can take it just before its
      // feet touch down. Count the last bite radius, not the whole flight.
      const silk = stuck(r, first.t, hunters) && gap(place, r.home) <= .014 && !recorded(by)
      const home = silk ? r.home : place.map(tidy)
      claims.delete(i); put(i, {v: r.v + 1, kind: CAUGHT, t: round(t), dur: 0, by, from: home, home, up: r.up})
      if (silk) s.flies[i].web = r.web
    }
  }
  // The swatter goes for whoever has hung around in one spot the longest. The longer somebody has been alive, the sooner and
  // the faster it comes for them, so whoever has just come in is not met by the swatter of somebody who is good at this.
  function hunt(now, hunters) {
    for (const b of blowsDue) if (!b.done) { // the recording ends under it
      const t = now - s.round.start, speed = pace(b.age), {hover, lock, rest} = swatTimes(speed), start = b.t - SLAM - lock - hover; if (t < start - SPOKEN) continue
      if (t < start - AHEAD) return
      b.done = true; if (!people.some(p => p.id === b.by && p.hunting) || hunters.some(p => p.learning && gap(p.at, b.at) < .25)) continue // not next to somebody who is still learning
      s.strike = {n: blows = next(blows), who: b.by, t: round(max(start, t)), speed, yaw: round((random() - .5) * 90) / 100, at: b.at.map(tidy), locked: null}; ready = now + AHEAD + hover + lock + rest + 3000; beaten = 0; return
    }
    let worst = null, most = 1, age = 0, blind = null
    for (const p of hunters) if (!p.recorded) {
      let n = nests.get(p.id); if (!n || n.life !== p.life) nests.set(p.id, n = {at: p.at, since: now, came: now, life: p.life, seen: now, peek: now, last: p.at, hunt: {}})
      if (gap(n.at, p.at) > .16 || now - n.seen > 500) { n.at = p.at; n.since = now } n.seen = now // back from a pause it starts counting again
      if (p.learning) n.came = n.since = now // not before somebody knows how to get away
      const alive = now - n.came, k = clamp(alive / 90_000, 0, 1), over = (now - n.since) / lerp(7000, 3400, k), onTop = abs(p.at[0]) < .86 && abs(p.at[2]) < .48 && p.at[1] > -.005
      if (now - n.peek >= PEEK && !blind) {
        const covered = onTop && (!p.air && p.level <= .5 || !exposed(p.at)); if (!covered) n.last = p.at
        const found = search(n.hunt, min(now - n.peek, 1000) / 1000, covered && alive >= CALM && !p.learning, now >= ready, p.at, n.last, (x, z) => !hunters.some(o => o.learning && hypot(o.at[0] - x, o.at[2] - z) < .25)); n.peek = now
        if (n.hunt.seen) { n.at = p.at; n.since = now - 1e5 } // it ran out in the middle of a search: the blow on its way still falls, and the next one is for it
        if (found) blind = {id: p.id, ...found}
      }
      if (alive >= CALM && over > most && !p.air && p.level > .5 && onTop && exposed(p.at)) { worst = p; most = over; age = alive }
    }
    for (const id of nests.keys()) if (!people.some(p => p.id === id)) nests.delete(id)
    if (blind) { // where it comes down is settled from the start, and that is how everybody knows that it follows nobody
      const {id, x, z, top, yaw, speed} = blind, {hover, lock} = swatTimes(speed), at = [x, top, z].map(tidy)
      s.strike = {n: blows = next(blows), who: id, t: round(now - s.round.start + AHEAD), speed, yaw: round(yaw * 100) / 100, at, locked: at}
      ready = now + AHEAD + hover + lock + SLAM + STAY + 300; beaten = 0; return
    }
    if (!worst || now < ready) return
    const speed = pace(age), {hover, lock, rest} = swatTimes(speed)
    s.strike = {n: blows = next(blows), who: worst.id, t: round(now - s.round.start + AHEAD), speed, yaw: round((random() - .5) * 90) / 100, at: worst.at.map(tidy), locked: null}
    ready = now + AHEAD + hover + lock + rest + lerp(6000, 3000, clamp(age / 90_000, 0, 1)); nests.get(worst.id).since = now; beaten = 0
  }

  // ---------- messages ----------
  const strikeOut = () => { const k = s.strike; return k && [k.n, k.who, k.t, round(k.speed * 100), round(k.yaw * 100), ...k.at.map(v => round(v * 1e4)), ...(k.locked || []).map(v => round(v * 1e4))] }
  function strikeIn(a, at) {
    if (!Array.isArray(a) || a.length !== 8 && a.length !== 11 || !a.every(v => whole(v, -LONGEST, LONGEST)) || !whole(a[0], 1, TOP) || a[2] > at + EARLY || !whole(a[3], 50, 300) || a.slice(5).some(v => abs(v) > WIDE)) return
    blows = max(blows, a[0]); const locked = a.length === 11 ? a.slice(8).map(v => v / 1e4) : null
    if (s.strike?.n === a[0]) s.strike.locked ||= locked; else s.strike = {n: a[0], who: a[1], t: a[2], speed: a[3] / 100, yaw: a[4] / 100, at: a.slice(5, 8).map(v => v / 1e4), locked}
  }
  // What changed goes out first, then as many of the others as fit, in turn.
  function flush(t) {
    if (t - flushed < FLUSH || !changed.size && t - beaten < BEAT) return
    const e = {k: 'b', h: s.term, n: s.round.n, s: s.round.start, f: []}, k = strikeOut(); if (k) e.w = k
    if (touches) {
      const at = t - s.round.start, slot = floor(at / SUPPLY_MS)
      const pair = n => [0, 1].map(i => { const d = drops[index(i, n)]; return d?.[0] === n ? d : null })
      e.d = pair(slot)
      if (slot > 0 && at % SUPPLY_MS <= GIVE_UP) {
        const previous = pair(slot - 1)
        if (previous.some(Boolean)) e.p = previous
      }
    }
    const g = [...guides].filter(([, g]) => g.i >= 0).map(([id, g]) => [id, g.i]); if (g.length) e.g = g // so that those players know as well which one sits there for them
    // Keep the 15-field flight intact for older players. Send ownership
    // alongside that same version, including the host's winning bite.
    let size = JSON.stringify(e).length
    const add = i => {
      const r = s.flies[i]; if (!r) return true
      const a = pack(i, r), y = r.web && [i, ...r.web]
      const n = JSON.stringify(a).length + 1 + (y ? JSON.stringify(y).length + (e.y ? 1 : 7) : 0)
      if (size + n > BYTES) return false
      size += n; e.f.push(a)
      if (y) (e.y ||= []).push(y)
      return true
    }
    const sent = new Set(); for (const i of [...changed].sort((a, b) => a - b)) { if (!add(i)) break; changed.delete(i); sent.add(i) }
    if (!changed.size) for (let n = 0; n < COUNT; n++) { const i = turn % COUNT; if (!sent.has(i) && !add(i)) break; turn++ }
    flushed = t; beaten = t; send(e)
  }
  function hear(from, e, t) {
    if (e.k === 'b') {
      if (!whole(e.h, 0, TOP) || !whole(e.n, 0, TOP) || !whole(e.s, 0, t + EARLY) || !Array.isArray(e.f) || from === s.me) return
      // Someone who does not know yet that the host changed. Who knows of no host, back from the menu or another tab, believes the first that speaks.
      if (s.host && (e.h < s.term || e.h === s.term && from > s.host)) return
      const anew = e.h !== s.term || from !== s.host; s.host = from; s.term = e.h; heard = t; if (anew) { claims.clear(); changed.clear(); for (let i = 0; i < COUNT; i++) old.add(i) }
      if (anew) { waiting.fill(null); shared = false }
      if (e.n !== s.round.n || e.s !== s.round.start) { if (e.n !== s.round.n || abs(e.s - s.round.start) > 1000) { s.flies.fill(null); s.strike = null; verdicts.clear(); drops.fill(null) } s.round = {n: e.n, start: e.s} }
      if (touches) { suppliesIn(e.d, t - e.s); if (e.p) suppliesIn(e.p, t - e.s) }
      const websIn = new Map()
      if (Array.isArray(e.y)) for (const y of e.y.slice(0, COUNT))
        if (Array.isArray(y) && y.length === 3 && whole(y[0], 0, COUNT - 1) && whole(y[1], 1, 36 ** 8 - 1) && whole(y[2], 1, TOP))
          websIn.set(y[0], y.slice(1))
      for (const a of e.f.slice(0, COUNT)) {
        const got = unpack(a)
        if (got && got.r.v <= TOP && got.r.dur <= EARLY && got.r.t <= t - e.s + EARLY && (old.delete(got.i) || !s.flies[got.i] || got.r.v > s.flies[got.i].v)) {
          if (got.r.kind !== PUT && websIn.has(got.i)) {
            got.r.web = websIn.get(got.i)
            // If we take over after the fly has gone, its strand is still spent.
            const owner = people.find(p => belongs(got.r, p))
            if (owner) webs.set(owner.web, Infinity)
          }
          s.flies[got.i] = got.r; care[got.i].wait = care[got.i].stay = 0
        }
      }
      if (e.w) strikeIn(e.w, t - e.s)
      guides.clear(); if (Array.isArray(e.g)) for (const g of e.g.slice(0, COUNT)) if (Array.isArray(g) && whole(g[0], 1, 1e15) && whole(g[1], 0, COUNT - 1)) guides.set(g[0], {i: g[1]})
    } else if (e.k === 'c') { if (hosting() && e.n === s.round.n && whole(e.i, 0, COUNT - 1) && whole(e.v, 1, 1e6) && whole(e.t, -LONGEST, LONGEST)) claim(from, e.i, e.v, e.t, t, people)
    } else if (e.k === 'v' && from === s.host && e.to === s.me) {
      const b = bites.get(e.i)
      if (b && b.n === s.round.n && b.v === e.v) end(e.i, b, e.by)
    } else if (e.k === 'l' && s.strike?.n === e.n && from === s.strike.who && Array.isArray(e.at) && e.at.length === 3 && e.at.every(v => whole(v, -WIDE, WIDE))) s.strike.locked ||= e.at.map(v => v / 1e4)
  }

  // ---------- this player ----------
  function end(i, b, by) { bites.delete(i); by === s.me ? won(i, b) : lost(i, by) }
  function bite(i, t, extra) {
    const r = s.flies[i]; if (!r || bites.has(i)) return false
    bites.set(i, {v: r.v, t: round(t - s.round.start), n: s.round.n, first: t, sent: -1e15, extra}); return true
  }
  function chase(t) {
    for (const [i, b] of bites) {
      const r = s.flies[i]
      if (b.n !== s.round.n) end(i, b, 0)
      else if (r && r.v > b.v && (r.kind === CAUGHT || r.kind === PUT || r.t < b.t)) end(i, b, r.kind === CAUGHT ? r.by : 0)
      else if (t - b.first > GIVE_UP) end(i, b, 0)
      else if (t - b.sent > RETRY && s.host) { b.sent = t; const e = {k: 'c', n: b.n, i, v: b.v, t: b.t}; hosting() ? claim(s.me, i, b.v, b.t, t, people) : send(e) }
    }
  }
  // Whoever is under the swatter says where it comes down: they are the one who has to see it right.
  function lock(n, at) { if (s.strike?.n !== n || s.strike.who !== s.me && !recorded(s.strike.who) || s.strike.locked) return; const w = at.map(v => round(v * 1e4)); s.strike.locked = w.map(v => v / 1e4); send({k: 'l', n, at: w}) }

  // Everyone who hunts here, this player (unless it is only in the menu) and the recorded ones included: {id, life, recorded, away, hunting, at: [x, y, z],
  // speed, air, level, learning, novice, caught, way: where it is going or looking}. `life` counts how often it has come in.
  function step(t, crowd) {
    const dt = clamp(t - last, 0, 100) / 1000, slept = t - last > 1000; if (slept) heard = max(heard, t); last = t; // after a sleep the others get a moment to be heard
    people = crowd; const live = crowd.filter(p => !p.recorded); elect(t, live.filter(p => !p.away), slept)
    if (hosting()) {
      const hunters = crowd.filter(p => p.hunting && !p.away), alone = live.length === 1, mine = hunters.some(p => p.id === s.me)
      if (s.round.n ? t - s.round.start > STALE || s.round.start > t + EARLY : hunters.some(p => !p.recorded)) begin(t, alone && mine, hunters.find(p => p.learning && !p.recorded)) // the first needs somebody who hunts, a new one is due either way
      const at = t - s.round.start; if (!alone || crowd.length > 1) vacant = at + VACANT; else if (mine && at >= vacant && running(t)) invite(at)
      if (running(t)) {
        if (touches) {
          const slot = floor(at / SUPPLY_MS)
          if (slot && at % SUPPLY_MS <= GIVE_UP) supplies(t, hunters, slot - 1)
          supplies(t, hunters, slot)
        }
        judge(at, hunters); replay(at, t, hunters); guide(at, hunters); snare(at, hunters); tend(dt, at, hunters); hunt(t, hunters)
      }
    } else waiting.fill(null)
    chase(t); if (hosting()) flush(t)
  }
  return Object.assign(s, {step, hear, arrive, bite, lock, drop, hosting, running, biting: i => bites.has(i), guiding: id => guides.get(id)?.i ?? -1,
    // What a recorded rival really caught, and what it was worth back then.
    earned: id => catches.reduce((a, c) => c.by === id && c.got ? {score: a.score + c.points, caught: a.caught + 1} : a, {score: 0, caught: 0}),
    // It is out, for instance under the swatter.
    dismiss(id) { for (const c of catches) if (c.by === id && !c.done) c.done = true; blowsDue = blowsDue.filter(b => b.by !== id) },
    greet() { for (let i = 0; i < COUNT; i++) changed.add(i) },
    // The clock jumped, for instance from this computer's to the server's.
    shift(ms) { if (hosting() && s.round.n) s.round.start = round(s.round.start + ms); last += ms; heard += ms; ready += ms; flushed = beaten = 0; for (const b of bites.values()) { b.first += ms; b.sent += ms } for (const n of nests.values()) { n.since += ms; n.came += ms; n.seen += ms; n.peek += ms } }})
}

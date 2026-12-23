// Hunting at a shared table. Loaded only when the page is opened with ?room=. It takes the places of the flies and the
// swatter of the single player game, with the same handles, and follows the round everyone shares.
import * as T from 'three'
import {START} from '../player.js'
import {blow} from '../swatter.js'
import {createTable, spot, swatTimes, ROUND, LAST, CAUGHT, FLY} from './table.js'
import {createWire, createClock, ticket, worldOf} from './wire.js'
import {createRival, shade, COLOURS, LAYER} from './rivals.js'
import {pack, unpack, posture} from './track.js'
import {borrow, aside, createReel} from './tape.js'

const V = T.Vector3, UP = new V(0, 1, 0), NOWHERE = new V(0, -9, 0), {smoothstep} = T.MathUtils
const SEND = 66, IDLE = 500 // ms between states while hunting, and while only watching
const GUEST = 900_000_001, APART = .035 // the first id of a recorded rival, far above those of players; m between two who start
const PLACES = [[0, 0], [-.04, .01], [.04, .01], [-.08, 0], [.08, 0], [-.02, .045], [.03, .05], [-.06, .05]] // around where a round begins, m
const AHEAD = [-.024, -.032] // where a recorded rival begins on a phone: next to the player it would be outside the narrow picture

export function join({room, dev, game, scene, camera, bvh, player, flies: own, swatter: tool, caught, toast, audio, exposed, coarse, tape, shelf}) {
  const rivals = new Map(), names = new Map(), people = [], frustum = new T.Frustum(), m4 = new T.Matrix4(), v = new V(), look = new T.Quaternion(), list = document.createElement('ul'), css = n => '#' + shade(n).toString(16).padStart(6, '0')
  list.id = 'rivals'; document.body.append(list); camera.layers.enable(LAYER)
  // The run this player is on belongs to a round; `best` is its best run in it.
  const run = {round: 0, waiting: false, entered: false, best: 0, counted: 0}
  const seat = new V(9, 9, 9)
  const ends = new AbortController()
  let me = 1, colour = 1, last = 0, sent = 0, counting = 0, status = 'connecting', board = '', seated = false, moving = 0, shown = 0, now = 0
  const clock = createClock(Date.now() - performance.now()), here = () => clock.at(performance.now())

  const table = createTable({
    // The host's own flies find the way, and everyone flies it.
    seat(i, how, away, was, goal) {
      const f = own.flies[i]; if (how === 'place') own.place(f, goal)
      else if (how === 'arrive') { own.arrive(f, goal); if (!f.alive) return null }
      else { f.pos.fromArray(was.home); own.leave(f, away && v.fromArray(away), how === 'flee', goal); if (f.trip) return null }
      return {home: f.home.toArray(), up: f.up.toArray(), from: f.from.toArray(), time: f.time, arch: f.arch}
    },
    cast: () => invite(), send: e => wire.event(e), exposed: at => exposed(v.fromArray(at)),
    won(i, b) { caught(b.extra.at, b.extra.air, b.extra.bite) },
    lost(i, by) { const f = own.flies[i]; f.held = 0; f.g.visible = false; if (by) toast(`${names.get(by) || 'Someone'} was faster`, true) }
  })

  // ---------- the others ----------
  function meet({id, name, state}) {
    names.set(id, name); part(id); rivals.set(id, {id, name, colour: 0, state: null, body: null, tag: null}); hear(id, state)
  }
  function label(name, colour, note = '') {
    const tag = document.createElement('div'); tag.className = 'tag'; tag.append(document.createElement('i'), name); if (note) { const small = document.createElement('small'); small.textContent = note; tag.append(small); tag.classList.add('recorded') }
    tag.style.setProperty('--c', css(colour)); document.querySelector('#shade').after(tag); return tag // behind the buttons and the menu
  }
  function hear(id, state) {
    const r = rivals.get(id), p = unpack(state, here()); if (!r || !p) return; r.state = p
    if (p.colour !== r.colour) { r.colour = p.colour; r.body?.paint(p.colour); r.tag?.style.setProperty('--c', css(p.colour)); dress() }
    if (p.here && !r.body) { // someone who only looks on costs nothing
      r.body = createRival({scene, bvh, id, name: r.name, colour: r.colour, thrift: coarse})
      r.tag = label(r.name, r.colour)
    }
    r.body?.track.push(p, here())
  }
  function part(id) { const r = rivals.get(id); if (!r) return; r.body?.remove(); r.tag?.remove(); rivals.delete(id) }
  const live = () => [...rivals.values()].filter(r => !r.recorded), clear = () => { for (const r of live()) part(r.id) }
  // Everyone has a colour of their own. If two pick the same one at once, whoever came later picks again.
  function dress() {
    const others = [...rivals.values()]; if (colour && !others.some(r => r.colour === colour && r.id < me)) return
    colour = COLOURS.findIndex((_, i) => !others.some(r => r.colour === i + 1)) + 1; sent = 0
  }
  function message(m, at) {
    const t = clock.at(at)
    if (m.t === 'welcome') { clear(); me = m.id; for (const p of m.players) meet(p); table.arrive(me, m.players.map(p => p.id), t); colour = 0; dress(); if (run.entered && run.waiting && player.pos.distanceTo(seat) < .002) sit(); share(t) } // it sat down before it knew who is here
    else if (m.t === 'snap') { if (m.jump) { table.shift(m.jump); sent = 0; for (const r of live()) if (r.body) r.body.track.list.length = 0 } for (const [id, s] of m.players) if (id !== me) hear(id, s) }
    else if (m.t === 'join') { meet(m.player); table.greet(); if (run.entered) toast(`${m.player.name} joined`) }
    else if (m.t === 'leave') { const r = rivals.get(m.id); if (r?.state?.here && run.entered) toast(`${r.name} left`, true); part(m.id) }
    else if (m.t === 'event') table.hear(m.from, m.e, t)
  }
  // ---------- recorded rivals ----------
  // Nobody else here: rounds of others hunt along, one on a phone and two elsewhere, until somebody sits down. Their
  // bodies are made in the menu, one at a time, since that takes a moment. The recordings take turns.
  const guests = [], tapes = []; let rest = 0
  if (shelf) borrow(shelf).then(found => { if (!ends.signal.aborted) tapes.push(...found.map(t => ({...t, used: Math.random()}))) })
  function prepare(real) {
    if (guests.length >= Math.min(coarse ? 1 : 2, tapes.length) || game.screen === 'play' || (rest += real) < .4) return; rest = 0
    const id = GUEST + guests.length; guests.push({id, recorded: true, name: '', colour: guests.length + 1, state: null, tag: null, body: createRival({scene, bvh, id: 40 + guests.length, colour: guests.length + 1, thrift: coarse})})
  }
  // The table asks for them as a round starts, and gets what they are going to catch and where the swatter ends it.
  function invite() {
    dismiss(true); if (live().some(r => r.state?.here)) return null
    const cast = {catches: [], blows: []}, at = [[player.pos.x, player.pos.z]], taken = [], used = []
    for (const g of guests) {
      const round = tapes.filter(r => !used.includes(r) && !(r.swatted && cast.blows.some(b => Math.abs(b.t - r.steps.at(-1).t) < 6000))).sort((a, b) => taken.includes(a.name) - taken.includes(b.name) || a.used - b.used)[0]; if (!round) break
      round.used = 1 + now; used.push(round); taken.push(round.name); names.set(g.id, round.name)
      // Everyone starts at the same place, so this one may have to begin next to it.
      const [x, , z] = round.steps[0].at, clash = (x, z) => at.some(p => Math.hypot(p[0] - x, p[1] - z) < APART), place = clash(x, z) && (coarse ? [AHEAD, ...PLACES] : PLACES).map(p => [START.at.x + p[0], START.at.z + p[1]]).find(p => !clash(...p)), steps = place ? aside(round.steps, [place[0] - x, place[1] - z], round.catches[0].t) : round.steps
      at.push([steps[0].at[0], steps[0].at[2]]); Object.assign(g, {name: round.name, flat: null, gone: 0}); g.body.size = 1; g.body.track = createReel(steps, () => table.round.start)
      g.colour = COLOURS.findIndex((_, i) => i + 1 !== colour && ![...rivals.values()].some(r => r.colour === i + 1)) + 1; g.body.paint(g.colour); g.tag?.remove(); g.tag = label(g.name, g.colour, 'recorded')
      g.state = {here: true, away: false, waiting: false, over: false, flat: false, at: steps[0].at, q: steps[0].q, run: table.round.n, score: 0, caught: 0}; rivals.set(g.id, g)
      cast.catches.push(...round.catches.map(c => ({...c, by: g.id}))); if (round.swatted) { const {t, at} = round.steps.at(-1); cast.blows.push({by: g.id, t, at}) }
    }
    return cast
  }
  // Out of the round. Unless a new one starts right now they shrink out of sight, name first.
  function dismiss(instantly) { for (const g of guests) if (rivals.has(g.id)) { table.dismiss(g.id); g.gone ||= 1e-6; if (instantly) { g.body.hide(); rivals.delete(g.id); g.tag?.remove(); g.tag = null } } }
  function act(real, t) {
    prepare(real); if (live().some(r => r.state?.here)) dismiss()
    for (const g of guests) if (rivals.has(g.id)) {
      if (g.gone) { g.gone += real; g.body.size = 1 - smoothstep(g.gone, .2, .65); if (g.gone > .65) { g.body.hide(); rivals.delete(g.id); g.tag.remove(); g.tag = null } continue }
      const p = g.flat || g.body.track.at(t); Object.assign(g.state, table.earned(g.id), {at: p.at, q: p.q, mode: p.mode, speed: p.speed, flat: !!g.flat, over: !!g.flat || !table.running(t)})
    }
  }
  // The swatter came down: whoever is under it stays there, flat, for the rest of the round.
  function flatten(tool) {
    for (const g of guests) if (rivals.has(g.id) && !g.flat && !g.gone && blow(v.fromArray(g.state.at), tool.at, tool.yaw, tool.top).hit) { const p = g.flat = {...g.body.track.at(now), flat: true, vel: [0, 0, 0], speed: 0, mode: 'ground', flight: 0, crouch: 0, ready: 0}; g.body.track = {list: [], at: () => p}; g.state.flat = g.state.over = true; table.dismiss(g.id) }
  }

  const SAY = {none: ['This table is only on Open Web Arcade. Hunting alone', true], full: ['Every table is full. Hunting alone', true], elsewhere: ['You are at this table in another tab', true], refused: ['The table could not be reached. Hunting alone', true], offline: ['Connection lost. Hunting alone for now', true]}
  const wire = createWire({world: worldOf(room), session: () => ticket(window, {dev}), clock, on: {message, status(name, detail) {
    const back = status === 'offline'; if (name === 'connecting' || name === status) return; status = name
    if (name !== 'online') { clear(); table.arrive(me, [], here()); toast(...SAY[name], 2600) }
    else if (back) toast('Back at the table'); else if (/~\d+$/.test(detail)) toast('That table was full. This is the next one', false, 2600)
  }}})

  // ---------- this player ----------
  const playing = () => game.screen === 'play' && !game.over, waiting = () => run.waiting && game.screen === 'play' && status !== 'connecting' // until then there may be a round to join
  function share(t) {
    const p = player
    wire.state(pack({t: clock.set ? t : 0, at: p.pos.toArray(), q: p.orientation.toArray(), ...posture(p),
      here: clock.set && run.entered, waiting: waiting(), flat: !!p.squash && !!game.over, away: document.hidden, over: !playing(), score: run.best, run: run.round, caught: run.counted, colour}))
    sent = t
  }
  function crowd(t) {
    people.length = 0; people.push({id: me, away: document.hidden, waiting: waiting(), hunting: playing() && run.entered && !run.waiting, at: player.pos.toArray(), speed: player.vel.length(), air: player.mode !== 'ground', level: player.up.y})
    for (const r of rivals.values()) { const p = r.state; if (!p) { people.push({id: r.id, away: false}); continue }
      if (r.recorded) { people.push({id: r.id, recorded: true, hunting: !p.over && !r.gone, at: p.at, speed: p.speed || 0, air: p.mode !== 'ground', level: 1}); continue }
      const list = r.body?.track.list || [], a = list.at(-2), b = p, speed = a ? Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]) / Math.max(.02, (b.t - a.t) / 1000) : 0
      people.push({id: r.id, away: p.away, waiting: p.waiting, hunting: p.here && !p.over && !p.waiting, at: p.at, speed, air: p.mode !== 'ground', level: 1 - 2 * (p.q[0] ** 2 + p.q[2] ** 2)}) }
    return people
  }
  // Nobody starts on top of somebody else. The welcome says who is at the table, but not yet where: two who start at the
  // same moment would pick the same spot, so each begins looking at a place of their own.
  function sit() {
    const taken = live().filter(r => r.state?.here).map(r => r.state.at), at = new V(), ray = new T.Ray(new V(), new V(0, -1, 0)), places = PLACES, mine = live().filter(r => r.id < me).length % places.length
    for (const [x, z] of [...places.slice(mine), ...places.slice(0, mine)]) {
      at.set(START.at.x + x, START.at.y, START.at.z + z); ray.origin.set(at.x, .3, at.z); const hit = bvh.raycastFirst(ray, T.DoubleSide)
      if (!hit || Math.abs(hit.point.y) > .002 || taken.some(p => Math.hypot(p[0] - at.x, p[2] - at.z) < .03)) continue
      for (const p of [player.pos, player.safe, player.launch]) p.copy(at); break
    }
    seat.copy(player.pos)
  }
  // Sit down at the table: into the round if there is enough of it left, otherwise ready for the next.
  function enter() {
    run.entered = true; const t = here(), left = table.round.start + ROUND - t; run.waiting = !(table.round.n && left > LAST && t >= table.round.start); if (!run.waiting) { if (run.round !== table.round.n) run.best = run.counted = 0; run.round = table.round.n } else counting = 0
    sit(); sent = 0; if (SAY[status]) toast(...SAY[status], 2600) // the menu has no room for it
  }
  function follow(t) {
    if (!run.entered) return
    if (run.waiting) {
      const {n, start} = table.round, left = Math.ceil((start - t) / 1000)
      if (status === 'connecting') { if (counting !== -2) { counting = -2; toast('Finding the table', false, 2400) } }
      else if (table.running(t) && n !== run.round && start + ROUND - t > LAST) { run.waiting = false; run.round = n; run.best = run.counted = 0; Object.assign(game, {score: 0, caught: 0, combo: 0, elapsed: 0, longest: 0, sent: false}); document.querySelector('#points').textContent = '0'; tape?.start(); toast('Go!'); audio.play('go') }
      else if (left > 0 && left <= 4 && left !== counting) { counting = left; toast(String(left), false, 800) }
      else if (left <= 0 && table.running(t) && counting !== -1) { counting = -1; toast('Next round in a moment', false, 2400) }
      game.time = ROUND / 1000
    } else {
      game.time = run.round === table.round.n ? Math.min(ROUND, table.round.start + ROUND - t) / 1000 : 0
      if (game.score > run.best) run.best = game.score; run.counted = Math.max(run.counted, game.caught)
    }
    // The clock belongs to everyone, so nothing slows it down, and the swatter is called by the host.
    game.slow = 1; game.onTable = 0
  }
  // In a round the list has another place on a phone, so it fades out, moves and comes back.
  function settle() {
    const playing = game.screen === 'play'; if (playing === seated) return; seated = playing
    list.classList.add('off'); clearTimeout(moving); moving = setTimeout(() => { list.classList.toggle('playing', seated); list.classList.remove('off') }, 300)
  }
  function standings() {
    settle()
    const n = table.round.n, rows = [{me: true, name: 'You', colour, score: run.round === n || run.waiting ? run.best : 0, on: run.entered}, ...[...rivals.values()].filter(r => r.state?.here && !r.gone).map(r => ({name: r.name, recorded: !!r.recorded, colour: r.colour, score: r.state.run === n ? r.state.score : 0, on: !r.state.away}))]
    const text = JSON.stringify(rows.sort((a, b) => b.score - a.score)); if (text === board) return; board = text
    list.replaceChildren(...(rows.length < 2 ? [] : rows).map(r => { const li = document.createElement('li'), dot = document.createElement('i'), name = document.createElement('span'), score = document.createElement('b'); dot.style.setProperty('--c', css(r.colour)); name.textContent = r.name; score.textContent = r.score.toLocaleString('en'); li.className = (r.me ? 'me' : '') + (r.on ? '' : ' out') + (r.recorded ? ' recorded' : ''); li.append(dot, name); if (r.recorded) { const note = document.createElement('small'); note.textContent = 'recorded'; li.append(note) } li.append(score); return li }))
  }

  // Once a frame, before the game does anything.
  function step(real) {
    const t = now = here(); act(real, t); table.step(t, crowd(t)); follow(t)
    if (t - sent >= (run.entered && game.screen === 'play' ? SEND : IDLE)) share(t)
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const r of rivals.values()) if (r.body) {
      r.body.eating = table.flies.some(f => f?.kind === CAUGHT && f.by === r.id && t - table.round.start - f.t < 1500); r.body.update(real, t, frustum, camera.position)
      v.copy(r.body.pos).addScaledVector(UP, .013).project(camera); const near = r.body.shown && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && ['play', 'pause', 'over'].includes(game.screen) && !r.gone
      if (!r.tag) continue
      r.tag.style.opacity = near ? 1 : 0; if (near) r.tag.style.transform = `translate(${(v.x * 50 + 50) * innerWidth / 100}px,${(50 - v.y * 50) * innerHeight / 100}px) translate(-50%,-100%)`
    }
    standings()
  }
  // A page in the background draws nothing, so it cannot host. It says so before it goes quiet.
  document.addEventListener('visibilitychange', () => { const t = here(); table.step(t, crowd(t)); share(t) }, {signal: ends.signal})

  // ---------- flies and swatter, as the game knows them ----------
  const seen = [], frames = {t: 0}
  function mirror(dt, t) {
    const time = t - table.round.start, on = table.running(t) && !(run.waiting && run.entered)
    own.flies.forEach((f, i) => {
      const r = on ? table.flies[i] : null; f.stay = f.wait = 1e9
      if (table.biting(i)) { f.alive = false; return }
      if (!r || r.kind === CAUGHT) { f.alive = false; if (r?.by !== me) f.held = Math.min(f.held, 0); seen[i] = r; return }
      if (seen[i] !== r) {
        const back = !f.alive || r.kind !== FLY; seen[i] = r; f.from.fromArray(r.from); f.home.fromArray(r.home); f.up.fromArray(r.up); f.time = Math.max(.001, r.dur / 1000); f.arch = r.arch || 0; f.fled = !!r.fled; f.alive = true; f.held = 0
        if (back) { f.pos.fromArray(spot(r, time)); f.prev.copy(f.pos); f.pop = r.kind === FLY ? 0 : 1; f.yaw = f.turn = Math.random() * 6.28; f.pitch = 0; f.tilt.setFromUnitVectors(UP, f.up) }
        if (r.kind === FLY && r.by === me) scared = true;
      }
      f.g.visible = true; f.alarm = Math.min(f.alarm, .7); f.trip = r.kind === FLY ? Math.min(1, Math.max(0, (time - r.t) / r.dur - dt * 1000 / r.dur)) : 1
    })
  }
  let scared = false
  const flies = Object.create(own, {
    reset: {value: menu => { if (!menu) enter() }},
    update: {value(dt, time, at, how, onCatch, onScare) {
      const t = now; scared = false; mirror(dt, t); if (scared) onScare()
      const found = own.update(dt, (t - table.round.start) / 1000, playing() && !run.waiting ? at : NOWHERE, how, (p, f) => table.bite(f.index, t, {at: p.clone(), air: player.mode === 'air' && player.leaping, bite: tape?.bite(f)}), () => {})
      // What the others have in their jaws.
      table.flies.forEach((r, i) => { const b = r?.kind === CAUGHT && r.by !== me && rivals.get(r.by)?.body, age = t - table.round.start - (r?.t || 0); if (!b?.shown || age > 1500 || table.biting(i)) return; const {g} = own.flies[i]; g.visible = true; g.position.copy(b.mouth); g.quaternion.copy(b.facing).multiply(CROSS); g.scale.setScalar(size * (1 - .5 * smoothstep(age, 900, 1500))) })
      return found
    }}
  })
  const CROSS = new T.Quaternion().setFromEuler(new T.Euler(.15, 1.45, 0, 'YXZ')), size = own.flies[0].g.scale.x
  const swatter = Object.create(tool, {
    reset: {value() {}},
    update: {value(dt, at, vel, grounded, events) {
      const t = now, k = table.strike, time = t - table.round.start, gone = t - frames.t; frames.t = t
      if (gone > 1000 || !table.running(t) && tool.phase === 'hover') tool.reset()
      let step = gone / 1000
      if (k && k.n !== shown && time >= k.t) {
        shown = k.n; const late = time - k.t; if (late < swatTimes(k.speed).hover) { tool.start(v.fromArray(k.at), k.speed); tool.yaw = k.yaw; step = late / 1000; if (k.who === me && playing()) { audio.play('warn'); toast('Move!', true, 900) } }
      }
      if (tool.phase === 'away') return tool.update(step, at, vel, grounded, events)
      const mine = k?.who === me, one = !mine && rivals.get(k?.who), other = one?.body
      // Once the one it is after has said where it comes down, it comes down there for everybody, and as high.
      if (k?.locked && !mine && (tool.phase === 'lock' || tool.phase === 'slam')) {
        v.set(k.locked[0], tool.at.y, k.locked[2]); if (tool.at.distanceTo(v) > 1e-5) { tool.at.lerp(v, tool.phase === 'slam' ? 1 : 1 - Math.exp(-step * 18)); drape(at) }
        tool.top = k.locked[1]
      }
      const was = tool.phase
      // It follows the one it is after. The rest is each spider's own business: am I under it?
      if (was === 'hover') tool.update(step, mine ? at : one?.recorded ? v.fromArray(k.at) : other?.shown ? other.pos : tool.at, mine ? vel : NONE, grounded, events)
      else tool.update(step, at, vel, grounded, {...events, hit: (how, ...rest) => { flatten(tool); events.hit(playing() && !run.waiting ? how : MISS, ...rest) }})
      if (tool.phase === 'stay' && !tool.body) for (const r of rivals.values()) if (r.state?.flat && blow(v.fromArray(r.state.at), tool.at, tool.yaw, tool.top).hit) tool.body = true // it lies on them too
      if (was === 'hover' && tool.phase === 'lock' && (mine || one?.recorded)) table.lock(k.n, [tool.at.x, tool.top, tool.at.z])
    }}
  })
  const NONE = new V(), MISS = {hit: false, saved: false, close: false}
  // The swatter lays its mark on the table only while it hovers, so it hovers for no time at all.
  function drape(at) { const {phase, t} = tool; tool.phase = 'hover'; tool.t = 0; tool.update(0, at, NONE, true, {}); tool.phase = phase; tool.t = t }
  tool.reset(); for (const f of own.flies) { f.alive = false; f.g.visible = false }
  // The browser may keep a page somebody has left, connection and all. Without this their spider would sit there, frozen.
  addEventListener('pagehide', () => wire.leave(), {signal: ends.signal})
  wire.connect()
  // Gets up from the table: everything of it goes, and the flies and the swatter are the player's own again.
  function leave() {
    wire.close(); ends.abort(); clearTimeout(moving); for (const id of [...rivals.keys()]) part(id); for (const g of guests) g.body.remove(); list.classList.add('off'); setTimeout(() => list.remove(), 350)
    tool.reset(); for (const f of own.flies) f.wait = 0; own.reset(START.at)
  }
  return {step, leave, flies, swatter, table, wire, rivals, run, get me() { return me }, get status() { return status },
    // How many recorded rivals hunt along, for the menu.
    get recorded() { return live().length ? 0 : guests.length }}
}

// The kitchen everybody hunts in. It takes the places of the flies and the swatter of the timed hunt, with the same handles.
// It connects while the menu is open: the others are seen there already, but who only looks is not counted and not drawn.
import * as T from 'three'
import {START} from '../player.js'
import {blow} from '../swatter.js'
import {ROUND, LESSON} from '../round.js'
import {createTable, spot, swatTimes, CAUGHT, FLY} from './table.js'
import {createWire, createClock, ticket, worldOf} from './wire.js'
import {createRival, shade, COLOURS, LAYER} from './rivals.js'
import {coat} from '../coats.js'
import {found} from '../notes.js'
import {pack, unpack, posture} from './track.js'
import {borrow, bots, aside, createReel} from './tape.js'
import {seats} from './seats.js'

const V = T.Vector3, UP = new V(0, 1, 0), NOWHERE = new V(0, -9, 0), {smoothstep} = T.MathUtils
const SEND = 66, IDLE = 500 // ms between states while hunting, and while only watching
const GUEST = 900_000_001, APART = .035, MEET = .07 // the first id of a recorded rival, far above those of players; m between two who start; and how near a player gets to know another kind of spider
const PLACES = [[0, 0], [-.04, .01], [.04, .01], [-.08, 0], [.08, 0], [-.02, .045], [.03, .05], [-.06, .05], [.07, .045], [-.12, .01], [.12, .01], [-.1, .05], [.11, .05]] // around where everyone comes in, m
const AHEAD = [-.024, -.032] // where a recorded rival begins on a phone: next to the player it would be outside the narrow picture
const LIE = 2600, SHRINK = .4, GROW = .45, BETWEEN = .15, ROWS = 6 // ms a flat spider stays; seconds to go, to come, and between two who come; names in the list
// Bodies are kept once they are made, since making one takes a moment and people come and go.
const pool = []; let made = 0

export function join({room, dev, game, scene, camera, bvh, player, flies: own, swatter: tool, caught, toast, audio, exposed, coarse, tape, shelf}) {
  const rivals = new Map(), leaving = new Set(), names = new Map(), people = [], frustum = new T.Frustum(), m4 = new T.Matrix4(), v = new V(), list = document.createElement('ul'), css = n => '#' + shade(n).toString(16).padStart(6, '0')
  list.id = 'rivals'; document.body.append(list); camera.layers.enable(LAYER)
  const run = {life: 0, entered: false} // how often this player has come in, and whether it is in or only in the menu
  const seat = new V(9, 9, 9)
  const ends = new AbortController()
  let me = 1, colour = 1, sent = 0, status = 'connecting', board = '', seated = false, moving = 0, clearing = 0, shown = 0, now = 0, due = 0
  const clock = createClock(Date.now() - performance.now()), here = () => clock.at(performance.now())

  const table = createTable({
    ...seats(own),
    cast: at => invite(at), send: e => wire.event(e), exposed: at => exposed(v.fromArray(at)),
    won(i, b) { caught(b.extra.at, b.extra.air, b.extra.bite) },
    lost(i, by) { const f = own.flies[i]; f.held = 0; f.g.visible = false; if (by) toast(`${names.get(by) || 'Someone'} was faster`, true) }
  })

  // ---------- the others ----------
  const build = () => createRival({scene, bvh, id: 40 + made++, thrift: coarse})
  function lend(colour) { const b = pool.pop() || build(); b.rest(); b.paint(colour); return b }
  function meet({id, name, state}, known) {
    names.set(id, name); part(id, true); rivals.set(id, {id, name, colour: 0, state: null, body: null, tag: null, here: false, fell: 0, grown: 0}); hear(id, state, known)
  }
  function label(name, colour, note = '') {
    const tag = document.createElement('div'); tag.className = 'tag'; tag.append(document.createElement('i'), name); if (note) { const small = document.createElement('small'); small.textContent = note; tag.append(small); tag.classList.add('recorded') }
    tag.style.setProperty('--c', css(colour)); document.querySelector('#shade').after(tag); return tag // behind the buttons and the menu
  }
  function hear(id, state, known) {
    const r = rivals.get(id), p = unpack(state, here()); if (!r || !p) return; r.state = p
    if (p.colour !== r.colour) { r.colour = p.colour; r.body?.paint(p.colour); r.tag?.style.setProperty('--c', css(p.colour)); dress() }
    if (p.here && !r.here && run.entered && !known) toast(`${r.name} is here`)
    else if (!p.here && r.here && run.entered) toast(`${r.name} left`, true)
    r.here = p.here; if (p.here) r.body?.track.push(p, here())
  }
  // Whoever goes shrinks out of sight, name first, unless the picture has no time for that.
  function part(id, instantly) { const r = rivals.get(id); if (!r) return; rivals.delete(id); if (r.body && !instantly) leaving.add(r); else drop(r) }
  function drop(r) { r.tag?.remove(); if (r.body) { r.body.rest(); pool.push(r.body) } r.tag = r.body = null; leaving.delete(r) }
  const live = () => [...rivals.values()].filter(r => !r.recorded), others = () => live().filter(r => r.here), clear = () => { for (const r of live()) part(r.id, true) }
  // Whoever has just come in gets a body. One after the other, so the picture never waits for a whole crowd.
  function embody(real) {
    if ((due -= real) > 0) return; const r = others().find(r => !r.body); if (!r) return
    due = BETWEEN; r.body = lend(r.colour); r.tag = label(r.name, r.colour); r.body.track.push(r.state, here())
  }
  // Flat ones lie there for a while. In the menu nobody stands where the player's own spider is.
  function grow(real, t) {
    for (const r of live()) if (r.body) {
      const p = r.state; if (p.flat) r.fell ||= t; else if (r.fell) r.fell = r.grown = 0
      const out = !p.here || r.fell && t - r.fell > LIE || !run.entered && v.fromArray(p.at).distanceTo(player.pos) < .05
      r.grown = Math.min(1, Math.max(0, r.grown + (out ? -real / SHRINK : real / GROW))); r.body.size = smoothstep(r.grown, 0, 1)
    }
    for (const r of leaving) { r.grown -= real / SHRINK; if (r.grown <= 0) drop(r); else r.body.size = smoothstep(r.grown, 0, 1) }
  }
  function pick(worn, rather = () => true) { const free = COLOURS.map((_, i) => i + 1).filter(n => !worn.includes(n)), best = free.filter(rather), from = best.length ? best : free; return from[Math.floor(Math.random() * from.length)] || 1 }
  // Everyone has a coat of their own. If two pick the same one at once, whoever came later picks again.
  function dress() {
    const all = [...rivals.values()]; if (colour && !all.some(r => r.colour === colour && r.id < me)) return
    colour = pick(all.map(r => r.colour)); sent = 0
  }
  // A page in the background takes no steps, so it is told right away that it cannot host.
  function arrive(ids, t) { table.arrive(me, ids, t); if (document.hidden) table.step(t, crowd()) }
  function message(m, at) {
    const t = clock.at(at)
    if (m.t === 'welcome') { clear(); me = m.id; for (const p of m.players) meet(p, true); arrive(others().map(r => r.id), t); colour = 0; dress(); if (run.entered && player.pos.distanceTo(seat) < .002) sit(); share(t) } // it came in before it knew who is here
    else if (m.t === 'snap') { if (m.jump) { table.shift(m.jump); sent = 0; for (const r of rivals.values()) { if (r.fell) r.fell += m.jump; if (!r.recorded && r.body) r.body.track.list.length = 0 } } for (const [id, s] of m.players) if (id !== me) hear(id, s) }
    else if (m.t === 'join') { meet(m.player); table.greet() }
    else if (m.t === 'leave') { const r = rivals.get(m.id); if (r?.here && run.entered) toast(`${r.name} left`, true); part(m.id) }
    else if (m.t === 'event') table.hear(m.from, m.e, t)
  }
  // ---------- recorded rivals ----------
  // Nobody else here: rounds of others hunt along, one on a phone and two elsewhere, until somebody comes in. The
  // recordings take turns: when one is over, or the swatter had it, another follows. Bots fill in while there are too few.
  const guests = [], tapes = [], most = coarse ? 1 : 2; let rest = 0, waited = false
  const add = (found, used) => { if (!ends.signal.aborted) tapes.push(...found.map((t, i) => ({...t, used: used(i)}))) }
  borrow(shelf).then(found => { add(found, Math.random); return found.length > most ? [] : bots() }).then(found => add(found, i => 1 + i / 100)).catch(() => {}) // players go first
  // Bodies are made where nobody notices the pause: in the menu, under the swatter, or while this player sits still. One at a
  // time: for the recordings, and one for whoever comes next.
  const quiet = () => game.screen !== 'play' || game.over || player.mode === 'ground' && player.vel.length() < .01 && !player.charging
  function prepare(real) {
    if (made > most || !quiet() || (rest += real) < .4) return; rest = 0
    const b = build(); b.rest(); pool.push(b)
  }
  // The table asks for them, and gets what they are going to catch and where the swatter ends it.
  const note = r => r.bot ? 'bot' : 'recorded'
  function invite(from) {
    if (guests.length || others().length || !tapes.length) return null
    if (pool.length < most && made <= most && !waited) { waited = true; return null } // Play was pressed at once: a moment later they come together
    const cast = {catches: [], blows: []}, at = [[player.pos.x, player.pos.z]], taken = [], used = []
    while (guests.length < most && pool.length) {
      const round = tapes.filter(r => !used.includes(r) && !(r.swatted && cast.blows.some(b => Math.abs(b.t - r.steps.at(-1).t) < 6000))).sort((a, b) => taken.includes(a.name) - taken.includes(b.name) || a.used - b.used)[0]; if (!round) break
      const id = GUEST + guests.length, last = round.steps.at(-1); round.used = 1 + now; used.push(round); taken.push(round.name); names.set(id, round.name)
      // Everyone starts at the same place, so this one may have to begin next to it.
      const [x, , z] = round.steps[0].at, clash = (x, z) => at.some(p => Math.hypot(p[0] - x, p[1] - z) < APART), place = clash(x, z) && (coarse ? [AHEAD, ...PLACES] : PLACES).map(p => [START.at.x + p[0], START.at.z + p[1]]).find(p => !clash(...p)), steps = place ? aside(round.steps, [place[0] - x, place[1] - z], round.catches[0].t) : round.steps
      at.push([steps[0].at[0], steps[0].at[2]]); const hue = pick([colour, ...[...rivals.values()].map(r => r.colour)], n => !found().has(coat(n).id)) // first those the player has not met
      const g = {id, recorded: true, bot: !!round.bot, name: round.name, colour: hue, body: lend(hue), tag: label(round.name, hue, note(round)), grown: 0, flat: null, fell: 0, out: false, end: from + last.t, state: {here: true, away: false, over: false, flat: false, at: steps[0].at, q: steps[0].q, score: 0, caught: 0}}
      g.body.track = createReel(steps, () => table.round.start + from); guests.push(g); rivals.set(id, g)
      cast.catches.push(...round.catches.map(c => ({...c, by: id}))); if (round.swatted) cast.blows.push({by: id, t: last.t, at: last.at})
    }
    return cast
  }
  function act(real, t) {
    prepare(real); const company = others().length > 0
    for (const g of [...guests]) {
      if (!g.out && (company || (g.flat ? t - g.fell > LIE : t - table.round.start > g.end + 500))) { g.out = true; table.dismiss(g.id) }
      g.grown = Math.min(1, g.grown + (g.out ? -real / SHRINK : real / GROW)); if (g.grown <= 0) { guests.splice(guests.indexOf(g), 1); part(g.id, true); continue }
      g.body.size = smoothstep(g.grown, 0, 1); const p = g.flat || g.body.track.at(t); Object.assign(g.state, table.earned(g.id), {at: p.at, q: p.q, mode: p.mode, speed: p.speed, flat: !!g.flat, over: !!g.flat || g.out})
    }
  }
  // The swatter came down: whoever is under it lies there, flat.
  function flatten(tool) {
    for (const g of guests) if (!g.flat && !g.out && blow(v.fromArray(g.state.at), tool.at, tool.yaw, tool.top).hit) { const p = g.flat = {...g.body.track.at(now), flat: true, vel: [0, 0, 0], speed: 0, mode: 'ground', flight: 0, crouch: 0, ready: 0}; g.fell = now; g.body.track = {list: [], at: () => p}; g.state.flat = g.state.over = true; table.dismiss(g.id) }
  }

  const SAY = {none: ['The shared kitchen is only on Open Web Arcade. Hunting alone', true], full: ['The kitchen is full. Hunting alone', true], elsewhere: ['You are in the kitchen in another tab', true], refused: ['The kitchen could not be reached. Hunting alone', true], offline: ['Connection lost. Hunting alone for now', true]}
  const wire = createWire({world: worldOf(room), session: () => ticket(window, {dev}), clock, on: {message, status(name, detail) {
    const back = status === 'offline'; if (name === 'connecting' || name === status) return; status = name
    if (name !== 'online') { clear(); arrive([], here()); if (run.entered) toast(...SAY[name], 2600) } // the menu says it in its own words
    else if (run.entered && back) toast('Back in the kitchen'); else if (/~\d+$/.test(detail)) toast('That kitchen was full. This is the next one', false, 2600)
  }}})

  // ---------- this player ----------
  const playing = () => game.screen === 'play' && !game.over, learning = () => playing() && game.lesson > 0 && game.lesson < LESSON
  function share(t) {
    const p = player
    wire.state(pack({t: clock.set ? t : 0, at: p.pos.toArray(), q: p.orientation.toArray(), ...posture(p),
      here: clock.set && run.entered, flat: !!p.squash && !!game.over, away: document.hidden, over: !playing(), learning: learning(), score: game.score, run: run.life, caught: game.caught, colour}))
    sent = t
  }
  // Whoever is only in the menu is not here, and whoever has not been heard from yet is not either.
  function crowd() {
    people.length = 0; if (run.entered) people.push({id: me, life: run.life, away: document.hidden, hunting: playing(), learning: learning(), at: player.pos.toArray(), way: player.vel.length() > .06 ? player.vel.toArray() : null, speed: player.vel.length(), air: player.mode !== 'ground', level: player.up.y})
    for (const g of guests) people.push({id: g.id, recorded: true, hunting: !g.state.over, at: g.state.at, speed: g.state.speed || 0, air: g.state.mode !== 'ground', level: 1})
    for (const r of others()) {
      const p = r.state, a = r.body?.track.list.at(-2), speed = a ? Math.hypot(p.at[0] - a.at[0], p.at[1] - a.at[1], p.at[2] - a.at[2]) / Math.max(.02, (p.t - a.t) / 1000) : 0
      people.push({id: r.id, life: p.run, away: p.away, hunting: !p.over, learning: p.learning, at: p.at, way: a && speed > .06 ? p.at.map((v, n) => v - a.at[n]) : null, speed, air: p.mode !== 'ground', level: 1 - 2 * (p.q[0] ** 2 + p.q[2] ** 2)})
    }
    return people
  }
  // Nobody starts on top of somebody else. Two who come in at the same moment do not know it of each other yet and would
  // pick the same spot, so each begins looking at a place of their own.
  function sit() {
    const taken = others().map(r => r.state.at), at = new V(), ray = new T.Ray(new V(), new V(0, -1, 0)), places = PLACES, mine = live().filter(r => r.id < me).length % places.length
    for (const [x, z] of [...places.slice(mine), ...places.slice(0, mine)]) {
      at.set(START.at.x + x, START.at.y, START.at.z + z); ray.origin.set(at.x, .3, at.z); const hit = bvh.raycastFirst(ray, T.DoubleSide)
      if (!hit || Math.abs(hit.point.y) > .002 || taken.some(p => Math.hypot(p[0] - at.x, p[2] - at.z) < .03)) continue
      for (const p of [player.pos, player.safe, player.launch]) p.copy(at); break
    }
    seat.copy(player.pos)
  }
  function enter() { run.entered = true; run.life++; sit(); sent = 0; if (SAY[status]) toast(...SAY[status], 2600) } // the menu has no room for it
  // The kitchen goes on for everybody, so nothing slows it down, the clock of the timed hunt stands still, and the swatter is called by the host.
  function follow() { if (run.entered) { game.time = ROUND; game.slow = 1; game.onTable = 0 } }
  // While hunting the list has another place on a phone, so it fades out, moves and comes back.
  function settle() {
    const playing = game.screen === 'play'; if (playing === seated) return; seated = playing
    list.classList.add('off'); clearTimeout(moving); moving = setTimeout(() => { list.classList.toggle('playing', seated); list.classList.remove('off') }, 300)
  }
  // Rows are kept, so whoever overtakes glides up, and whoever is new fades in.
  const rows = new Map()
  function standings() {
    settle()
    const all = [...(run.entered ? [{id: 0, me: true, name: 'You', colour, score: game.score, on: true}] : []), ...[...rivals.values()].filter(r => r.recorded ? !r.out : r.here).map(r => ({id: r.id, name: r.name, recorded: !!r.recorded, note: r.recorded ? note(r) : '', colour: r.colour, score: r.state.score, on: !r.state.away}))].sort((a, b) => b.score - a.score)
    const top = all.length < (run.entered ? 2 : 1) ? [] : all.slice(0, ROWS); if (top.length && run.entered && !top.some(r => r.me)) top[ROWS - 1] = all.find(r => r.me)
    const text = JSON.stringify(top); if (text === board) return; board = text
    list.classList.toggle('bare', !top.length); clearTimeout(clearing); if (!top.length) { clearing = setTimeout(() => { list.replaceChildren(); rows.clear() }, 320); return }
    const was = new Map([...rows].map(([id, li]) => [id, li.offsetTop]))
    for (const [id, li] of rows) if (!top.some(r => r.id === id)) { li.remove(); rows.delete(id) }
    for (const r of top) {
      let li = rows.get(r.id); const fresh = !li; if (fresh) { li = document.createElement('li'); li.append(document.createElement('i'), document.createElement('span'), ...(r.recorded ? [document.createElement('small')] : []), document.createElement('b')); rows.set(r.id, li) }
      li.children[0].style.setProperty('--c', css(r.colour)); li.children[1].textContent = r.name; if (r.recorded) li.children[2].textContent = r.note; li.lastChild.textContent = r.score.toLocaleString('en'); li.className = (r.me ? 'me' : '') + (r.on ? '' : ' out') + (r.recorded ? ' recorded' : '')
      list.append(li); if (fresh && was.size) li.animate([{opacity: 0}, {}], {duration: 300, easing: 'ease-out'})
    }
    for (const [id, y] of was) { const li = rows.get(id), d = li ? y - li.offsetTop : 0; if (d) li.animate([{transform: `translateY(${d}px)`}, {transform: 'none'}], {duration: 420, easing: 'cubic-bezier(.2,.9,.25,1)'}) }
  }

  // Once a frame, before the game does anything.
  function step(real) {
    const t = now = here(); act(real, t); embody(real); grow(real, t); table.step(t, crowd()); follow()
    if (t - sent >= (run.entered && game.screen === 'play' ? SEND : IDLE)) share(t)
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const r of [...rivals.values(), ...leaving]) if (r.body) {
      r.body.eating = table.flies.some(f => f?.kind === CAUGHT && f.by === r.id && t - table.round.start - f.t < 1500); r.body.update(real, t, frustum, camera.position)
      v.copy(r.body.pos).addScaledVector(UP, .013).project(camera); const near = r.body.shown && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && ['play', 'pause', 'over'].includes(game.screen) && r.grown > .9
      if (!r.tag) continue
      r.tag.style.opacity = near ? 1 : 0; if (near) r.tag.style.transform = `translate(${(v.x * 50 + 50) * innerWidth / 100}px,${(50 - v.y * 50) * innerHeight / 100}px) translate(-50%,-100%)`
    }
    standings()
  }
  // A page in the background draws nothing, so it cannot host. It says so before it goes quiet.
  document.addEventListener('visibilitychange', () => { const t = here(); table.step(t, crowd()); share(t) }, {signal: ends.signal})

  // ---------- flies and swatter, as the game knows them ----------
  const seen = [], frames = {t: 0}
  function mirror(dt, t) {
    const time = t - table.round.start, on = table.running(t)
    own.flies.forEach((f, i) => {
      const r = on ? table.flies[i] : null; f.stay = f.wait = 1e9
      if (table.biting(i)) { f.alive = false; return }
      if (!r || r.kind === CAUGHT) { f.alive = false; if (r?.by !== me) f.held = Math.min(f.held, 0); seen[i] = r; return }
      if (seen[i] !== r) {
        const back = !f.alive || r.kind !== FLY; seen[i] = r; f.from.fromArray(r.from); f.home.fromArray(r.home); f.up.fromArray(r.up); f.time = Math.max(.001, r.dur / 1000); f.arch = r.arch || 0; f.fled = !!r.fled; f.alive = true; f.held = 0
        if (back) { f.pos.fromArray(spot(r, time)); f.prev.copy(f.pos); f.pop = r.kind === FLY || time > 1500 ? 0 : 1; f.yaw = f.turn = Math.random() * 6.28; f.pitch = 0; f.tilt.setFromUnitVectors(UP, f.up) }
        if (r.kind === FLY && r.by === me) scared = true;
      }
      f.g.visible = true; f.alarm = Math.min(f.alarm, .7); f.trip = r.kind === FLY ? Math.min(1, Math.max(0, (time - r.t) / r.dur - dt * 1000 / r.dur)) : 1
    })
  }
  let scared = false
  const flies = Object.create(own, {
    reset: {value: menu => { if (!menu) enter() }},
    update: {value(dt, time, at, how, onCatch, onScare) {
      if (!run.entered && !others().length) return own.update(dt, time, at, how, onCatch, onScare) // the menu, with nobody in the kitchen: they are only there to look at
      const t = now; scared = false; mirror(dt, t); if (scared) onScare()
      const found = own.update(dt, (t - table.round.start) / 1000, playing() ? at : NOWHERE, how, (p, f) => table.bite(f.index, t, {at: p.clone(), air: player.mode === 'air' && player.leaping, bite: tape?.bite(f)}), () => {})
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
      else tool.update(step, at, vel, grounded, {...events, hit: (how, ...rest) => { flatten(tool); events.hit(playing() ? how : MISS, ...rest) }})
      if (tool.phase === 'stay' && !tool.body) for (const r of rivals.values()) if (r.state?.flat && blow(v.fromArray(r.state.at), tool.at, tool.yaw, tool.top).hit) tool.body = true // it lies on them too
      if (was === 'hover' && tool.phase === 'lock' && (mine || one?.recorded)) table.lock(k.n, [tool.at.x, tool.top, tool.at.z])
    }}
  })
  const NONE = new V(), MISS = {hit: false, saved: false, close: false}
  // The swatter lays its mark on the table only while it hovers, so it hovers for no time at all.
  function drape(at) { const {phase, t} = tool; tool.phase = 'hover'; tool.t = 0; tool.update(0, at, NONE, true, {}); tool.phase = phase; tool.t = t }
  tool.reset()
  // The browser may keep a page somebody has left, connection and all. Without this their spider would sit there, frozen.
  addEventListener('pagehide', () => wire.leave(), {signal: ends.signal})
  wire.connect()
  // Leaves the kitchen: everything of it goes, and the flies and the swatter are the player's own again.
  function leave() {
    wire.close(); ends.abort(); clearTimeout(moving); clearTimeout(clearing); for (const id of [...rivals.keys()]) part(id, true); for (const r of [...leaving]) drop(r); list.classList.add('off'); setTimeout(() => list.remove(), 350)
    tool.reset(); for (const f of own.flies) f.wait = 0; own.reset(START.at)
  }
  const along = () => others().length ? [] : guests.length ? guests : [...tapes].sort((a, b) => a.used - b.used).slice(0, most)
  return {step, leave, flies, swatter, table, wire, rivals, run, get me() { return me }, get status() { return status },
    // The kind of spider that is right next to this one and in the picture, 1 to 12, or 0.
    beside(at) { let best = MEET, kind = 0; for (const r of rivals.values()) if (r.body?.shown && r.body.size > .9 && !r.state?.flat) { const d = r.body.pos.distanceTo(at); if (d < best && (v.copy(r.body.pos).project(camera), v.z < 1 && Math.abs(v.x) < .85 && Math.abs(v.y) < .85)) { best = d; kind = r.body.colour } } return kind },
    // The fly that sits there for somebody new.
    get guide() { return own.flies[table.guiding(me)] },
    // This player goes back to where it only looks.
    out() { run.entered = false; sent = 0 },
    // How many hunt right now, how many recordings would come along, and how many of those are bots, for the menu.
    get here() { return others().length }, get recorded() { return along().length }, get bots() { return along().filter(r => r.bot).length }}
}

// The kitchen everybody hunts in. It takes the places of the flies and the swatter of the timed hunt, with the same handles.
// It connects while the menu is open: the others are seen there already, but who only looks is not counted and not drawn.
import * as T from 'three'
import {START} from '../player.js'
import {blow} from '../swatter.js'
import {ROUND, LESSON} from '../round.js'
import {look, places, blank as untried, BLIND} from '../search.js'
import {createTable, spot, swatTimes, CAUGHT, FLY, landed} from './table.js'
import {createSnares, attached} from './snares.js'
import {createWire, createClock, ticket, worldOf} from './wire.js'
import {createCrossing, streetPose, readStreet} from './crossing.js'
import {ORIGIN} from '../../adventure/world.js'
import {lift} from '../../adventure/towel.js'
import {SEAT} from '../flies.js'
import {createRival, createSpace, shade, COLOURS, LAYER, HAIRS} from './rivals.js'
import {screen as hairScreen} from '../hair.js'
import {coat, SPECIES} from '../coats.js'
import {titles} from '../journal.js'
import {found} from '../notes.js'
import {pack, unpack, posture, present, PRESENT_MS, createTrack} from './track.js'
import {createSupportHistory} from './support.js'
import {towers, keyOf, RISE} from './tower.js'
import {borrow, bots, aside, createReel} from './tape.js'
import {seats} from './seats.js'
import {createFight, createNerve, passed, AFTER, SAFE, MOST, MERCY, NEAR, HIT, BEAT, RESCUE, STRUCK, BEATEN, CLASH, SAVED} from './fight.js'
import {impact} from '../skills.js'
import {showSignal} from '../signals.js'
import {bearing, distance, point} from './bearing.js'
import {beyond, edge, stack} from './pins.js'
import {pane} from '../size.js'
import {createSession} from './session.js'
import {createSupply} from './supply.js'
import {createShell} from './shell.js'
import {createLegs} from './legs.js'
import {createBrawler} from './brawler.js'
import {createLines} from './lines.js'

const V = T.Vector3, UP = new V(0, 1, 0), NOWHERE = new V(0, -9, 0), {smoothstep} = T.MathUtils
const SEND = 66, IDLE = 500 // ms between states while hunting, and while only watching
const GUEST = 900_000_001, APART = .035, MEET = .07 // the first id of a recorded rival, far above those of players; m between two who start; and how near a player gets to know another kind of spider
const PLACES = [[0, 0], [-.04, .01], [.04, .01], [-.08, 0], [.08, 0], [-.02, .045], [.03, .05], [-.06, .05], [.07, .045], [-.12, .01], [.12, .01], [-.1, .05], [.11, .05]] // around where everyone comes in, m
const AHEAD = [-.024, -.032] // where a recorded rival begins on a phone: next to the player it would be outside the narrow picture
const REACH = .3, THREAT = .075, CALM = 15_000, FORWARD = new V(0, 0, 1) // m: how far off another spider can be aimed at, and how near one raises its legs; ms without a hit until a recorded rival has had enough
const LEVEL = .06, FAR = .6 // m: from how much higher or lower, and from how far off, a name also says where
const LIE = 2600, SHRINK = .4, GROW = .45, BETWEEN = .15, ROWS = 6 // ms a flat spider stays; seconds to go, to come, and between two who come; names in the list
// Bodies are kept once they are made, since making one takes a moment and people come and go.
const pool = [], rack = new T.Group(); let made = 0, seed = null // on the rack are a shell and a set of legs that nobody wears
const make = (scene, bvh, coarse) => createRival({scene, bvh, id: 40 + made++, thrift: coarse})
// The first one is made while the game loads. So what the others are drawn with is built and tried along with everything
// else, and the picture does not stand still for it when somebody comes in.
export function first(scene, bvh, coarse) { if (!made) { const b = seed = make(scene, bvh, coarse); b.rest(); pool.push(b); createShell(rack, LAYER); createLegs(rack, LAYER); rack.traverse(o => { o.name = '' }); scene.add(rack) } }

function pick(worn, fits = () => true) {
  const free = SPECIES.map((_, i) => i + 1).filter(n => !worn.includes(n) && fits(n))
  return free[Math.floor(Math.random() * free.length)]
}
// Two players may choose the same coat. An automatic colour gives way to either of them, or to an earlier automatic pick.
export function roomColour(me, chosen, colour, all) {
  if (chosen) return chosen
  if (colour && !all.some(r => r.colour === colour && (r.state?.chosen || r.id < me))) return colour
  return pick(all.map(r => r.colour)) || colour || 1
}
// A recorded rival prefers an unseen species. If the player wears the last one, let them meet a twin.
export function guestColour(colour, all, notes) {
  const worn = all.map(r => r.colour), unseen = n => !notes.has(coat(n).id)
  return pick([colour, ...worn], unseen) || pick(worn, unseen) || pick([colour, ...worn]) || 1
}

export function join({room, spider, dev, game, scene, camera, bvh, player, skills, flies: own, swatter: tool, caught, beaten, earn, onBeat, onWeb, record, tufts, struckFrom, dressTag, toast, hint, audio, exposed, sight, lostYou, coarse, tape, shelf}) {
  const rivals = new Map(), leaving = new Set(), names = new Map(), people = [], frustum = new T.Frustum(), m4 = new T.Matrix4(), v = new V(), list = document.createElement('ul'), css = n => '#' + shade(n).toString(16).padStart(6, '0')
  list.id = 'rivals'; document.body.append(list); camera.layers.enable(LAYER)
  const run = {life: 0, entered: false, away: document.hidden} // how often this player has come in, and whether it is in or only in the menu
  const seat = new V(9, 9, 9)
  const history = createSupportHistory()
  const self = {pos: player.pos, up: player.up}, summit = new V()
  const start = new V(), end = new V()
  // The host still checks kitchen pickups while its own feet use the street BVH.
  const kitchenRay = new T.Ray()
  function kitchenOpen(a, b) {
    kitchenRay.origin.copy(a)
    const d = kitchenRay.direction.subVectors(b, a).length()
    if (d < .0004) return true
    kitchenRay.direction.divideScalar(d)
    return !bvh.raycastFirst(kitchenRay, T.DoubleSide, 0, d - .0004)
  }
  const open = (a, b) => kitchenOpen(start.fromArray(a), end.fromArray(b))
  const ends = new AbortController()
  const equipped = () => Number.isInteger(game.coat) && game.coat > 0 && game.coat <= COLOURS.length ? game.coat : 0
  let me = 1, chosen = equipped(), colour = chosen || 1, sent = 0, status = 'connecting', board = '', seated = false, moving = 0, clearing = 0, shown = 0, now = 0, due = 0
  const clock = createClock(Date.now() - performance.now()), here = () => clock.at(performance.now())
  const roomLines = []
  let visibleLines = []
  let street = false, leap = 0
  const silk = createLines(rivals, e => wire.event(e))
  const snares = createSnares(bvh, SEAT), wins = []
  const myWeb = () => !street && !player.lineClosing && snares.get(player.line, true)
  const theirWeb = r => r?.silk && r.silk.run === r.state.run && now < r.silk.until && now - r.silkStamp < PRESENT_MS && snares.get(r.silk)
  // During a reconnect the table temporarily hosts its own flies. Wait to
  // hear from the room before handing out gear that another player can take.
  const suppliesReady = () => status === 'online' && clock.set

  const table = createTable({
    ...seats(own),
    touches: (i, at, t) => suppliesReady() && (i ? legSupply : supply).touches(t, start.fromArray(at), kitchenOpen),
    cast: at => invite(at), send: e => wire.event(e), exposed: at => exposed(v.fromArray(at)),
    search(s, dt, covered, ready, at, seen, free) {
      const next = look(s.left ? s : Object.assign(s, untried()), dt, covered, ready, () => places(at, seen, {free}))
      return next && {...next, top: tool.lands(next.x, next.z, next.yaw), speed: BLIND}
    },
    won(i, {n, v, extra: {at, air, bite, life}}) {
      if (street) return
      // Wait for the host to settle a contested fly. Never carry healing into a new life.
      const healed = run.entered && life === run.life && !game.over && !skills.peace && session.feed()
      if (healed) sent = 0
      caught(at, air, bite, healed)
      // A verdict can precede its flight snapshot. Wait for both.
      wins[i] = {n, v, life}
    },
    lost(i, by) { const f = own.flies[i]; f.held = 0; f.g.visible = false; if (by && !street) toast(`${names.get(by) || 'Someone'} was faster`, true) }
  })
  const crossing = createCrossing(table, (e, reserve) => wire.event(e, reserve))

  // ---------- the others ----------
  const build = () => make(scene, bvh, coarse), fit = createSpace(coarse ? HAIRS.thrift : HAIRS.full); let space = 1 // for all their hair, see rivals.js
  function lend(colour) { const b = pool.pop() || build(); b.rest(); b.paint(colour); return b }
  function meet({id, name, state, supporter}, known) {
    names.set(id, name); part(id, true); rivals.set(id, {id, name, supporter, colour: 0, state: null, body: null, tag: null, here: false, fell: 0, grown: 0, lastSig: 0}); hear(id, state, known)
  }
  function showSupporter(r, supporter) {
    if (!r || r.recorded) return
    r.supporter = supporter
    if (!r.tag) return
    const shown = r.tag.querySelector('.supporter')
    if (!supporter) shown?.remove()
    else if (!shown) r.tag.append(document.querySelector('#support .supporter').cloneNode(true))
  }
  function label(name, colour, note = '') {
    const tag = document.createElement('div'); tag.className = 'tag'; tag.append(document.createElement('i'), name); if (note) { const small = document.createElement('small'); small.textContent = note; tag.append(small); tag.classList.add('recorded') }
    tag.style.setProperty('--c', css(colour)); tag.far = document.createElement('span'); tag.far.className = 'far'; tag.append(tag.far); document.querySelector('#shade').after(tag); return tag // behind the buttons and the menu
  }
  // Keep the socket and truce while a tab sleeps, but release its body and seat.
  // A returning spider starts with a fresh track instead of crossing the table.
  function withdraw(r) {
    r.here = false; r.grown = r.fell = r.lastSig = 0; r.mode = r.silk = r.street = null
    drop(r)
  }
  function hear(id, state, known) {
    const t = here(), r = rivals.get(id), p = unpack(state, t); if (!r || !p) return
    history.receive(p, run.life)
    const was = r.state
    if (was?.here && p.t < was.t && Math.abs(t - was.t) < PRESENT_MS) return
    const changed = p.colour !== r.colour || p.chosen !== r.state?.chosen; r.state = p
    if (!was || was.t !== p.t) r.earlier = was?.here && !r.street ? was : null
    if (p.colour !== r.colour) { r.colour = p.colour; r.body?.paint(p.colour); r.tag?.style.setProperty('--c', css(p.colour)) }
    if (changed && !known) dress() // on welcome, pick once after everybody is here
    if (!present(p, t)) {
      if (!p.here && r.here && run.entered) toast(`${r.name} left`, true)
      if (r.here) withdraw(r)
      return
    }
    if (!was?.here && run.entered && !known) toast(`${r.name} is here`)
    if (!r.here) silk.greet()
    const route = readStreet(p)
    if (route) {
      if (!r.street || p.run !== was?.run) {
        if (!r.street && was?.here && run.entered && !known) toast(`${r.name} climbed down the towel`)
        // The name stays over it all the way down.
        const {tag} = r; r.tag = null; drop(r); r.tag = tag
        r.grown = r.fell = 0
        r.street = createTrack(); r.place = null
        if (!tag) nametag(r)
      }
      r.street.push(route, t)
    } else if (r.street) {
      r.street = null
      if (r.here && run.entered && !known) toast(`${r.name} is back on the table`)
      // A visitor climbing back onto the towel is already in sight. Restore
      // the full-size table mesh this frame instead of playing a join fade.
      if (r.here && p.run === was?.run) { dressBody(r); r.grown = 1 }
    }
    if (route || p.beaten || p.flat || p.over || p.run !== was?.run) r.silk = null
    r.here = true; r.body?.track.push(p, t)
  }
  // Whoever goes shrinks out of sight, name first, unless the picture has no time for that.
  function part(id, instantly) { const r = rivals.get(id); if (!r) return; rivals.delete(id); fight.forget(id, r.recorded); if (r.body && !instantly) leaving.add(r); else drop(r) }
  function drop(r) { r.shell?.dispose(); r.legs?.dispose(); r.legs = r.shell = null; r.tag?.remove(); if (r.body) { r.body.rest(); pool.push(r.body) } r.tag = r.body = null; leaving.delete(r) }
  const live = () => [...rivals.values()].filter(r => !r.recorded), others = () => live().filter(r => r.here), clear = () => { for (const r of live()) part(r.id, true) }
  function nametag(r) {
    r.tag = label(r.name, r.colour)
    if (r.supporter) showSupporter(r, true)
  }
  function dressBody(r) {
    r.body = lend(r.colour)
    if (!r.tag) nametag(r)
  }
  // Whoever has just come in gets a body. One after the other, so the picture never waits for a whole crowd.
  function embody(real) {
    if ((due -= real) > 0) return; const r = others().find(r => !r.body && !r.street); if (!r) return
    due = BETWEEN; dressBody(r); r.body.track.push(r.state, here())
  }
  // main.js takes the first body out of the scene again and puts it back behind the menu, once its shaders are there. All bodies share
  // them, so nobody grows before that, and nobody is suddenly there.
  const more = (r, real) => !seed || seed.drawn.parent ? real / GROW : r.grown ? 0 : 1e-6
  // Flat ones lie there for a while. In the menu nobody stands where the player's own spider is.
  function grow(real, t) {
    for (const r of live()) if (r.body) {
      const p = r.state; if (p.flat || p.beaten) r.fell ||= t; else if (r.fell) r.fell = r.grown = 0
      const out = !p.here || r.fell && t - r.fell > LIE || !run.entered && v.fromArray(p.at).distanceTo(player.pos) < .05
      r.grown = Math.min(1, Math.max(0, r.grown + (out ? -real / SHRINK : more(r, real)))); r.body.size = smoothstep(r.grown, 0, 1)
    }
    for (const r of leaving) { r.grown -= real / SHRINK; if (r.grown <= 0) drop(r); else r.body.size = smoothstep(r.grown, 0, 1) }
  }
  function dress() {
    const choice = equipped(), next = roomColour(me, choice, chosen === choice ? colour : 0, [...rivals.values()])
    if (chosen !== choice || colour !== next) { chosen = choice; colour = next; sent = 0 }
  }
  // A page in the background takes no steps, so it is told right away that it cannot host.
  function arrive(ids, t) { table.arrive(me, ids, t); if (document.hidden) table.step(t, crowd()) }
  function message(m, at) {
    const t = clock.at(at)
    if (m.t === 'welcome' || m.jump) {
      silk.reset()
      if (m.t === 'welcome') crossing.reset()
      if (m.jump) {
        crossing.shift(m.jump)
        for (const r of rivals.values()) if (r.street) r.street.list.length = 0
      }
    }
    if (m.t === 'welcome') { clear(); me = m.id; for (const p of m.players) meet(p, true); arrive(others().map(r => r.id), t); colour = 0; dress(); if (!street && run.entered && player.pos.distanceTo(seat) < .002) sit(); share(t) } // it came in before it knew who is here
    else if (m.t === 'snap') { if (m.jump) { table.shift(m.jump); fight.shift(m.jump); for (const g of guests) { g.nerve.shift(m.jump); g.calm += m.jump; g.hurt += m.jump } sent = 0; for (const r of rivals.values()) { if (r.fell) r.fell += m.jump; if (!r.recorded && r.body) r.body.track.list.length = 0 } } for (const [id, s] of m.players) if (id !== me) hear(id, s) }
    else if (m.t === 'join') { meet(m.player); table.greet(); silk.greet() }
    else if (m.t === 'cosmetics') showSupporter(rivals.get(m.id), m.supporter)
    else if (m.t === 'leave') { const r = rivals.get(m.id); if (r?.here && run.entered) toast(`${r.name} left`, true); part(m.id) }
    else if (m.t === 'event') {
      if (m.e.k === 'silk') silk.hear(m.from, m.e, t)
      else if (m.e.k === 'raid') crossing.hear(m.from, m.e, t)
      else {
        if (!rivals.get(m.from)?.street || !['c', 'l'].includes(m.e.k)) table.hear(m.from, m.e, t)
        if (!street && !rivals.get(m.from)?.street) fight.hear(m.from, m.e, t)
      }
    }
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
    if (street || guests.length || others().length || !tapes.length) return null
    if (pool.length < most && made <= most && !waited) { waited = true; return null } // Play was pressed at once: a moment later they come together
    const cast = {catches: [], blows: []}, at = [[player.pos.x, player.pos.z]], taken = [], used = []
    while (guests.length < most && pool.length) {
      const round = tapes.filter(r => !used.includes(r) && !(r.swatted && cast.blows.some(b => Math.abs(b.t - r.steps.at(-1).t) < 6000))).sort((a, b) => taken.includes(a.name) - taken.includes(b.name) || a.used - b.used)[0]; if (!round) break
      const id = GUEST + guests.length, last = round.steps.at(-1); round.used = 1 + now; used.push(round); taken.push(round.name); names.set(id, round.name)
      // Everyone starts at the same place, so this one may have to begin next to it.
      const [x, , z] = round.steps[0].at, clash = (x, z) => at.some(p => Math.hypot(p[0] - x, p[1] - z) < APART), place = clash(x, z) && (coarse ? [AHEAD, ...PLACES] : PLACES).map(p => [START.at.x + p[0], START.at.z + p[1]]).find(p => !clash(...p)), steps = place ? aside(round.steps, [place[0] - x, place[1] - z], round.catches[0].t) : round.steps
      at.push([steps[0].at[0], steps[0].at[2]]); const hue = guestColour(colour, [...rivals.values()], found())
      const g = {id, recorded: true, bot: !!round.bot, name: round.name, colour: hue, body: lend(hue), tag: label(round.name, hue, note(round)), grown: 0, flat: null, fell: 0, out: false, nerve: createNerve(), brawl: null, calm: 0, hurt: 0, end: from + last.t, state: {here: true, away: false, over: false, flat: false, at: steps[0].at, q: steps[0].q, score: 0, caught: 0}}
      g.body.track = createReel(steps, () => table.round.start + from, open); guests.push(g); rivals.set(id, g)
      cast.catches.push(...round.catches.map(c => ({...c, by: id}))); if (round.swatted) cast.blows.push({by: id, t: last.t, at: last.at})
    }
    return cast
  }
  function act(real, t) {
    prepare(real); const company = others().length > 0
    for (const g of [...guests]) {
      if (!g.out && (company || (g.fell ? t - g.fell > LIE : g.brawl ? t - g.calm > CALM : t - table.round.start > g.end + 500))) { g.out = true; table.dismiss(g.id) }
      if (g.brawl) scrap(g, real, t)
      g.grown = Math.min(1, g.grown + (g.out ? -real / SHRINK : more(g, real))); if (g.grown <= 0) { guests.splice(guests.indexOf(g), 1); part(g.id, true); continue }
      g.nerve.heal(t)
      g.body.size = smoothstep(g.grown, 0, 1); const p = g.flat || g.body.track.at(t); Object.assign(g.state, table.earned(g.id), {at: p.at, q: p.q, mode: p.mode, speed: p.speed, flat: !!g.flat, beaten: !!p.beaten, over: !!g.fell || g.out, nerve: g.nerve.left, safe: g.nerve.safe(t)})
    }
  }
  // The swatter came down: whoever is under it lies there, flat.
  function flatten(tool) {
    for (const g of guests) if (!g.fell && !g.out && blow(v.fromArray(g.state.at), tool.at, tool.yaw, tool.top).hit) { const p = g.flat = {...g.body.track.at(now), flat: true, vel: [0, 0, 0], speed: 0, mode: 'ground', flight: 0, crouch: 0, ready: 0}; g.fell = now; g.body.track = {list: [], at: () => p}; g.state.flat = g.state.over = true; g.brawl = null; table.dismiss(g.id) }
  }

  const SAY = {none: ['The shared kitchen is only on Open Web Arcade', true], full: ['The kitchen is full', true], elsewhere: ['You are in the kitchen in another tab', true], refused: ['The kitchen could not be reached', true], offline: ['Connection lost. Reconnecting…', true]}, ALONE = ['No connection · You hunt alone for now', true]
  const menu = document.querySelector('#menu')
  function identity(text) { document.querySelector('#journalAccount').textContent = text }
  // Hunting alone until the others can be reached, see wire.js. A line that is back a moment later is not worth a word.
  let solo = false, news = 0, spoken = false
  const lonely = () => { if (solo && run.entered && !spoken) { spoken = true; toast(...ALONE, 2600) } }
  const wire = createWire({world: worldOf(), hosted: !!window.OWA?.realtime?.session, session: () => ticket(window, {dev}), clock, on: {message, identity, status(name, detail, alone = false) {
    if (name === 'connecting' || name === status && alone === solo) return
    const back = wire.hosted ? spoken : status === 'offline'; status = name; solo = alone; clearTimeout(news)
    if (name !== 'online') { identity(''); for (const r of live()) part(r.id); crossing.reset(); if (run.entered && !(wire.hosted && name === 'offline')) toast(...SAY[name], 2600); return }
    crossing.reset(); spoken = false
    if (alone) news = setTimeout(lonely, 2500)
    else if (run.entered && back) toast('Back with the others'); else if (/~\d+$/.test(detail)) toast('That kitchen was full. This is the next one', false, 2600)
  }}})

  // ---------- this player ----------
  const playing = () => game.screen === 'play' && !game.over, learning = () => playing() && game.lesson > 0 && game.lesson < LESSON
  // The camera, spider and tabletop now stay in kitchen coordinates. Only
  // the crossing simulation and the existing wire format use route metres.
  const routeAt = () => [player.pos.x - ORIGIN.x, player.pos.y - ORIGIN.y, player.pos.z - ORIGIN.z]
  // Keep the first lesson intact, then let even a player who missed the fly join in.
  const beginner = () => learning() && game.lesson < 10
  // Fights are for later: until level 3 the others leave a spider alone, unless it goes for one of them itself.
  let bold = false
  const sheltered = () => beginner() || skills.novice && !bold
  const ready = () => !street && playing() && run.entered && !document.hidden && !skills.peace && !beginner()
  // Returning to a paused tab is still away until the player resumes.
  function share(t) {
    const p = player
    if (clock.set && playing() && run.entered && p.mode === 'ground' && !p.backStep) history.save(t, p.pos.toArray(), run.life)
    wire.state(pack({t: clock.set ? t : 0, at: p.pos.toArray(), q: p.orientation.toArray(), look: playing() && !street && !learning() && skills.novice ? gaze() : null, ...posture(p, t),
      ...street && p.streamRide && {mode: 'silk', riding: p.streamRide},
      here: clock.set && run.entered, chosen, flat: !!p.squash && !!game.over, away: run.away, over: !playing(), learning: learning(), nerve: run.entered && !skills.peace ? fight.nerve.left : 0, safe: fight.nerve.safe(t) || sheltered() || skills.peace,
      title: game.title, shield: session.shield, bionic: player.bionic, stars: skills.stars, level: skills.level, spring: skills.ranks.spring, signal: playing() ? game.signal : 0, hurt: game.hurt > 0, beaten: !!game.over && game.reason === 'fight', wave: !!game.waves, threat: game.threat > 0, score: game.score, run: run.life, caught: game.caught, colour,
      ...street && streetPose(routeAt(), leap, !!p.leaping)}))
    sent = t
  }
  const gaze = () => { camera.getWorldDirection(v); return Math.atan2(v.x, v.z) }
  const front = ([x, y, z, w]) => [2 * (x * z + w * y), 0, 1 - 2 * (x * x + y * y)] // the way it faces. Left alone it turns to the camera, so this is only for older versions
  // Whoever is only in the menu is not here, and whoever has not been heard from yet is not either.
  function crowd() {
    const at = street ? routeAt() : player.pos.toArray()
    people.length = 0; if (run.entered) people.push({id: me, life: run.life, away: run.away, hunting: !street && playing(), learning: !street && learning(), novice: !street && playing() && skills.novice, caught: game.caught, at: street ? streetPose(at, leap, false).at : at, way: !learning() ? camera.getWorldDirection(v).toArray() : player.vel.length() > .06 ? player.vel.toArray() : null, speed: player.vel.length(), air: player.mode !== 'ground', level: player.up.y,
      mode: player.mode, down: player.down, shield: session.shield, bionic: player.bionic, web: myWeb()})
    for (const g of guests) people.push({id: g.id, recorded: true, hunting: !g.state.over, at: g.state.at, speed: g.state.speed || 0, air: g.state.mode !== 'ground', level: 1})
    for (const r of others()) {
      const p = r.state, a = r.earlier, speed = a ? Math.hypot(p.at[0] - a.at[0], p.at[1] - a.at[1], p.at[2] - a.at[2]) / Math.max(.02, (p.t - a.t) / 1000) : 0
      people.push({id: r.id, life: p.run, away: p.away, hunting: !r.street && !p.over, learning: p.learning, novice: p.level > 0 && p.level < 3, caught: p.caught, at: p.at, way: p.look !== null ? [Math.sin(p.look), 0, Math.cos(p.look)] : a && speed > .06 ? p.at.map((v, n) => v - a.at[n]) : p.learning ? null : front(p.q), speed, air: p.mode !== 'ground', level: 1 - 2 * (p.q[0] ** 2 + p.q[2] ** 2),
        t: p.t, earlier: a, mode: p.mode, down: p.flat || p.beaten, shield: p.shield, bionic: p.bionic, web: theirWeb(r)})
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
  function enter() { bold = false; session.start(); run.entered = true; run.life++; fight.reset(); sit(); sent = 0; fight.nerve.come(here(), lost ? AFTER : SAFE); lost = false; if (SAY[status]) toast(...SAY[status], 2600); else lonely() } // the menu has no room for it
  // The kitchen goes on for everybody, so nothing slows it down, the clock of the timed hunt stands still, and the swatter is called by the host.
  function follow() { if (run.entered) { game.time = ROUND; game.slow = 1; game.onTable = 0 } }
  // While hunting the list has another place on a phone, so it fades out, moves and comes back.
  function settle() {
    const playing = game.screen === 'play'; if (playing === seated) return; seated = playing
    list.classList.add('off'); clearTimeout(moving); moving = setTimeout(() => { list.classList.toggle('playing', seated); list.classList.remove('off') }, 300)
  }
  // Rows are kept, so whoever overtakes glides up, and whoever is new fades in.
  const rows = new Map()
  const listed = r => r.recorded ? !r.out : r.here
  const paused = r => !r.recorded && r.state.over && !r.state.flat && !r.state.beaten
  const peaceful = r => r.state.level && !r.state.nerve && !r.state.beaten && !r.state.over
  const eye = new V()
  function afterFrame(real) {
    if (!street) {
      // They fold away when the round is over. Only under the swatter there is no time for that.
      const wears = run.entered && !game.over
      shell.update(real, spider.tail, wears && session.shield, !player.squash)
      legs.update(real, spider, wears && player.bionic, !player.squash)
    }
    camera.getWorldDirection(eye)
    const show = playing() && run.entered && !run.away
    for (const [id, row] of rows) {
      const r = rivals.get(id)
      if (!id || r?.recorded) continue
      const p = r?.state
      const track = show && r?.here && !p.over && !p.flat && !p.beaten && (r.street ? r.place : r.body?.shown && r.body.pos)
      point(row, track ? bearing(eye, player.pos, track) : null)
    }
  }
  // What part of the way down somebody is on.
  function below(r) {
    if (r.recorded) return ''
    if (!r.street) return r.state.at[1] < -.03 && r.state.at[2] < -.48 && Math.abs(r.state.at[0] - ORIGIN.x) < .12 ? 'on the towel' : ''
    const z = r.place ? r.place.z - ORIGIN.z : 3
    return z > 1.66 ? 'on the floor' : z > .46 ? 'in the pipes' : z > -1.72 ? 'on the street' : 'at Pip’s nest'
  }
  // From another level, or from far off, a name also says how far and whether up or down.
  function apart(r, at) {
    const up = at.y - player.pos.y, far = at.distanceTo(player.pos), away = Math.abs(up) > LEVEL || far > FAR
    r.tag.classList.toggle('apart', away)
    if (!away) return
    const text = (up > LEVEL ? '↑ ' : up < -LEVEL ? '↓ ' : '') + distance(Math.round(far * 100))
    if (r.tag.far.textContent !== text) r.tag.far.textContent = text
  }
  function hold(tag, x, y, shown) {
    tag.style.opacity = shown ? 1 : 0
    if (shown) tag.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`
  }
  // `v` is the point over its head in the picture. On another level the name stays in sight when that point does not.
  const held = [], over = new V()
  function hang(r, at, here, shown) {
    apart(r, at)
    const far = at.distanceTo(player.pos), other = here && !r.recorded && beyond(player.pos.y, at.y, far), x = (v.x * .5 + .5) * pane.w, y = (.5 - v.y * .5) * pane.h
    r.tag.classList.toggle('level', other)
    if (!other && !(r.pin && shown)) { r.pin = null; hold(r.tag, x, y, shown); return }
    // A name that is already up slides over to its new place, one that was not appears there.
    r.pin ||= {up: 0, to: 0, fresh: true, k: shown && r.tag.style.opacity === '1' ? 0 : 1}
    edge(camera, over.copy(at).addScaledVector(UP, .013), pane.w, pane.h, coarse, r.pin).far = far
    Object.assign(r.pin, {other, plain: shown, px: x, py: y}); if (!other) r.pin.held = false
    held.push(r)
  }
  function pinned(real) {
    stack(held, real)
    for (const r of held) {
      const {pin} = r; pin.k = pin.plain ? pin.k + ((pin.other ? 1 : 0) - pin.k) * (1 - Math.exp(-real * 10)) : 1
      hold(r.tag, pin.px + (pin.x - pin.px) * pin.k, pin.py + (pin.y - pin.up - pin.py) * pin.k, pin.shown)
      if (!pin.other && pin.k < .01) r.pin = null
    }
    held.length = 0
  }
  // Those who are down there have their bodies from the way itself, see outside.js. Their names are here, for everybody on every level.
  function poseVisitors(real, t) {
    const watched = ['play', 'pause', 'over'].includes(game.screen)
    for (const r of rivals.values()) {
      if (!r.street || !r.tag) continue
      const p = r.here && !r.state.flat && !r.state.beaten && r.street.at(t)
      if (p) (r.place ||= new V()).fromArray(p.at).add(ORIGIN)
      if (!p || !watched) { r.pin = null; r.tag.style.opacity = 0; continue }
      v.copy(r.place).addScaledVector(UP, .013).project(camera)
      const badge = paused(r) ? 'Paused' : r.state.level ? 'Lv ' + r.state.level : ''
      if (r.tag.dataset.badge !== badge) r.tag.dataset.badge = badge
      if (r.tag.dataset.title) r.tag.dataset.title = ''
      r.tag.classList.remove('target')
      const sig = !r.state.over && t - r.state.t < 750 ? (r.state.signal || 0) : 0
      if (sig && sig !== r.lastSig && playing()) audio.at('emote', r.place, sig)
      r.lastSig = sig
      showSignal(r.tag, sig)
      dressTag(r.tag, {left: 0, most: 0, safe: false, leader: r === first})
      hang(r, r.place, true, v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05)
    }
    pinned(real)
  }
  function standings() {
    settle()
    const all = run.entered ? [{id: 0, me: true, name: 'You', level: skills.level, colour, score: game.score}] : []
    for (const r of rivals.values()) if (listed(r)) all.push({
      id: r.id, name: r.name, recorded: !!r.recorded, level: r.recorded ? 0 : r.state.level,
      note: r.recorded ? note(r) : paused(r) ? 'paused' : below(r) || (peaceful(r) ? 'peaceful' : ''),
      colour: r.colour, score: r.state.score
    })
    all.sort((a, b) => b.score - a.score)
    const top = all.length < (run.entered ? 2 : 1) ? [] : all.slice(0, ROWS); if (top.length && run.entered && !top.some(r => r.me)) top[ROWS - 1] = all.find(r => r.me)
    const text = JSON.stringify(top); if (text === board) return; board = text
    list.classList.toggle('bare', !top.length); clearTimeout(clearing); if (!top.length) { clearing = setTimeout(() => { list.replaceChildren(); rows.clear() }, 320); return }
    const was = new Map([...rows].map(([id, li]) => [id, li.offsetTop]))
    for (const [id, li] of rows) if (!top.some(r => r.id === id)) { li.remove(); rows.delete(id) }
    for (const r of top) {
      let li = rows.get(r.id); const fresh = !li
      if (fresh) {
        li = document.createElement('li')
        const range = document.createElement('span'); range.className = 'range'; range.hidden = true
        const badge = document.createElement('em'); badge.className = 'level'
        li.append(document.createElement('i'), document.createElement('span'), badge, document.createElement('small'), range, document.createElement('b'))
        rows.set(r.id, li)
      }
      const [dot, name, level, status] = li.children
      dot.style.setProperty('--c', css(r.colour)); name.textContent = r.name
      level.hidden = !r.level; level.textContent = r.level ? 'Lv ' + r.level : ''
      status.textContent = r.note || ''; status.hidden = !r.note
      li.lastChild.textContent = r.score.toLocaleString('en'); li.className = (r.me ? 'me' : '') + (r.recorded ? ' recorded' : '')
      list.append(li); if (fresh && was.size) li.animate([{opacity: 0}, {}], {duration: 300, easing: 'ease-out'})
    }
    for (const [id, y] of was) { const li = rows.get(id), d = li ? y - li.offsetTop : 0; if (d) li.animate([{transform: `translateY(${d}px)`}, {transform: 'none'}], {duration: 420, easing: 'cubic-bezier(.2,.9,.25,1)'}) }
  }

  // ---------- fights ----------
  // The rules are in fight.js. Here is what they look like: who is near enough, what flies where, and what everybody hears.
  const side = new V(), dir = new V(); let foes = [], first = null, taught = false, lost = false
  const called = id => { const n = names.get(id) || 'Somebody'; return n.length > 10 ? n.slice(0, 9).trimEnd() + '…' : n } // a long name would push the message out of a phone
  const under = (at = player.pos) => ['hover', 'lock', 'slam'].includes(tool.phase) && blow(at, tool.at, tool.yaw, tool.top).hit
  function fights(r) {
    if (!r.body || r.grown <= .9 || r.state?.mode === 'reel') return false
    if (r.recorded) return !r.fell && !r.out && r.nerve.left > 0 && !r.nerve.safe(now)
    const p = r.state
    return r.here && p.nerve > 0 && !p.over && !p.away && (p.level || !p.learning) && !p.safe && !fight.spared(r.id, now)
  }
  const fight = createFight({
    open,
    mine: () => { const saved = under(); return {id: me, at: player.pos.toArray(), up: ready() && player.mode !== 'reel' && (saved || !sheltered()), leaping: player.leaping && player.mode === 'air', saved} }, // a push out from under the swatter helps anybody
    rival: id => { const r = rivals.get(id); return r?.here && r.state && !r.state.away ? {at: r.state.at, t: r.state.t, fights: r.state.mode !== 'reel' && r.state.nerve > 0 && !r.state.over && (r.state.level || !r.state.learning)} : null },
    send: e => wire.event(e),
    // This player was hit, from this direction.
    thrown(from, way, what) {
      const name = called(from), out = what === BEATEN; dir.fromArray(way).setY(0).normalize(); side.copy(dir).multiplyScalar(out ? .34 : what === CLASH ? .32 : .55).setY(out ? .62 : .42)
      if (what === STRUCK) {
        const force = impact(rivals.get(from)?.state?.spring || 0, skills.ranks.grip)
        side.x *= force; side.z *= force
      }
      player.knock(side, out); game.film = Math.min(game.film, .35); game.shake = Math.max(game.shake, out ? .9 : .5); if (what !== SAVED) game.hurt = .5
      tufts.burst(player.pos, dir, shade(colour), out ? 46 : 28); audio.play(what === SAVED ? 'rescue' : what === CLASH ? 'clash' : out ? 'beaten' : 'struck')
      if (what === SAVED) { toast(`${name} saved you`); return }
      camera.getWorldDirection(side); struckFrom(Math.atan2(dir.x * side.z - dir.z * side.x, -(side.x * dir.x + side.z * dir.z)))
      game.comboTime = 0; lost = out; if (out) beaten(name); else if (what === STRUCK) toast(`${name} hit you`, true, 900)
    },
    // What came of this player's own pounce.
    answered(id, what, left) {
      if (what === BEATEN && run.entered) session.win()
      if (game.over || !run.entered || skills.peace) return
      const r = rivals.get(id), name = called(id), at = r?.body?.pos || player.pos
      if (what === STRUCK) {
        earn(HIT, at); record('hit', !!r && !r.recorded); toast(`${name} · ${left} left  +${HIT}`)
      } else if (what === BEATEN) {
        sent = 0
        earn(BEAT, at); record('win', !!r && !r.recorded); audio.at('beaten', at); toast(`Beat ${name} +${BEAT} · Full HP`); onBeat?.()
      } else if (what === SAVED) {
        earn(RESCUE, at); record('rescue', !!r && !r.recorded); audio.play('rescue'); toast(`Saved ${name} +${RESCUE}`)
      } else if (what === CLASH) { audio.play('clash'); toast('Clash!') }
    },
    // Two others.
    seen(from, to, what) {
      const r = rivals.get(to), by = rivals.get(from), at = r?.body?.pos; if (!r?.body?.shown) return
      side.copy(at); if (by?.body) side.sub(by.body.pos); side.setY(0).normalize(); tufts.burst(at, side, shade(r.colour), 24); audio.at(what === SAVED ? 'rescue' : what === CLASH ? 'clash' : what === BEATEN ? 'beaten' : 'struck', at)
      if (what === BEATEN && run.entered) toast(`${called(from)} beat ${called(to)}`, true)
    }
  })
  const session = createSession(fight.nerve), supply = createSupply({scene, bvh}), shell = createShell(scene, LAYER)
  const legSupply = createSupply({scene, bvh, kind: 'legs'}), legs = createLegs(scene, LAYER)
  function died() {
    session.died()
    silk.show(null)
    player.bionic = false
    sent = 0
  }

  // Aim a little ahead of rivals that are already on their way.
  function meetings(real, t) {
    const hunting = !street && playing() && run.entered; foes = []; let close = THREAT
    // Compute both kinds of display before sharing the pose with other players.
    game.threat = hunting && game.signal === 3 ? 1 : 0
    game.hurt = Math.max(0, (game.hurt || 0) - real)
    if (hunting && sheltered()) taught = true; else if (hunting && taught) { taught = false; if (!bold) fight.nerve.come(t) } // level 3 is reached: from now on it is one of them, after a moment
    if (hunting) for (const r of rivals.values()) {
      const b = r.body; if (!b?.shown || r.grown < .9 || r.state.flat || r.state.beaten || r.fell) continue
      const d = b.pos.distanceTo(player.pos); if (d > REACH) continue
      const aim = r.aim ||= {alive: true, trip: 1, extra: .12, foe: r.id, pos: new V()}
      if (!ready() || !fights(r) || player.tower?.includes(r.solid)) continue
      aim.pos.copy(b.pos); if (b.pose?.vel) aim.pos.addScaledVector(v.fromArray(b.pose.vel).clampLength(0, .22), .04 + d / .45); foes.push(aim)
      if (d < .11 && !game.over) nearby()
      if (d < close && side.subVectors(b.pos, player.pos).normalize().dot(player.forward) > .4) { close = d; game.threat = 1 }
    }
    first = null; let top = run.entered ? game.score : 0; for (const r of rivals.values()) if (listed(r) && r.state.score > top) { top = r.state.score; first = r }
    if (hunting && player.touch > .45 && (bumped -= real) < 0) { bumped = .3; audio.play('bump', Math.min(1, player.touch)) }
    fight.step(t, skills.ranks.mend)
  }
  // Test the actual leap segment before ground contact clears leaping. A bounce
  // ends the leap immediately so even a crowded landing awards at most one hit.
  function flight(before, pos) {
    if (!ready()) return
    for (const r of rivals.values()) {
      const body = r.body
      if (!body?.shown || body.pos.distanceToSquared(pos) > (NEAR + .004) ** 2 || !fights(r)) continue
      if (player.departed?.includes(r.id)) continue
      // A leap away from touching bodies is an escape, not a strike.
      if (body.pos.distanceToSquared(pos) >= body.pos.distanceToSquared(before)) continue
      if (passed(before.toArray(), pos.toArray(), body.pos.toArray()) < NEAR && player.open(before, body.pos)) {
        land(r, now)
        return
      }
    }
  }
  let bumped = 0, told = false; try { told = localStorage.getItem('spider-fought') === '1' } catch {}
  // Said once: the others are not only there to look at.
  function nearby() { if (told || sheltered() || game.tips === false || player.mode !== 'ground') return; told = true; try { localStorage.setItem('spider-fought', '1') } catch {} hint(coarse ? 'Aim at a spider. Hold Pounce, then release.' : 'Aim at a spider. Hold Space, then release.', 6000) }
  // The pounce found somebody.
  function land(r, t) {
    bold = true
    dir.copy(player.vel).setY(0); if (dir.lengthSq() < 1e-4) dir.subVectors(r.body.pos, player.pos).setY(0); dir.normalize(); const way = dir.toArray()
    tufts.burst(r.body.pos, dir, shade(r.colour), 28); audio.play('strike'); game.film = Math.min(game.film, .3); game.shake = Math.max(game.shake, .22)
    player.bounce(side.copy(dir).negate())
    if (r.recorded) { fight.challenge(r.id, t); provoke(r, way, t) } else fight.strike(r.id, r.body.pos.toArray(), way, t)
  }
  // A recorded rival only follows its recording, until somebody hits it. Then it is on its own, and it fights back.
  function provoke(g, way, t) {
    if (g.brawl?.player.mode === 'reel' || t - g.nerve.last < MERCY) return
    const leaping = g.brawl?.player.leaping && g.brawl.player.mode === 'air'
    const what = under(g.body.pos) ? SAVED : g.nerve.take(t, leaping); if (!what) return; const out = what === BEATEN // nobody is hit while hanging on their thread
    if (!g.brawl) { g.brawl = createBrawler({bvh, pose: g.body.track.at(t), skill: .1 + Math.random() * .4}); table.dismiss(g.id); g.body.track = {list: [], at: () => ({...g.brawl.at(), hurt: now < g.hurt, beaten: g.nerve.left === 0, threat: g.near})} }
    if (what === SAVED) g.nerve.last = t
    g.won = what === SAVED // it does not fight whoever saved it
    const force = what === STRUCK ? impact(skills.ranks.spring, 0) : 1
    g.calm = t; g.hurt = t + 450; side.fromArray(way).multiplyScalar(out ? .34 : what === CLASH ? .32 : .55 * force).setY(out ? .62 : .42); g.brawl.knock(side)
    if (out) { const p = g.brawl.player; p.knock(side, true); g.fell = t; g.body.track = {list: [], at: () => ({here: true, at: p.pos.toArray(), q: p.orientation.toArray(), ...posture(p), vel: p.vel.toArray(), speed: 0, cut: false, flat: false, hurt: now < g.hurt, beaten: true})} }
    fight.answer(g.id, what, g.nerve.left)
  }
  const REST = new T.Vector2()
  function scrap(g, real, t) {
    const slow = Math.min(.05, real) * (g.brawl.player.thrown ? .45 : 1); if (g.fell) { g.brawl.player.update(slow, REST, 0); return } if (g.out) return // whoever flies off does it slowly enough to be seen
    const mine = {id: me, pos: player.pos, vel: player.vel, safe: g.won || !ready() || sheltered() || fight.nerve.safe(t) || player.mode === 'reel', leaping: player.leaping}
    g.near = g.brawl.pos.distanceTo(player.pos) < THREAT * 1.2 && !mine.safe
    g.brawl.player.crowd = playing() && !player.down ? [player] : []; if (!g.brawl.step(slow, [mine])) return
    dir.subVectors(player.pos, g.brawl.pos).setY(0).normalize(); const what = fight.suffer(g.id, player.pos.toArray(), dir.toArray(), t); if (what) g.calm = t; if (what === BEATEN) g.won = true // that settles it, unless the player starts again
  }
  // The others can be heard: their steps when they are close, their leaps and landings.
  function listen(r, real) {
    const {pose, pos} = r.body; if (!pose || !playing()) return; const {mode, speed} = pose, was = r.mode; r.mode = mode
    if (was && was !== mode) {
      if (mode === 'push' || mode === 'air' && was === 'ground') audio.at('jump', pos); else if (mode === 'ground' && was === 'air') audio.at('land', pos, .5)
      else if (mode === 'silk') audio.at(was === 'air' ? 'caught' : 'grip', pos, .5); else if (was === 'silk' && mode === 'air') { audio.at('twang', pos, .5); audio.at('jump', pos) }
    }
    const claws = r.body.spider.gait.taken(); r.tick = (r.tick || 0) + real; if (mode === 'silk' && claws && r.tick > .06) { r.tick = 0; audio.at('claw', pos, .7) }
    if (mode === 'ground' && speed > .03 && (r.pace = (r.pace || 0) - real) < 0) { r.pace = .075; audio.at('step', pos, Math.min(1, speed / .19)) }
  }

  // Reaching the hem changes contact rules only. The table and its spiders
  // stay visible, on their original tracks, as we move onto the floor.
  function setStreet(on) {
    if (street === on) return
    street = on
    crossing.visit(on, here(), ++leap)
    fight.reset()
    player.companion = null
    player.crowd = foes = []
    game.threat = game.hurt = 0
    sent = 0
    tool.reset()
    shown = table.strike?.n || 0
    if (!on) return
    visibleLines = []
    silk.show(null)
    shell.update(0, spider.tail, false, false)
    legs.update(0, spider, false, false)
    supply.step(0, false, player, false)
    legSupply.step(0, false, player, false)
    for (const g of guests) if (g.brawl) g.out = true
  }
  function streetJump() {
    if (street && playing()) { leap++; sent = 0 }
  }
  function road(t) {
    const poses = []
    if (street && run.entered && playing() && !run.away)
      poses.push({id: me, t, at: routeAt(), seq: leap, leaping: !!player.leaping})
    for (const r of rivals.values()) {
      const p = r.street?.newest
      if (p && r.here && !p.flat && !p.beaten) poses.push({...p, id: r.id})
    }
    crossing.step(t, poses)
  }
  function streetView() {
    const players = new Map(), view = crossing.view()
    for (const r of rivals.values()) {
      if (!r.here || !r.street || r.state.flat || r.state.beaten) continue
      const p = r.street.at(now)
      if (!p) continue
      players.set(r.id, {name: r.name, colour: r.colour, pos: new V().fromArray(p.at),
        q: new T.Quaternion().fromArray(p.q), vel: new V().fromArray(p.vel).clampLength(0, 1.5),
        flight: p.mode === 'air' ? p.flight : 0, charge: p.ready, riding: p.riding})
    }
    return {...view, players}
  }

  // Once a frame, before the game does anything.
  function step(real) {
    if (chosen !== equipped()) dress()
    const t = now = here()
    if (run.away && !document.hidden && playing()) { run.away = false; sent = 0 }
    for (const r of rivals.values()) if (!r.recorded && r.here && !present(r.state, t)) withdraw(r)
    act(real, t); embody(real); grow(real, t)
    if (suppliesReady()) table.step(t, crowd())
    follow()
    if (street) {
      crossing.visit(playing() && !run.away, t)
      if (suppliesReady()) {
        if (t - sent >= (playing() ? SEND : IDLE)) share(t)
        silk.step(t, run.life)
        road(t)
      }
      poseRivals(real, t); poseVisitors(real, t)
      return standings()
    }
    meetings(real, t)
    const active = table.running(t) && playing() && run.entered && !run.away
    const looking = active && suppliesReady(), touching = supply.contact || legSupply.contact
    if (supply.step(t - table.round.start, looking, player, session.shield, table.drop(0, t, run.life), table.drop(0, t, run.life, true) === 'won')) {
      session.equip(); sent = 0; audio.play('shell')
      toast('Bionic shell · Blocks one swat', false, 2300)
    }
    if (legSupply.step(t - table.round.start, looking, player, player.bionic, table.drop(1, t, run.life), table.drop(1, t, run.life, true) === 'won')) {
      player.bionic = true; sent = 0; audio.play('legs')
      toast('Bionic legs · Run 25% faster and jump farther', false, 2800)
    }
    // A quick leap can go all the way through a pickup between two poses.
    if (!table.hosting() && !touching && (supply.contact || legSupply.contact)) sent = 0
    if (t - sent >= (run.entered && game.screen === 'play' ? SEND : IDLE)) share(t)
    if (active && clock.set && status === 'online') silk.step(t, run.life)
    if (suppliesReady()) road(t)
    poseRivals(real, t); poseVisitors(real, t)
    standings()
  }
  function poseRivals(real, t) {
    player.companion = null
    player.crowd.length = 0
    roomLines.length = 0
    if (!street && player.line) roomLines.push(player.line)
    const lines = silk.read(t)
    if (!street) visibleLines = lines
    for (const line of lines) { line.sway.step(real); roomLines.push(line) }
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const dots = camera.projectionMatrix.elements[5] * hairScreen.value.y / 2; let hairs = 0
    // Sample everyone at the same instant before rendering. A rider may have
    // joined the room before its base, and even the top needs the base pose.
    const bodies = [...rivals.values(), ...leaving].filter(r => r.body)
    const hunting = playing() && run.entered
    Object.assign(self, {id: me, walkable: hunting && player.mode === 'ground' && !player.down && !player.climb,
      stackKey: keyOf(player.stackBase), stackLevel: player.stackClaim, backStep: player.backStep})
    const members = [self]
    for (const r of bodies) {
      const p = r.sample = r.body.track.at(t)
      const s = r.solid ||= {id: r.id, pos: new V(), forward: new V(), up: new V(), vel: new V(), turn: new T.Quaternion()}
      s.walkable = s.present = false; s.tower = null; s.slot = 0
      if (r.street || !p?.here || rivals.get(r.id) !== r || !listed(r) || r.grown < .9 || r.fell ||
          r.state.away || r.state.over || r.state.flat || r.state.beaten) continue
      s.present = true; s.pos.fromArray(p.at); s.turn.fromArray(p.q)
      s.forward.copy(FORWARD).applyQuaternion(s.turn); s.up.copy(UP).applyQuaternion(s.turn)
      s.recorded = !!r.recorded; s.live = !r.recorded
      s.side = r.recorded || me < r.id ? -1 : 1; s.life = r.state.run
      s.latest = r.recorded ? null : r.state.at
      s.fresh = r.recorded || Math.abs(t - r.state.t) < 350
      s.sampled = r.recorded ? null : p.sampled ?? p.t
      s.walkable = s.fresh && !p.cut && !p.flat && !p.beaten && !p.over && p.mode === 'ground' &&
        r.state.mode === 'ground' && (r.recorded || p.run === r.state.run)
      s.backStep = p.mode === 'ground' && !r.recorded ? p.flight : 0
      s.stackKey = p.stackKey; s.stackLevel = p.stackLevel
      if (p.vel) s.vel.fromArray(p.vel); else s.vel.set(0, 0, 0)
      members.push(s)
    }
    towers(members)
    player.tower = self.tower; player.slot = self.slot
    const base = self.tower?.[0]
    player.towerBase = player.towerTop = null
    if (self.tower?.length >= 3) {
      player.towerBase = base.pos
      player.towerTop = summit.copy(base.pos).addScaledVector(base.up, RISE * (self.tower.length - 1))
    }
    // No name is written across the menu, which is on the left of a wide window.
    const margin = playing() || innerWidth < innerHeight ? -1.05 : 2 * (menu.offsetLeft + menu.offsetWidth) / innerWidth - 1
    for (const r of bodies) {
      const s = r.solid
      r.body.eating = table.flies.some(f => f?.kind === CAUGHT && f.by === r.id && t - table.round.start - f.t < 1500)
      r.body.update(real, t, frustum, camera.position, dots, space, r.here && !r.recorded ? roomLines : [], !!s.tower, player, r.sample, s)
      if (r.body.drawn.visible) hairs += r.body.worn
      if (!street && r.here && !r.state.over && player.riding && r.body.riding?.line === player.riding.line) {
        const gap = player.pos.distanceTo(r.body.pos)
        if (gap < .18 && (!player.companion || gap < player.pos.distanceTo(player.companion))) player.companion = r.body.pos
      }
      if (r.state.shield && !r.shell) r.shell = createShell(scene, LAYER)
      if (r.state.bionic && !r.legs) r.legs = createLegs(scene, LAYER)
      // Whoever pauses keeps them on, and whoever is out of the picture comes back into it with the coat already parted.
      const seen = r.body.drawn.visible, up = !r.state.beaten, whole = !r.state.flat
      r.shell?.update(real, r.body.spider.tail, up && r.state.shield, whole, seen)
      r.legs?.update(real, r.body.spider, up && r.state.bionic, whole, seen)
      v.copy(r.body.display).addScaledVector(UP, .013 + (player.onBack === r.solid ? .012 * player.backStep : 0)).project(camera); const near = r.body.shown && v.z < 1 && v.x > margin && v.x < 1.05 && Math.abs(v.y) < 1.05 && ['play', 'pause', 'over'].includes(game.screen) && r.grown > .9
      if (street) r.mode = r.body.pose?.mode; else if (r.grown > .9 && r.body.shown) listen(r, real)
      if (!r.tag) continue
      const target = near && playing() && game.prey?.foe === r.id && fights(r) && ready()
      r.tag.classList.toggle('target', !!target)
      const title = titles[r.state.title - 1]
      const stars = r.state.level === 10 ? '★'.repeat(r.state.stars || 0) : ''
      const badge = paused(r) ? 'Paused' : peaceful(r) ? 'Peaceful' : r.state.level ? 'Lv ' + r.state.level + (stars ? ' ' + stars : '') : ''
      const honor = title && !target && !r.state.over ? title.name : ''
      if (r.tag.dataset.title !== honor) r.tag.dataset.title = honor
      if (r.tag.dataset.badge !== badge) r.tag.dataset.badge = badge
      const sig = !r.state.over && t - r.state.t < 750 ? (r.state.signal || 0) : 0
      if (sig && sig !== r.lastSig && r.grown > .9 && r.body.shown && playing()) audio.at('emote', r.body.pos, sig)
      r.lastSig = sig
      showSignal(r.tag, sig)
      dressTag(r.tag, {left: r.fell || r.state.beaten ? 0 : r.state.nerve, most: !r.state.nerve && !r.state.beaten && !r.fell ? 0 : MOST, safe: !!r.state.safe || !r.state.level && !!r.state.learning || fight.spared(r.id, t), leader: r === first})
      const label = near && (!s.tower || s.tower.length <= 2 || s === s.tower.at(-1) || target)
      hang(r, r.body.display, r.body.shown && r.grown > .9 && ['play', 'pause', 'over'].includes(game.screen) && !(s.tower?.length > 2 && s !== s.tower.at(-1)), label)
    }
    // Keep sampled anchors immutable until every rider has rendered. The
    // walker then contacts the visible body, independent of roster order.
    if (hunting) for (const r of bodies) {
      const s = r.solid
      if (!s.present || !r.body.shown || player.pos.distanceToSquared(r.body.display) >= .13 ** 2) continue
      s.pos.copy(r.body.display); s.riding = r.body.riding
      player.crowd.push(s)
    }
    space = fit(hairs)
  }
  // A page in the background draws nothing, so it cannot host. It says so before it goes quiet.
  document.addEventListener('visibilitychange', () => {
    run.away = document.hidden || run.away && !playing()
    if (street) crossing.visit(playing() && !run.away, here())
    const t = here(); if (suppliesReady()) table.step(t, crowd()); share(t)
  }, {signal: ends.signal})

  // ---------- flies and swatter, as the game knows them ----------
  const seen = [], frames = {t: 0}
  // A host with an older version, or a round from before the towel lay there, seats them on the bare table under it.
  const lay = (at, up) => { at.y += lift(at.x - up.x * SEAT, at.y - up.y * SEAT, at.z - up.z * SEAT) }
  function credit(i, r, time) {
    if (!run.entered || !playing() || run.away || time < r.t || time - r.t > 2000) return
    const mine = r.web[0] === me
    if (r.by === me) {
      const win = wins[i]
      if (!win || win.n !== table.round.n || win.v + 1 !== r.v || win.life !== run.life) return
      wins[i] = null
    } else {
      const web = mine && myWeb(), friend = rivals.get(r.by)
      if (!friend?.here || friend.recorded || r.web[1] !== run.life || !attached(web, r.home) || web.paid) return
      web.paid = true
    }
    const shared = r.by !== r.web[0]
    earn(75, r.by === me ? null : player.pos)
    audio.play('twang', .6)
    toast(shared ? 'Team catch · +75 each' : 'Silk catch · +75')
    onWeb?.('web')
    if (shared) onWeb?.('helped')
  }
  function mirror(dt, t) {
    const time = t - table.round.start, on = table.running(t)
    own.flies.forEach((f, i) => {
      const r = on ? table.flies[i] : null; f.stay = f.wait = 1e9
      if (r?.web && r.kind === CAUGHT) credit(i, r, time)
      if (table.biting(i)) { f.alive = false; return }
      if (!r || r.kind === CAUGHT) { f.alive = false; if (r?.by !== me) f.held = Math.min(f.held, 0); seen[i] = r; return }
      if (seen[i] !== r) {
        const back = !f.alive || r.kind !== FLY; seen[i] = r; f.from.fromArray(r.from); f.home.fromArray(r.home); f.up.fromArray(r.up); lay(f.from, UP); lay(f.home, f.up); f.time = Math.max(.001, r.dur / 1000); f.arch = r.arch || 0; f.fled = !!r.fled; f.alive = true; f.held = 0
        if (back) { f.pos.fromArray(spot({...r, from: f.from.toArray(), home: f.home.toArray()}, time)); f.prev.copy(f.pos); f.pop = r.kind === FLY || time > 1500 ? 0 : 1; f.yaw = f.turn = Math.random() * 6.28; f.pitch = 0; f.tilt.setFromUnitVectors(UP, f.up) }
        if (r.kind === FLY && r.by === me) scared = true;
      }
      f.g.visible = true; f.alarm = Math.min(f.alarm, .7); f.trip = r.kind === FLY ? Math.min(1, Math.max(0, (time - r.t) / r.dur - dt * 1000 / r.dur)) : 1
      if (r.web && landed(r, time)) {
        const mine = r.web[0] === me, web = mine ? myWeb() : theirWeb(rivals.get(r.web[0]))
        if (!attached(web, r.home)) return
        if (!web.alerted) {
          web.alerted = true
          web.sway.pluck(web.at, {x: 0, y: -.12, z: 0})
          if (mine && playing()) { audio.play('twang', .6); hint('Fly on your silk · Climb or pounce', 3200) }
        }
        snares.follow(web, f)
      }
    })
  }
  let scared = false
  const flies = Object.create(own, {
    reset: {value: menu => { if (!menu) enter() }},
    update: {value(dt, time, at, how, onCatch, onScare) {
      if (street) return {near: null, nearest: Infinity}
      if (!run.entered && !others().length) return own.update(dt, time, at, how, onCatch, onScare) // the menu, with nobody in the kitchen: they are only there to look at
      const t = now; scared = false; mirror(dt, t); if (scared) onScare()
      // A later replay has no such strand. Don't seat a ghost fly in midair.
      const found = own.update(dt, (t - table.round.start) / 1000, playing() ? at : NOWHERE, how, (p, f) => table.bite(f.index, t, {life: run.life, at: p.clone(), air: player.mode === 'air' && player.leaping, bite: table.flies[f.index]?.web ? null : tape?.bite(f)}), () => {})
      // What the others have in their jaws.
      table.flies.forEach((r, i) => { const b = r?.kind === CAUGHT && r.by !== me && rivals.get(r.by)?.body, age = t - table.round.start - (r?.t || 0); if (!b?.shown || age > 1500 || table.biting(i)) return; const {g} = own.flies[i]; g.visible = true; g.position.copy(b.mouth); g.quaternion.copy(b.facing).multiply(CROSS); g.scale.setScalar(size * (1 - .5 * smoothstep(age, 900, 1500))) })
      return found
    }}
  })
  const CROSS = new T.Quaternion().setFromEuler(new T.Euler(.15, 1.45, 0, 'YXZ')), size = own.flies[0].g.scale.x
  let blindly = -1e9 // when the last blow came that was looking for this spider
  const swatter = Object.create(tool, {
    reset: {value() {}},
    update: {value(dt, at, vel, grounded, events) {
      if (street) return
      const t = now, k = table.strike, time = t - table.round.start, gone = t - frames.t; frames.t = t
      if (gone > 1000 || !table.running(t) && tool.phase === 'hover') tool.reset()
      let step = gone / 1000
      if (k && k.n !== shown && time >= k.t) {
        shown = k.n; const late = time - k.t; if (late < swatTimes(k.speed).hover) {
          // Where a blind blow comes down is known from the start. Any other one follows the spider it is after.
          tool.start(v.fromArray(k.at), k.speed, {yaw: k.yaw, blind: !!k.locked}); step = late / 1000
          if (k.who === me && playing()) { if (tool.blind) { lostYou(k.t - blindly > 5000 && sight.covered); blindly = k.t } else { audio.play('warn'); toast('Move!', true, 900) } }
        }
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
      if (was === 'hover') tool.update(step, mine ? at : one?.recorded ? v.fromArray(k.at) : other?.shown && exposed(other.pos) ? other.pos : tool.at, mine ? vel : NONE, grounded, events, mine ? sight : null)
      else tool.update(step, at, vel, grounded, {...events, hit: (how, ...rest) => { flatten(tool); events.hit(playing() ? how : MISS, ...rest) }}, sight)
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
    shell.dispose(); supply.dispose(); legs.dispose(); legSupply.dispose(); player.bionic = false
    player.crowd = foes = []; game.threat = game.hurt = 0; identity(''); wire.close(); ends.abort(); clearTimeout(news); clearTimeout(moving); clearTimeout(clearing); for (const id of [...rivals.keys()]) part(id, true); for (const r of [...leaving]) drop(r); list.classList.add('off'); setTimeout(() => list.remove(), 350)
    tool.reset(); for (const f of own.flies) f.wait = 0; own.reset(START.at)
  }
  const along = () => others().length ? [] : guests.length ? guests : [...tapes].sort((a, b) => a.used - b.used).slice(0, most)
  return {step, afterFrame, flight, died, absorb: session.absorb, supply, legSupply, leave, flies, swatter, table, wire, rivals, run, get me() { return me }, get status() { return status }, get alone() { return solo },
    setStreet, streetJump, streetView, get street() { return street },
    showLine: silk.show, get lines() { return visibleLines },
    // The kind of spider that is right next to this one and in the picture, 1 to 12, or 0.
    beside(at) { let best = MEET, kind = 0; for (const r of rivals.values()) if (r.body?.shown && r.body.colour <= SPECIES.length && r.body.size > .9 && !r.state?.flat && !r.state?.beaten) { const d = r.body.pos.distanceTo(at); if (d < best && (v.copy(r.body.pos).project(camera), v.z < 1 && Math.abs(v.x) < .85 && Math.abs(v.y) < .85)) { best = d; kind = r.body.colour } } return kind },
    // Whoever could be pounced on, where they will be by then: the same handles as a fly. And how many hits this player still takes.
    get foes() { return foes }, get nerve() { return {...session.read(skills.peace ? 0 : MOST, fight.nerve.safe(now) || sheltered()), bionic: player.bionic} },
    // The fly that sits there for somebody new.
    get guide() { return own.flies[table.guiding(me)] },
    // This player goes back to where it only looks.
    out() { setStreet(false); silk.show(null); player.bionic = false; run.entered = false; sent = 0; player.crowd = foes = [] },
    // How many hunt right now, how many recordings would come along, and how many of those are bots, for the menu.
    get here() { return others().length }, get recorded() { return along().length }, get bots() { return along().filter(r => r.bot).length }}
}

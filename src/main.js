import {createLamps} from '../adventure/lamps.js'
import {createJourney} from '../adventure/journey.js'
import {ended} from './together.js'
import {HOME} from './portal.js'
import './style.css'
import './collection.css'
import './social.css'
import './profile.css'
import './vitality.css'
import './return-line.css'
import {createReturnLine} from './return-line.js'
import {createProfile} from './profile.js'
import {createGoals} from './goals.js'
import {createKeepsakes, petSwatch} from './keepsakes.js'
import {createNest} from './nest.js'
import {createTraining} from './training.js'
import {createSignals} from './signals.js'
import * as T from 'three'
import {createLens} from './lens.js'
import {compileView} from './warmup.js'
import {loadLevel, loadWorld} from './world.js'
import {clothShape, createTowel} from '../adventure/towel.js'
import {createStage, createDawn, levelGround} from './stage.js'
import {createSpider, RIDE} from './spider.js'
import {createPlayer, START} from './player.js'
import {edge, hanging, sighted} from './hunt.js'
import {createSilk} from './silk.js'
import {createFlies} from './flies.js'
import {createSwatter} from './swatter.js'
import {createAudio} from './audio.js'
import {createInput} from './input.js'
import {$, swap, flow, bump, roll, toast, hint as showHint, floater, createLab, createMarks, createNerve, struckFrom, dressTag, clearHudTimers} from './hud.js'
import {createLifecycle, disposeScene, releaseRenderer} from './lifecycle.js'
import {createArc, createCrumbs, createDust, createTufts} from './effects.js'
import {alike, gear, screen as hairScreen, turn} from './hair.js'
import {measure} from './size.js'
import {blockers, field} from './light.js'
import {createSun} from './sun.js'
import {createView, dip} from './view.js'
import {createCamera} from './camera.js'
import {createRemains} from './crushed.js'
import {createRoom} from './room.js'
import {createMirror, mirror} from './mirror.js'
import {NOTES, found, find, told} from './notes.js'
import {coat, createWardrobe} from './coats.js'
import {createCollection} from './collection.js'
import {createTubes, glance, story} from './show.js'
import {PRINT} from './photo.js'
import {createOrbit} from './orbit.js'
import {blank, take, run, fade, hunted, held, spotted, ROUND, DODGE} from './round.js'
import {look, places, BLIND, BLOWS} from './search.js'
import {createWait} from './wait.js'
import {createTogether, SOFT} from './together.js'
import {LOOK, PHONE, files} from './phone.js'
import {createTape, keep} from './net/tape.js'
import {tellVisit} from './visit.js'
import {software} from './pace.js'
import {createBreaks} from './breaks.js'
import {LIGHT_MENU, PORTAL, createPortal} from './portal.js'
import {REMIX} from './remix.config.js'

const V = T.Vector3, {clamp, lerp, smoothstep, damp} = T.MathUtils, {texts} = REMIX
const query = new URLSearchParams(location.search), TEST = import.meta.env.DEV && query.has('test'), coarse = matchMedia('(pointer:coarse)').matches
if (TEST) { window.errs = []; for (const k of ['error', 'warn']) { const f = console[k]; console[k] = (...a) => { errs.push(a.map(String).join(' ').slice(0, 1500)); f(...a) } } }
const scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 1, .0035, 14)
const audio = createAudio(), orbit = createOrbit(), cam = createCamera(camera, orbit)
const daylight = createSun(), {sun, close} = daylight, lamps = REMIX.openKitchen ? createLamps() : null, lights = [...daylight.lights, ...lamps?.all ?? []], wait = createWait()
let journey, eyesight, lens, world, sky, coming, ground, spider, wardrobe, player, silk, flies, swatter, view, remains, dust, crumbs, tufts, arc, tape, double = null, cook = null, net = null // double: the same spider in few strokes, for phones. cook: whoever holds the swatter. net: only in the open kitchen, see src/net

// ---------------------------------------------------------------- interface
const best = key => ({get() { try { return Number(localStorage.getItem(key)) || 0 } catch { return this.v || 0 } }, set(v) { this.v = v; try { localStorage.setItem(key, v) } catch {} }}), store = best('spider-best'), life = best('spider-life') // of a timed hunt, and of a life in the open kitchen

// ---------------------------------------------------------------- state
const game = {screen: 'loading', note: 0, nest: new V(), ...blank()}
const collection = createCollection({game, screen: shown, pause, notes: found(), best: Math.max(store.get(), life.get()), spare: () => coarse && skills.novice,
  busy: () => coarse && (player?.charging || !!game.over || !!$('#toast.bad.on')),
  equipped: () => milestone('equipped'), offerName: () => { profile.toggle(); if (game.screen === 'spider') keepsakes.open() }})
const trials = collection.book
const training = createTraining({game, pause, catches: trials.catches, audio}), {skills} = training
let ordered = null // a photo, for the next frame
const profile = createProfile({game, screen: shown, pause, coats: collection.toggle, skills, trials, onOwnership: owned => net?.wire.refreshSupporter(owned),
  take: () => new Promise((resolve, reject) => { ordered = {resolve, reject} }), sound: () => audio.play('shutter'), chime: () => audio.play('star'), turn: () => morning()})
const keepsakes = createKeepsakes({game, onEvent: milestone, openNest}), {pet} = keepsakes
const nest = createNest({name: () => pet.name, portrait: () => petSwatch(game.coat, pet.mark, true), onEvent: milestone,
  visit: openNest, edit: keepsakes.open, chime: () => audio.play('star')})
function milestone(kind, treasure) {
  pet.remember(kind)
  visit.event(kind)
  if (kind === 'mission') {
    profile.announce(treasure + ' · for your nest', () => audio.play('star'))
    $('#mySpider').classList.add('new')
  }
  if (game.screen === 'spider') keepsakes.draw()
}
function openNest() {
  const playing = game.screen === 'play'
  if (playing) pause()
  if (!['menu', 'over', 'spider', 'pause'].includes(game.screen) || document.querySelector('dialog[open]')) return
  nest.open(playing ? () => { if (game.screen === 'pause') begin() } : null)
}
function record(kind, live) {
  profile.record(kind, live)
  if (kind === 'air') pet.remember('fly')
  pet.remember(kind)
  nest.record(kind)
}
function onWeb(kind) { milestone(kind); nest.record(kind) }
function home() {
  nest.refresh()
  game.nickname = pet.name
}
$('#mySpider').title = 'My spider (J) · Silk nest (N)'
$('#naming').addEventListener('close', morning)
const goals = createGoals({skills, trials, profile, name: n => coat(n).name, open: {level: training.toggle, coat: collection.toggle, daily: () => profile.toggle('today'), day: () => profile.toggle('week')}})
// Back at the pause from one of the pages: a skill point may be spent by now, or another coat tracked.
const aims = () => { if (game.screen === 'pause') swap($('#story'), goals.draw()) }
// Who comes back on another day reads at the start what it brings. A day can also begin while the pause is open.
let originalStory
function morning() {
  home()
  if (game.screen === 'pause') flow($('#menu'), aims)
  else if (['loading', 'menu'].includes(game.screen) && !soft) {
    originalStory ??= $('#story').textContent
    const message = pet.name ? 'Welcome back, ' + pet.name + '! ' + (goals.greeting || nest.line) : goals.greeting || originalStory
    if (message) flow($('#menu'), () => swap($('#story'), message))
  }
}
function shown(name) {
  setScreen(name); aims()
  if (name === 'spider') keepsakes.draw()
  if (name === 'menu') morning()
  else if (name !== 'play') home()
}
$('#training').addEventListener('close', aims)
const signals = createSignals(game, () => !!net, audio)
const watch = new T.Vector2(), watchTo = new T.Vector2(), gaze = new T.Vector2(), gazeTo = new T.Vector2(), movers = Array.from({length: 8}, () => new T.Vector3())
const input = new T.Vector2()
let clock = 0, wasStep = 0, strand, tied = false
const strands = []
const tmp = new V(), tmp2 = new V(), spin = new V(), at = new V()

const portal = createPortal(window, yes => { audio.hush(yes); soundButton() })
function setScreen(name) {
  portal(name)
  if (name !== game.screen && game.screen !== 'loading') { orbit.home(); cam.settle = cam.side = 0 }
  game.screen = name; document.body.dataset.screen = name
  // While the menu fades it keeps the lines it had.
  if (['menu', 'pause', 'over'].includes(name)) $('#menu').dataset.at = name
  $('#hud').inert = name !== 'play'; $('#menu').inert = $('#maker').inert = ['play', 'notes', 'coats', 'spider'].includes(name)
  $('#notes').inert = name !== 'notes'; $('#closet').inert = name !== 'coats'; $('#journal').inert = name !== 'spider'
}
function begin() {
  if (wait.failed) { location.reload(); return }
  if (!flies || game.screen === 'play') return
  if (ended(net)) {
    if (net.status==='none') location.assign(HOME)
    else location.reload()
    return
  }
  if (able && net?.status !== 'online') {together.draw();return}
  if (game.screen === 'pause') { setScreen('play'); hands.lock(); return }
  fresh(); setScreen('play'); hands.lock(); audio.play('go')
}
// What is written down of a life goes on the shelf when it ends, or when the player leaves and may not come back.
function shelve(swatted) { if (game.kept) return; game.kept = true; keep(window.OWA?.ghosts, tape.end(swatted)) }
const leaving = () => { if (tape?.enough && !game.over) shelve() }
function fresh() {
  leaving()
  strand.clear(); tied = false
  player.reset(); const first = flies.reset(null, {from: START.at, look: START.look, shy: lessons.done() ? REMIX.flies.shy : REMIX.flies.shyFirst}), ahead = first ? first.pos.clone().sub(START.at) : START.look
  swatter.reset(); silk.clear(); spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.whole(); spider.plant(player.surface)
  Object.assign(game, blank(), {had: found().size, kept: false, beat: life.get()}); view.reset(); cam.hold = cam.drift = cam.swing = 0; game.led = false; game.nest.copy(player.pos)
  cam.yaw = Math.atan2(-ahead.x, -ahead.z); cam.pitch = .2; swap($('#points'), '0'); $('#combo').classList.remove('on'); $('#clock').classList.remove('late'); document.body.classList.toggle('world', !!net)
  tape.start(); hint(''); game.lesson = lessons.done() ? 0 : 1e-6; game.stage = readAt = 0
}
// A life in the open kitchen goes on: there the button is hidden, and its key does nothing.
function restart() { if (game.screen !== 'pause' || net) return; setScreen('menu'); begin() }
// The first round teaches. One thing at a time, said when it is needed. The clock waits for the first catch, for 40 seconds at most.
const lessons = {done() { try { return this.v || localStorage.getItem('spider-taught') === '1' } catch { return this.v } }, pass() { this.v = true; try { localStorage.setItem('spider-taught', '1') } catch {} }}
function coach(real, nearest) {
  if (!game.lesson || game.over) return
  game.lesson += real
  if (game.caught) { game.lesson = 0; lessons.pass(); hint(coarse ? 'One down! Follow the arrow' : net ? 'Got it! Now mind the swatter' : 'Got it! More, before the alarm rings', 4200); return }
  if (player.charging) game.stage = 3
  else if (player.mode === 'ground') {
    // Leave room to react to the tip. At 11 cm even a full jump on level ground can fall short.
    const ready = nearest <= (game.stage === 2 ? .10 : .09) && sighted(flies.flies, player, cam.yaw, world.bvh)
    game.stage = game.walked < .05 ? 0 : ready ? 2 : 1
  }
  else return
  game.scared = Math.max(0, (game.scared || 0) - real)
  if (game.scared && game.stage < 3 && game.stage) hint(coarse ? 'It heard you. Push gently' : 'It heard you run. Hold Shift to creep', 0)
  else hint([coarse ? 'Left thumb crawls, right thumb looks' : 'WASD to crawl, mouse to look', 'Approach a fly slowly', coarse ? 'Close enough. Hold Pounce to crouch' : 'Close enough. Hold Space to crouch', player.prey ? 'Locked on. Let go!' : coarse ? 'Drag Pounce to aim' : 'Turn until it locks on ' + texts.prey[0]][game.stage], 0)
}
// The first one is caught. Where the next one sits is said once, when it is there.
function onward(real, guide) {
  if (game.caught !== 1 || !skills.novice || game.over || game.next < 0) return
  if ((game.next += real) > 4.6 && guide?.alive && guide.trip >= 1 && player.mode === 'ground' && !player.charging) { game.next = -1; hint('Follow the arrow to the next one', 3600) }
}
// Crawling over the edge is easy, finding back is not: said each time somebody new stays under the table.
function below(real) {
  if (!hanging(player) || !skills.novice || game.over) { game.under = 0; return }
  const was = game.under; game.under += real; if (was < 1.6 && game.under >= 1.6) hint(`The ${texts.prey[1]} are on top. Crawl over the edge`, 4500)
}
// In the open kitchen the first fly may sit off to the side. The view finds it by itself, until somebody takes over.
function lead(real, {near, nearest}) {
  if (cam.free || game.walked > .02) game.led = true
  const off = net && game.lesson && !game.led && near?.trip >= 1 && nearest < .25 ? wrap(Math.atan2(player.pos.x - near.pos.x, player.pos.z - near.pos.z) - cam.yaw) : 0
  cam.swing = damp(cam.swing || 0, clamp(off * 1.6, -.9, .9), 3, real); cam.yaw += cam.swing * real
}
function pause(cause) {
  if (game.screen !== 'play' || game.over) return
  menu('pause', 'Holding', 'still', goals.line, 'Keep going')
  home()
  visit.event(cause === 'auto' ? 'auto' : 'manual')
}
function menu(kind, a, b, text, label, results) {
  setScreen(kind); hands.clear(); game.look = 0; count(); player?.calm(); document.exitPointerLock?.()
  $('#menu').classList.add('round')
  flow($('#menu'), () => {
    goals.show(kind === 'pause'); if (kind === 'pause') goals.draw()
    swap($('#titleA'), a); swap($('#titleB'), b); swap($('#story'), text); swap($('#label'), label)
    $('#again').hidden = kind !== 'pause' || !!net; together.draw()
    const r = $('#results'); r.classList.toggle('show', !!results)
    if (results) r.innerHTML = results.map(([k, v], i) => `<div style="--i:${i}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')
  })
}
function finish(reason, by = '') {
  if (game.over || journey?.descending || journey?.active) return
  strand.clear()
  net?.died()
  game.over = 1e-6; game.reason = reason; shelve(reason === 'swat'); hint(''); player.calm()
  if (net && game.walked) { const best = game.score > game.beat, points = game.score.toLocaleString('en'); toast(reason === 'fight' ? best ? `Beaten. Best life: ${points}` : `${by} beat you` : !game.score ? 'Swatted' : best ? `Swatted. Your best life: ${points}` : `Swatted with ${points}`, true, 2400) }
}
// On Open Web Arcade the best round goes on the leaderboard. Anywhere else this does nothing.
const report = checkpoint => { if (game.score && !net) window.OWA?.score?.(game.score, checkpoint ? {unit: 'pts', checkpoint} : {unit: 'pts'}) }
function results() {
  report(); net?.out()
  const top = !net && game.score > store.get(); if (top) store.set(game.score)
  const swat = game.reason === 'swat'
  menu('over', ...(swat ? texts.swatted : game.reason === 'fight' ? ['Beaten', 'fairly', 'Three pounces were too many. Keep moving, and be the one who leaps first.'] : texts.morning), 'Go again',
    [[top ? 'New best' : 'Score', game.score.toLocaleString('en')], ...(top || !store.get() ? [] : [['Best', store.get().toLocaleString('en')]]), [texts.prey[1][0].toUpperCase() + texts.prey[1].slice(1), game.caught], ...(found().size > game.had ? [['New facts', found().size - game.had]] : []), ['Longest', (game.longest * 100).toFixed(1) + ' cm']])
  if (game.fresh) { game.note = NOTES.indexOf(game.fresh); bump($('#have')) }
}
// A life in the open kitchen may end by closing the page, so its best is kept as it goes.
const treasure = () => { if (net && game.score > life.get()) life.set(game.score) }
// Points that are not for a fly: for a fight, or for a favour.
function earn(points, p) {
  if (game.over) return; game.score += points; treasure(); trials.score(game.score); $('#points').textContent = game.score.toLocaleString('en'); bump($('#points')); if (p) floater(p, '+' + points, camera)
}
function caught(p, air, bite, healed = false) {
  const far = Math.hypot(p.x - player.launch.x, p.z - player.launch.z), {points, record: longest} = take(game, air, far); tape.caught(bite, points); treasure()
  trials.catch(game, air)
  record(air ? 'air' : 'fly')
  if (net && trials.catches === 3) profile.announce('Find Pip · Crawl down the towel')
  $('#points').textContent = game.score.toLocaleString('en'); bump($('#points')); $('#combo').textContent = '×' + game.combo; $('#combo').style.setProperty('--left', 1); $('#combo').classList.add('on'); bump($('#combo'))
  floater(p, '+' + points, camera, healed); audio.play('snap', game.combo); if (healed) audio.play('heal'); if (air) learn('ruler')
  if (longest) toast(`Longest yet: ${(far * 100).toFixed(1)} cm`); else if (game.combo === 5) toast('Feast')
  if (game.caught === 8) learn('many')
}

let soft = false // the browser draws without the graphics card, see pace.js
const visit = tellVisit({win: window, version: __VERSION__, known: lessons.done(), state: () => ({game, player, net, skills, dialog: training.open, failed: wait.failed, sharp: lens?.quality(), soft, day: profile.played + Number(!profile.today)})})

// ---------------------------------------------------------------- learning
const count = () => { $('#have').textContent = found().size + '/' + NOTES.length }
const cards = []; let up = null, cardTimer = 0, readAt = 0 // the one on screen
// This preference only controls what pops up. The first hunt's grace period and discoveries still count.
const tips = $('#tips')
game.tips = true
try { game.tips = localStorage.getItem('spider-tips') !== 'off' } catch {}
function showPreference() {
  tips.setAttribute('aria-pressed', game.tips)
  document.body.classList.toggle('quiet', !game.tips)
}
showPreference()
tips.onclick = () => {
  game.tips = !game.tips
  showPreference()
  if (!game.tips) {
    hint(''); shut(); clearTimeout(cardTimer); cardTimer = cards.length = 0
    lab(0, player, false)
  }
  try { localStorage.setItem('spider-tips', game.tips ? 'on' : 'off') } catch {}
}
function hint(text, ms) { if (game.tips || !text) showHint(text, ms) }
// A card is for a quiet moment: some seconds after the last one, and not while it aims, leaps or has to run. It stays
// until the player closes it, also in the pause and after the round. What does not get its turn is in the notebook all the same.
const PAUSE = 12000
const quiet = () => performance.now() > readAt && !player.charging && player.mode === 'ground' && swatter.phase === 'away' && !game.over
// Somebody new who has neither walked nor leapt yet is reading the controls. No fact gets in the way of those: it comes the next time.
const reading = () => game.lesson && game.walked < .05 && !game.longest && !game.over
function learn(id) {
  const n = !reading() && find(id); if (!n) return
  count(); trials.find(found())
  if (coarse && skills.novice) return // on a phone it would cover the next fly
  if (!game.tips || journey?.active || journey?.descending) return
  game.fresh = n; cards.push(n); if (!cardTimer) nextCard()
}
function nextCard() {
  cardTimer = 0; if (up) return
  if (game.screen !== 'play' && game.screen !== 'pause') cards.length = 0 // it is in the notebook anyway
  if (cards.length > 2) cards.splice(0, cards.length - 2)
  if (cards.length && (game.screen !== 'play' || !quiet() || innerWidth < innerHeight && ($('#toast').classList.contains('on') || $('#hint').classList.contains('on')))) { cardTimer = setTimeout(nextCard, 300); return } // on a tall screen they share one spot
  const n = up = cards.shift() || null; if (!n) return
  $('#cardFigure').textContent = n.figure; $('#cardTitle').textContent = n.title; $('#cardText').textContent = n.text
  game.calm = 0; $('#card').classList.add('on'); audio.play('note')
  // In the smallest box there is only room for its name. With nothing to read it need not wait to be closed.
  // On any other phone it covers a third of the kitchen: once there was time to read it only its name stays, and soon nothing. It is in the notebook.
  const text = $('#cardText'), bare = getComputedStyle(text).display === 'none'; let time = bare ? 6 : n.text.length / 15 + 4
  roll(text, false)
  const read = () => { if (up !== n) return; if (time <= 0) { if (bare || text.rolled) return shut(); roll(text, true); time = 5 } if (game.screen === 'play') time -= .5; setTimeout(read, 500) }
  if (coarse) read()
}
// The old one leaves before the next comes in.
function shut() {
  if (!up) return; up = null; game.calm = 0; readAt = performance.now() + PAUSE
  $('#card').classList.remove('on'); $('#shut').blur(); clearTimeout(cardTimer); cardTimer = setTimeout(nextCard, 450)
}
// Now and then, when nothing is going on, one turns up by itself. Who has them all sees an old one again, once a round.
const again = new Set()
function chat(dt, nearest) {
  if (game.lesson || up || cardTimer || swatter.phase !== 'away' || player.mode !== 'ground' || player.charging || nearest < .07 || game.time < 12) return
  if ((game.calm += dt) < (game.told ? 22 : 9)) return
  const fresh = NOTES.filter(n => n.quiet && !found().has(n.id)); game.calm = 0
  if (fresh.length) { game.told++; learn(fresh[Math.floor(Math.random() * fresh.length)].id); return }
  if (game.told || !game.tips) return
  const old = NOTES.filter(n => found().has(n.id) && !again.has(n.id)); if (!old.length) { again.clear(); return }
  const n = old[Math.floor(Math.random() * old.length)]; game.told++; again.add(n.id); cards.push(n); nextCard()
}
function openNotes() { if (game.screen === 'play' || game.screen === 'loading') return; game.from = game.screen; setScreen('notes'); page(up ? NOTES.indexOf(up) : game.note); shut() } // to the fact that is up
function closeNotes() { if (game.screen === 'notes') setScreen(game.from === 'pause' ? 'pause' : game.from || 'menu') } // Enter goes on with the round, and presses the button that was clicked last as well
function page(i) {
  orbit.home(); cam.settle = cam.side = 0; game.note = i = (i + NOTES.length) % NOTES.length; const n = NOTES[i], open = found().has(n.id)
  flow($('#notes'), () => { swap($('#page'), `Field note ${i + 1} of ${NOTES.length}`); swap($('#figure'), open ? n.figure : ''); swap($('#fact'), open ? n.title : 'Still to find'); swap($('#words'), open ? told(n) : n.how); swap($('#source'), open ? n.source : ''); $('#notes').classList.toggle('locked', !open) })
  ;[...$('#marks').children].forEach((b, k) => { b.classList.toggle('now', k === i); b.classList.toggle('have', found().has(NOTES[k].id)); b.setAttribute('aria-selected', k === i) })
}
NOTES.forEach((n, i) => { const b = document.createElement('button'); b.setAttribute('role', 'tab'); b.setAttribute('aria-label', 'Note ' + (i + 1)); b.append(document.createElement('i')); b.onclick = () => page(i); $('#marks').append(b) })
$('#open').onclick = openNotes; $('#shut').onclick = shut; $('#again').onclick = restart; $('#back').onclick = closeNotes; $('#prev').onclick = () => page(game.note - 1); $('#next').onclick = () => page(game.note + 1)
count(); document.body.classList.toggle('arcade', !!window.OWA)
// One connection owns both the table and the journey. Reconnects stay on
// that object. A full reload starts a fresh session.
const able = REMIX.openKitchen
async function enter(room) {
  if (net) return
  const {join} = await import('./net/join.js')
  if (net || lifecycle.disposed) return
  net = join({room, skills, spider, dev: import.meta.env.DEV, game, scene, camera, bvh: world.bvh, player, flies, swatter, caught, beaten: name => finish('fight', name), earn, record, onWeb, onBeat: trials.win, tufts, struckFrom, dressTag, toast, hint, audio, exposed: at => exposed(at), sight, lostYou, coarse, tape, shelf: window.OWA?.ghosts})
  ;({flies, swatter} = net)
}
const together = createTogether({able, screen: () => game.screen, net: () => net, change: enter})
morning()
// The arcade's frame opens no new windows by itself: the page around it does it for the game.
if (!PORTAL && window.OWA?.open) $('#maker').onclick = e => { e.preventDefault(); OWA.open($('#maker').href) }; else if (window.OWA) $('#maker').removeAttribute('href')

// ---------------------------------------------------------------- input
function leap(down) {
  if (down && journey?.path?.crossing) return
  $('#leap').classList.toggle('down', down)
  if (game.screen !== 'play' || game.over || (able && net?.status!=='online') || journey?.descending && !(down && journey.leap())) return
  if (down) { player.press(); if (!game.lesson) hint('') } else player.release()
}
const onResize = () => { game.still = 0 }
addEventListener('resize', onResize)
function sound() { audio.toggle(); soundButton() }
function soundButton() { const {on} = audio, b = $('#sound'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on') }
const hands = createInput({screen: () => nest.isOpen || keepsakes.editing ? 'home' : training.open ? 'skills' : together.openDialog ? 'rooms' : profile.photo.open ? 'photo' : game.screen, orbit, coarse, free: TEST, on: {
  nest: openNest, wear: collection.useReward,
  coats: collection.toggle, browse: collection.browse, skills: training.toggle, journal: profile.toggle, signal: signals.send,
  weave(down) { if (journey?.active) {if(down&&game.screen==='play')journey.cast();return} if (!down) strand?.release(); else if (net && !game.over && game.screen === 'play') strand.press() },
  begin, restart, pause, sound, leap, shut, look: cam.turn, close: closeNotes, leaf: by => page(game.note + by), eyes: v => { game.look = v },
  cancelLeap() { $('#leap').classList.remove('down'); player?.calm() },
  point(x, y) { watchTo.set(x, y); game.watched = clock }
}})
$('#sound').onclick = sound; $('#pause').onclick = pause; $('#play').onclick = begin

// ---------------------------------------------------------------- loop
// After the landing the thread goes slack. It hangs a little where there is room under it, and never through a table.
function slacken() {
  const b = player.closest(tmp.copy(player.pos).addScaledVector(player.forward, -.0125), new V()); b.addScaledVector(player.up, .0004); let room = .003
  for (const t of [.25, .5, .75]) room = Math.min(room, player.closest(tmp.lerpVectors(player.tie, b, t), tmp2).distanceTo(tmp) * .6 - .0002)
  silk.leave(player.tie, b, Math.max(0, room), 3)
}
const events = {
  flight: (before, pos) => {if (!journey?.active) net?.flight(before,pos)},
  woven(path) { tied = !game.over && !!net && strand.woven(path) },
  caught: speed => { audio.play('caught', clamp(speed / 1.4, 0, 1)); tied = true; if (player.tie.distanceTo(player.riding.grip) > .01 && !player.tether) silk.leave(player.tie, player.riding.grip, 0, 1.2) },
  jump: () => { if (journey?.active) {net.streetJump(); audio.play('jump'); return} strand.launched(); tied = false; audio.play('jump'); if (player.riding) audio.play('twang', player.charge); game.idle = 0; game.wave = 0; game.film = filmed = game.prey?.foe ? DUEL : FILM }, // another spider does not hold still for slow motion
  land: (fell, leapt) => {
    audio.play('land', clamp(fell, .2, 1)); const d = Math.hypot(player.pos.x - player.launch.x, player.pos.z - player.launch.z)
    if (!leapt || journey?.active) return
    if (game.screen === 'play' && !game.over && player.launch.distanceTo(player.pos) > .008) { game.longest = Math.max(game.longest, d); trials.land(d); if (d >= .06) record('long'); learn('pump'); if (player.launch.y - player.pos.y > .035) learn('brake'); if (d > .05) learn('push') }
    if (!tied) slacken()
    tied = false
  },
  back: slacken,
  rescue: () => { toast('Saved by the dragline'); if (found().has('line') && ++game.falls) learn('hang'); learn('line'); audio.play('thwip'); game.combo = 0; $('#combo').classList.remove('on') }
}
// A real pounce is over in about a tenth of a second, so it is shown the way it is
// studied: through a high-speed camera.
const FILM = 1 / REMIX.spider.slowMotion, DUEL = Math.max(FILM, .5), lab = createLab(() => Math.round(1 / filmed)); let filmed = FILM // how slow this leap is shown, decided when the feet let go
const swat = {
  lock: () => audio.play('lock'), swing: () => audio.play('swing'),
  hit({hit, saved, close}, p, floor) {
    const d = p.distanceTo(player.pos), roofed = sight.roof && Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < .06
    audio.play(roofed ? 'thud' : 'slam'); crumbs.burst(p, floor); if (roofed) crumbs.fall(player.pos, sight.high) // it came down on the roof over it
    game.shake = Math.max(game.shake, clamp(1.15 - d * 1.6, .25, 1))
    if (hit && !game.over && net?.absorb()) {
      toast('Shell broke · Swat blocked', true, 1900); audio.play('shield')
      return
    }
    if (hit && !game.over) { if (journey?.level) journey.leap(); finish('swat'); learn(found().has('curl') ? 'blue' : 'curl'); player.squash = 1; player.pin(); spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.root.updateMatrixWorld(true); remains.leave(spider.root.matrixWorld, player.closest, -RIDE); audio.play('squash') }
    else if (swatter.blind && sight.covered && !game.over) {
      if (Math.hypot(p.x - player.pos.x, p.z - player.pos.z) > .35) return // that was for somebody else
      const points = held(game); learn('nest'); if (points === null) return
      if (!points) { toast('They gave up'); return }
      treasure(); trials.score(game.score); $('#points').textContent = game.score.toLocaleString('en'); bump($('#points')); toast('Kept your nerve +' + points, false, 1900)
    }
    else if ((saved || sight.covered && d < .2) && !game.over) { toast('Under cover'); learn('nest') }
    else if (close && !game.over) { game.score += DODGE; treasure(); trials.dodge(game.score); nest.record('dodge'); pet.remember('dodge'); $('#points').textContent = game.score.toLocaleString('en'); bump($('#points')); toast('Close one +' + DODGE); learn('hear') }
  }
}
// It cannot reach a spider that hangs over the edge, and hanging there is no dodge either. One that is still on the tabletop it can.
const swatOnCloth = {...swat, hit: (blow, ...at) => swat.hit(journey.level ? blow : {}, ...at)}
function control(dt) {
  hands.way(input)
  if (game.over || game.screen !== 'play') input.set(0, 0)
  // Forward is away from the lens. While a direction is held it stays what it was, even if the view walks around something.
  if (input.length() < .1) { cam.hold = view.turn.x; cam.held.set(0, 0) } else if (cam.held.lengthSq() < .01 || Math.abs(cam.held.angleTo(input)) > .5) { cam.hold = view.turn.x; cam.held.copy(input) } else cam.hold += clamp(wrap(view.turn.x - cam.hold), -.35 * dt, .35 * dt)
  if (player.mode === 'ground') player.plan(input, cam.heading(), player.charging ? target() : null)
  else if (player.mode === 'silk' && player.charging) player.plan(still, cam.yaw, target(), cam.pitch) // the keys climb, the view aims
}
function rules(dt, real) {
  watched(dt)
  if (game.over) {
    const done = fade(game, real, dt), again = net && game.walked; player.squash = game.reason === 'swat' ? 1 : 0; if (again) cam.dusk = smoothstep(game.over, 2.6, 3.15)
    if (done && again) {
      fresh(); cam.dusk = cam.dawn = 0; cam.set = false
      if (pet.name || trials.catches) hint((pet.name || 'Your spider') + ' kept level ' + skills.level + ' and your nest', 3200)
    }
    else if (done && game.screen === 'play') results()
    return
  }
  // A life there has no end of its own, so what is kept of it is its first 75 seconds.
  if (net && !tape.on) shelve()
  const {lapsed, ticked, shown, late, out} = run(game, dt)
  if (lapsed) $('#combo').classList.remove('on')
  if (game.combo) $('#combo').style.setProperty('--left', (game.comboTime / REMIX.round.comboSeconds).toFixed(2))
  if (ticked) { $('#time').textContent = shown; if (late) audio.play('tick'); $('#clock').classList.toggle('late', late) }
  $('#ring').style.strokeDashoffset = 1 - Math.max(0, game.time / ROUND)
  if (out) { learn('sleep'); finish('time'); audio.play('alarm'); toast('Alarm!', true, 1700); return }
  if (player.mode === 'ground') {
    const inverted = player.up.y < -.6 && player.vel.length() > .03
    game.walked += player.vel.length() * dt
    trials.climb(player.up.y > .6 ? player.pos.y : 0, inverted)
    if (inverted) learn('grip')
  }
  if (player.mode === 'ground' && player.up.y > .6 && player.pos.y > .1) learn('high')
  if (game.elapsed > 40 && !game.sent) { game.sent = true; report(true) }
  if (game.look && (game.seen += real) > 1.2) learn('window')
  // Out of sight they look for it blind. In the open kitchen the host does that for everybody.
  const {search} = game, free = swatter.phase === 'away' || swatter.phase === 'leave' && swatter.t > .3
  const next = !net && look(search, dt, sight.covered && !game.lesson && game.elapsed > REMIX.swatter.firstSeconds, free && (search.left.length || game.attack <= 0), () => places(player.pos.toArray(), sight.at.toArray()))
  if (search.seen) spotted(game, player.pos)
  if (next) { game.attack = REMIX.swatter.rest[1]; swatter.start(at.set(next.x, 0, next.z), BLIND, {yaw: next.yaw, blind: true}); lostYou(search.left.length === BLOWS - 1) }
  const pace = hunted(game, dt, player.pos, () => swatter.phase === 'away' && player.mode === 'ground' && player.up.y > .5 && Math.abs(player.pos.x) < .86 && Math.abs(player.pos.z) < .48 && exposed())
  if (pace) { swatter.start(player.pos, pace); audio.play('warn'); toast('Move!', true, 900) }
}
// The fly it is looking at, or another spider. On its way there it still counts.
function target() {
  const foes = net?.foes, best = sighted(foes?.length ? [...flies.flies, ...foes] : flies.flies, player, cam.yaw, world.bvh, dip(cam.pitch, cam.first || 0)); game.prey = best || (player.leaping ? game.prey : null)
  return best && at.copy(best.pos)
}
// Under a plate or between two books the swatter cannot reach.
const above = at => { ray.origin.copy(at); ray.direction.set(0, 1, 0); return world.bvh.raycastFirst(ray, T.DoubleSide, 0, .3)?.distance ?? Infinity }
const exposed = (at = player.pos) => above(at) === Infinity
// What the one with the swatter sees of this spider: nothing while something is over it (`roof`, `high` above it) or while it clings to
// a steep side. `at` is where they saw it last, `out` how long it has been in the open.
const sight = {covered: false, roof: false, high: 0, at: new V(), out: 0}
function watched(dt) {
  const {pos, mode, up} = player, near = game.screen === 'play' && !game.over && !journey?.active && !journey?.descending && pos.y > -.005 && Math.abs(pos.x) < .86 && Math.abs(pos.z) < .48, high = near ? above(pos) : Infinity
  sight.roof = high < Infinity; sight.high = high; sight.covered = sight.roof || near && mode === 'ground' && up.y <= .5
  if (sight.covered) sight.out = 0; else { sight.at.copy(pos); if ((sight.out += dt) > .3) game.held = 0 }
}
// The first of the blind blows says what is going on. The others are only heard and seen.
function lostYou(first) { audio.play('warn'); if (first) toast('They lost you · Hold still', false, 2200) }
const ray = new T.Ray(), UP = new V(0, 1, 0), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
// Claws and sliding silk, quiet when it hangs still.
let ticked = 0, slid = 0
function silkSounds(real) {
  const claws = spider.gait.taken(), r = player.riding; ticked += real; slid += real; if (!r) return
  const fast = Math.abs(r.v); if (claws && ticked > .05) { ticked = 0; audio.play('claw', fast > .02 ? .5 + fast : .25) }
  if (r.zip > .15 && slid > .085) { slid = 0; audio.play('slide', r.zip * clamp(fast / .42, 0, 1)) }
}
// What darkens the table under it: the two halves of the body, each foot, and the nearest flies.
function shadeGround() {
  const b = blockers.value, set = (i, p, r) => b[i].set(p.x, p.y, p.z, r)
  set(0, tmp.set(0, .2, 3.6).applyMatrix4(spider.root.matrixWorld), .0043); set(1, tmp.set(0, .2, -7.4).applyMatrix4(spider.root.matrixWorld), .0046)
  spider.legs.forEach((l, i) => set(2 + i, tmp.copy(l.foot).setY(l.foot.y + .9).applyMatrix4(spider.root.matrixWorld), .00095))
  const close = !flies ? [] : flies.flies.filter(f => f.g.visible && f.held <= 0).sort((p, q) => p.pos.distanceToSquared(player.pos) - q.pos.distanceToSquared(player.pos))
  for (let i = 0; i < 4; i++) close[i] ? set(10 + i, close[i].pos, .0024) : b[10 + i].set(0, -9, 0, 0)
}
const nerve = createNerve(), marks = createMarks(camera), reticle = $('#reticle')
const wayUp = {pos: new V(), side: null}
function interfaceMarks(near) {
  const playing = game.screen === 'play' && !game.over
  const ready = playing && player.mode === 'ground' && !player.charging && !!target() && !game.prey.foe
  const locked = playing && player.charging && player.prey && game.prey?.alive
  // The nearest fly may be behind the spider while a different one is in its sights.
  const duel = game.prey?.foe && (player.charging || player.leaping)
  if (coarse) {
    reticle.classList.toggle('locked', !!locked)
    const leap = $('#leap')
    leap.classList.toggle('ready', ready)
    leap.classList.toggle('aimed', !!locked)
    const label = locked ? 'Release' : playing && player.charging ? 'Aim' : ready && skills.novice ? 'Hold' : 'Pounce'
    if (leap.textContent !== label) leap.textContent = label
  }
  const under = playing && near && hanging(player); wayUp.side = under ? edge(player.pos, wayUp.side, wayUp.pos) : null
  marks(ready || locked || duel ? game.prey : under ? wayUp : near, player, playing, ready)
}
const quat = new T.Quaternion()
let tubes = null // the eyes seen through the head, made when that page is first opened
const still = new T.Vector2(), spinner = new V(), idleLook = new T.Vector2(), idle = new T.Vector2(), idle0 = new T.Vector2()
const seen = () => ({game, player, spider, view, bvh: world.bvh, clock})
function tick(real) {
  measure()
  signals.update(); net?.step(real); together.step(real)
  if (net && game.screen==='play' && net.status!=='online') {
    pause('auto');together.draw()
  }
  if (coarse) document.body.classList.toggle('firstHunt', game.screen === 'play' && skills.novice && !game.over && game.caught < 2 && !journey?.active && !journey?.descending)
  if (journey?.active || journey?.descending) {
    if (coarse && $('#leap').textContent !== 'Pounce') {
      $('#leap').textContent = 'Pounce'
      $('#leap').classList.remove('ready', 'aimed')
    }
    clock+=real
    wardrobe.wear(game.screen==='coats'?collection.preview:game.coat, pet.mark);wardrobe.update(real)
    collection.update(real)
    hands.way(input)
    if(game.screen!=='play')input.set(0,0)
    if(journey.descending){
      journey.step(real)
      spider.root.position.copy(player.pos);spider.root.quaternion.copy(player.orientation)
      spider.update(real,{grounded:true,velocity:player.vel,surface:journey.surface,flight:0,wave:0})
      spider.root.updateMatrixWorld(true)
      // The kitchen above goes on without it.
      flies.update(real,clock,game.screen==='play'?player.pos:spinner.set(0,-9,0),{airborne:false,speed:player.vel.length(),mouth:tmp.set(0,-3.3,9.9).applyMatrix4(spider.head.matrixWorld),quat:spider.head.getWorldQuaternion(quat)},()=>{},()=>{})
      watched(real)
      swatter.update(real,player.pos,player.vel,true,swatOnCloth)
    }else{
      const before = game.trail
      journey.move(real);spider.root.updateMatrixWorld(true)
      if (game.trail && before !== game.trail && game.screen === 'play') {
        nest.record(game.trail)
        pet.remember(game.trail)
        if (['floor','pipes','garden','reunion'].includes(game.trail)) visit.event(game.trail)
      }
    }
    if(world.scene.visible)cook?.update(real) // breakfast goes on while the spider is on the floor
    const focus=-tmp.copy(player.pos).applyMatrix4(camera.matrixWorldInverse).z
    cam.near=focus-.013;cam.far=focus+.021
    cam.open=damp(cam.open,.19,12,real)
    hairScreen.value.set(...lens.size())
    daylight.follow(player.pos,.132);net.afterFrame(real);shadeGround()
    eyesight.update(false)
    profile.update(camera,player)
    journey.reflect()
    expose(real,game.screen==='play')
    if (ordered) {
      const shot=ordered;ordered=null
      try {
        const sheet=document.createElement('canvas')
        sheet.width=lens.renderer.domElement.width; sheet.height=lens.renderer.domElement.height
        sheet.getContext('2d').drawImage(lens.renderer.domElement,0,0)
        shot.resolve(sheet)
      }catch(e){shot.reject(e)}
    }
    return
  }
  strand?.sync(net)
  if (game.screen === 'pause' && !net) {
    // Time stands still. The lens only finishes its move, then rests.
    wardrobe.wear(game.coat, pet.mark); wardrobe.update(real)
    audio.update({}); if ((game.still += real) < 2.5) { cam.frame(0, real, seen()); arc?.(real, player, game.screen === 'play'); interfaceMarks(null); expose(real, false) }
    profile.update(camera, player)
    return
  }
  game.still = 0
  if (!player.leaping || player.airTime > player.flight * 1.25) game.film = Math.min(1, game.film + real * 2.2 * (.15 + game.film))
  // A round may have ended in slow motion. Showing the spider off happens at its own speed.
  const dt = game.screen === 'spider' ? real : real * Math.min(game.slow, game.film); clock += dt
  if (game.cheer > 0) game.cheer -= real
  const playing = game.screen === 'play'
  control(dt)
  if (playing) { if (game.over && game.reason === 'swat') player.vel.set(0, 0, 0); else player.update(dt, input, cam.heading()); rules(dt, real); if (!game.over) tape.step(real) }
  const moving = player.vel.length() > .02 || player.mode !== 'ground'; game.idle = moving ? 0 : game.idle + dt
  // Left alone, it turns around to see who is playing.
  const curious = playing && !game.over && !game.look && game.idle > 3.2
  if (curious) { tmp.subVectors(camera.position, player.pos); tmp.addScaledVector(player.up, -tmp.dot(player.up)).normalize(); const turn = player.forward.angleTo(tmp); if (turn > .06) { if (turn > 3) tmp.addScaledVector(tmp2.crossVectors(player.up, player.forward), .3); player.forward.lerp(tmp, 1 - Math.exp(-dt * 3.4)).normalize(); player.up && player.update(0, input, cam.yaw) } }
  const book = game.screen === 'notes', pose = book && NOTES[game.note].pose, mine = game.screen === 'spider', intro = mine || game.screen === 'menu' || game.screen === 'loading' || book && NOTES[game.note].id === 'eight', leaf = book && found().has(NOTES[game.note].id) ? NOTES[game.note].id : '', tale = story(leaf, real), hello = game.wave = playing && !game.over && !moving ? Math.max(0, (game.wave || 0) - real) : 0, wave = leaf === 'wave' ? tale.wave : intro ? (Math.sin(clock * .7) > .55 || game.cheer > 0 ? 1 : 0) : hello || curious && game.idle > 4.6 && game.idle % 6 < 2.6 ? 1 : 0, lost = game.over && game.reason === 'fight' && !['menu', 'coats', 'spider'].includes(game.screen) && !book
  // To look at something a jumping spider turns its whole body, so it does that before the view moves in.
  game.facing = false
  if (playing && game.look && !game.over && player.mode === 'ground') { tmp.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)); tmp.addScaledVector(player.up, -tmp.dot(player.up)); if (tmp.lengthSq() > .02) { const off = player.forward.angleTo(tmp.normalize()); game.facing = off < .7; if (off > .02) { if (off > 3) tmp.addScaledVector(tmp2.crossVectors(player.up, player.forward), .3); player.forward.lerp(tmp, 1 - Math.exp(-dt * 11)).normalize(); player.update(0, input, cam.yaw) } } else game.facing = true }
  // Close to another kind of spider for a moment: its page comes. On that page the player's own spider wears the coat.
  const kin = playing && !game.lesson && !game.over && net ? net.beside(player.pos) : 0; game.met = kin && kin === game.kin ? game.met + real : 0; game.kin = kin; if (game.met > .4) learn(coat(kin).id)
  wardrobe.wear(game.screen === 'coats' ? collection.preview : book && NOTES[game.note].coat || game.coat, book ? 0 : pet.mark); wardrobe.update(real)
  collection.update(real)
  if (curious && game.idle > 4) learn('eight'); if (curious && wave && game.idle > 6.6) learn('wave')
  // In the menu it looks at the pointer, and around the room when nothing moves.
  const alone = game.watched === undefined || clock - game.watched > 4, looking = glance(real, idleLook); if (alone) watchTo.set(looking.x * .9, -.1 + looking.y * .3)
  watch.lerp(watchTo, 1 - Math.exp(-real * (alone ? 13 : 8))); mirror.gaze.value.set(watch.x * .1 + Math.sin(clock * 4.3) * .05, -watch.y * .07)
  if (leaf === 'window') tubes ||= createTubes(spider.head); tubes?.update(real, leaf === 'window', mirror.gaze.value)
  idle.lerp(moving || player.charging ? idle0 : looking, 1 - Math.exp(-dt * 15))
  game.pose = damp(game.pose || 0, pose ? 1 : 0, 6, real)
  // The grey of a lost life lifts by degrees for a close-up, and settles again behind the results.
  cam.grey = playing ? game.grey : damp(cam.grey || 0, game.screen === 'over' ? game.grey : 0, 7, real)
  game.waves = playing && wave // for the others to see
  spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation)
  const flat = player.squash && (playing || game.screen === 'over' || game.screen === 'pause' || game.screen === 'notes' && NOTES[game.note].id === 'curl') ? 1 : 0; remains?.show(!!flat); if (flat) remains.update(dt)
  const strung = strand?.frame(net, playing && !game.over, real) // before the legs, so they hold it where it is drawn
  spider.update(dt, {backStep: player.backStep, carry: playing && !game.over && dt > 0 ? player.carried : null, riding: player.riding, feel: strand?.feel, grounded: player.mode === 'ground' || player.mode === 'push', push: player.mode === 'push', flight: player.airTime / Math.max(.02, player.flight), velocity: player.vel, surface: player.foothold, open: player.open, wave, near: player.near, climb: player.haul, curl: tale.curl, reach: tale.reach, twitch: tale.twitch, clean: !wave && !moving && !leaf && (intro || playing) && clock % 11 > 8.4 && (intro || game.idle > 1.5) ? 1 : 0, ready: Math.max(game.pose, tale.ready, player.charging ? smoothstep(player.ready, 0, .16) : 0), squash: flat, beaten: lost ? 1 : 0, hurt: game.hurt > 0 ? 1 : 0, threat: playing && !game.over && !player.charging && game.threat || 0, since: game.over, hold: flies ? flies.holding() : 0, crouch: clamp(Math.max(player.landing, player.charging ? smoothstep(player.ready, 0, .12) : 0, game.pose, tale.crouch), 0, 1), lookYaw: intro ? clamp(watch.x * .22 * Math.cos(orbit.yaw.x) + Math.sin(orbit.yaw.x) * .3, -.24, .24) : idle.x * .17, lookPitch: intro ? clamp(-.05 + watch.y * .09, -.14, .06) : idle.y * .05})
  if (player.mode === 'ground' && moving && playing && clock - wasStep > .055) { wasStep = clock; audio.play('step', clamp(player.vel.length() / .19, 0, 1)) }
  spider.root.updateMatrixWorld(true)
  let hunt = {near: null, nearest: 9}
  // During a solo close-up the camera and fur still move. The hunt stays paused, even mid-swat.
  if (flies && (net || !['coats', 'notes', 'spider'].includes(game.screen))) {
    hunt = flies.update(dt, clock, playing && !game.over ? player.pos : spinner.set(0, -9, 0), {airborne: player.mode === 'air', speed: player.vel.length(), mouth: tmp.set(0, -3.3, 9.9).applyMatrix4(spider.head.matrixWorld), quat: spider.head.getWorldQuaternion(quat)}, (p, f) => caught(p, player.mode === 'air' && player.leaping, tape.bite(f)), () => { game.scared = 2.6; if (!game.lesson) learn('fly'); if ((!game.spooked++ || skills.novice) && !game.lesson) hint(`Running scares ${texts.prey[1]}. ` + (coarse ? 'Push gently' : 'Hold Shift to creep closer')) })
    const guide = playing && net?.guide; if (guide?.alive && guide.trip >= 1 && hunt.nearest > .1) hunt = {near: guide, nearest: guide.pos.distanceTo(player.pos)} // the arrow, the hint and the view all mean this one
    if (playing) { coach(real, hunt.nearest); onward(real, guide); below(real); lead(real, hunt); if (!game.over) chat(real, hunt.nearest) }
    swatter.update(dt, player.pos, player.vel, player.mode === 'ground', swat, sight); cook?.update(dt)
    silk.follow(player, spinner.copy(spider.spinneret).applyMatrix4(spider.tail.matrixWorld), tmp.set(0, -2.6, 11).applyMatrix4(spider.root.matrixWorld))
    strands.length = 0
    if (playing) silkSounds(real)
    if (strung) strands.push(strung)
    if (net) strands.push(...net.lines)
    silk.lines(strands)
    silk.update(dt, clock); crumbs.update(dt); tufts.update(dt)
    nerve(net && playing ? net.nerve : null)
  }
  if (ordered) develop()
  hairScreen.value.set(...lens.size()) // first, since it may give the camera another shape
  cam.frame(dt, real, seen()); net?.afterFrame(real); arc?.(real, player, game.screen === 'play'); lab(real, player, playing && !game.over && game.tips && !(coarse && skills.novice))
  if (cam.first > .002) {
    // The retinas wander, then settle on the nearest fly in view.
    gazeTo.set(Math.sin(clock * 1.3) * .22, Math.sin(clock * 2.1) * .07); if (hunt.near) { tmp.copy(hunt.near.pos).applyMatrix4(camera.matrixWorldInverse); if (tmp.z < 0) { const x = Math.atan(tmp.x / -tmp.z), y = Math.atan(tmp.y / -tmp.z); if (Math.abs(x) < .45 && Math.abs(y) < .35 && clock % 5 > 1.2) gazeTo.set(x, y) } }
    gaze.lerp(gazeTo, 1 - Math.exp(-real * 7))
    movers.forEach(m => { m.z *= Math.exp(-real * 5) })
    let k = 0; for (const f of flies.flies) if (k < 7 && f.alive && f.trip < 1) { tmp.copy(f.pos).project(camera); if (tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1) movers[k++].set(tmp.x / 2 + .5, tmp.y / 2 + .5, 1) }
    if (swatter.phase !== 'away') { tmp.copy(swatter.at).project(camera); if (tmp.z < 1) movers[7].set(tmp.x / 2 + .5, tmp.y / 2 + .5, 3) }
  }
  // The close shadow map follows the action.
  tmp.copy(player.pos); if (swatter && swatter.phase !== 'away') tmp.lerp(swatter.at, .3)
  daylight.follow(tmp, playing || game.screen === 'over' ? .13 : .055)
  dust.time.value = clock; dust.open.value = field.settled.value; dust.map.value = sun.shadow.map?.texture; dust.matrix.value.copy(sun.shadow.matrix)
  // From straight behind only the two rear eyes show, and they are small.
  tmp.subVectors(camera.position, player.pos).normalize(); eyesight.update(tmp.dot(player.forward) > -.35, coarse && game.screen === 'play' ? 3 : 1)
  shadeGround(); interfaceMarks(hunt.near); audio.update({fly: hunt.nearest, level: playing ? clamp(game.combo / 5 + (player.charging ? .3 : 0), .15, 1) : 0})
  profile.update(camera, player)
  journey?.step(real)
  expose(real, playing)
}
// The photo for My spider: the same light and lens, many times over with the lens a hair to the side, until it is smooth.
function develop() {
  const {resolve, reject} = ordered; ordered = null
  try {
    resolve(lens.still(...PRINT, (w, h) => {
      hairScreen.value.set(w, h); const sharp = cam.still(seen()), exposure = adapt(0)
      for (let i = 0; i < 24; i++) { close.shadow.radius = turn.value = (turn.value + 1) % 32; lens.render({time: clock, ...sharp, exposure, animal: spider, mist: field.settled.value}) }
    }))
  } catch (e) { reject(e) }
}
function expose(real, playing) {
  const speed = player.leaping ? 0 : clamp((player.vel.length() - .7) * .9, 0, 1)
  close.shadow.radius = turn.value = (turn.value + 1) % 32
  const below=smoothstep(-player.pos.y,.08,.57)
  double?.own(game.screen === 'play' && !player.squash && wardrobe.still, wardrobe.appearance)
  lens.render({time: clock, near: cam.near, far: cam.far, aperture: cam.open, fade: Math.max(cam.dusk || 0, 1 - smoothstep(cam.dawn = Math.min(1, (cam.dawn || 0) + real / 1.1), 0, 1)), speed: playing ? speed : 0, exposure: T.MathUtils.lerp(adapt(real),journey?.exposure()??1,below), grey: cam.grey, eyes: smoothstep(cam.first || 0, .35, .95), gaze, movers, animal: spider, mist: field.settled.value*(1-.96*below)})
}
const EXPOSURE = Number(query.get('ev')) || REMIX.light.exposure
// Eyes open up in the shade, more under a roof, and most on the dark wood under the table.
const SHADE = 2.5, ROOF = 3.8, HANG = 9; let iris = 1
function adapt(real) {
  ray.origin.copy(player.pos).addScaledVector(player.up, .003); ray.direction.copy(world.sunDir); const shade = world.bvh.raycastFirst(ray, T.DoubleSide) ? 1 : 0
  ray.direction.copy(UP); const roof = shade && world.bvh.raycastFirst(ray, T.DoubleSide), open = roof && hanging(player) ? HANG : roof && roof.distance < .2 ? ROOF : shade ? SHADE : 1
  iris = damp(iris, open, shade ? 1.6 : 3, real); return EXPOSURE * iris
}
// A graphics reset wipes every picture on the card. The game waits, then takes them again and fades back in.
let room = null, tornDown = false, sharpenTimer = 0, breaks = null
const lifecycle = createLifecycle({
  onFrame: loop,
  onHide: leaving,
  onDispose: disposeAll
})
const frame = () => lifecycle.disposed ? Promise.resolve() : new Promise(r => requestAnimationFrame(r))
const steady = async () => { while (lifecycle.lost && !lifecycle.disposed) await frame() } // nothing may be drawn before the pictures are back
function survive(canvas) {
  lifecycle.watchContext(canvas, {
    restore: () => world?.send?.(),
    onRestored() {
      cam.dawn = game.still = 0; eyesight?.forget(); lens.forget(); room?.picture() // picture last: if it fails, the round still goes on
    },
    onStuck: stuck
  })
}
function disposeAll() {
  if (tornDown) return
  tornDown = true
  clearTimeout(cardTimer); cardTimer = 0; cards.length = 0
  clearTimeout(sharpenTimer); sharpenTimer = 0
  clearHudTimers()
  removeEventListener('resize', onResize)
  leaving()
  try { cook?.dispose() } catch {}
  journey?.dispose()
  lifecycle.dispose()
  if (net) { try { net.leave() } catch {} net = null }
  try { hands.dispose() } catch {}
  try { together.dispose() } catch {}
  visit.dispose()
  nest.dispose()
  keepsakes.dispose()
  try { profile.dispose() } catch {}
  try { training.dispose() } catch {}
  try { wait.dispose() } catch {}
  try { room?.dispose() } catch {}
  room = null
  try { eyesight?.dispose() } catch {}
  eyesight = null
  try { sky?.dispose() } catch {}
  sky = null
  try { world?.dispose?.() } catch {}
  try { coming?.dispose?.() } catch {}
  try { ground?.geometry?.dispose?.() } catch {}
  ground = null
  try { lens?.dispose() } catch {}
  try { audio.dispose() } catch {}
  try { disposeScene(scene) } catch {}
  releaseRenderer(lens?.renderer)
}
// One bad frame must not end the game: the next is asked for first. Half a second of nothing else is told to the player.
let faults = 0, awake = false // the spider can be drawn
function loop(ms) {
  if (window.__manual || lifecycle.lost || lifecycle.disposed || faults > 30) return
  try {
    if (game.screen === 'loading') wait.step(Math.min(.1, ms / 1000))
    if (!awake) return
    visit.frame(ms); breaks?.frame(ms)
    dawn?.step(Math.min(.05, ms / 1000), wait.all); tick(Math.min(.05, ms / 1000)); faults = 0
    if (dawn?.done && (game.screen === 'play' || game.screen === 'menu')) lens.adapt(ms)
  } catch (e) { console.error(e); if (++faults > 30) stuck('Something went wrong in the kitchen.') }
}
function stuck(why) {
  if (wait.failed || lifecycle.disposed) return
  if (game.screen !== 'over') { report(); if (!net && game.score > store.get()) store.set(game.score) }
  wait.fail(); $('#go').classList.add('up')
  menu('over', 'Stuck', 'still', why + ' Your best score is safe.', 'Load again')
}

let dawn = null
const mark = step => performance.mark?.('boot: ' + step) // for tools/start-time.mjs
async function start() {
  lens = createLens($('#world'), scene, camera, sun); survive($('#world'))
  // Loading alone takes minutes there, so it is said right away.
  soft = software(lens.renderer.getContext()); if (soft && !TEST) flow($('#menu'), () => { document.body.classList.add('soft'); swap($('#story'), SOFT) })
  lifecycle.scheduleFrame()
  const {renderer} = lens, level = await loadLevel(), total = files(LOOK).reduce((sum, f) => sum + __SIZES__[f], 0)
  if (lifecycle.disposed) return
  // First the spider, alone, on a level bit of nothing.
  ground = levelGround()
  world = {bvh: ground, sunDir: new V(...level.sun).normalize()}
  daylight.rise(world.sunDir, level.sunEnergy, LOOK); const stage = createStage(scene, START.at); scene.add(...lights)
  coming = loadWorld(level, renderer, n => { wait.bytes = Math.min(1, n / total) }, late => { wait.late = late }, able ? clothShape : null)
  const towel = able ? createTowel() : null; let cloth = null
  // Its weave follows once the kitchen's own pictures are in. Until then, or without it, it is plain cotton.
  const woven = coming.looks.then(() => towel?.fetch()).then(put => { cloth = put }); woven.catch(() => {})
  const others = able ? import('./net/join.js').catch(() => null) : null // if it does not come, enter() asks again and says so
  room = createRoom(renderer, scene, sun)
  // Everybody down on the street has the same fur in another colour, so it is grown only once.
  const fur = [], density = Number(query.get('fur')) || (coarse ? .45 : 1) * REMIX.spider.fur, twin = () => alike(fur, () => createSpider({density}))
  spider = twin(); gear.value = spider.gear; scene.add(spider.root); wardrobe = createWardrobe(spider); eyesight = createMirror(renderer, scene, spider, sun)
  player = createPlayer(world.bvh, events); player.reset(); tape = createTape(player); view = createView(world.bvh); dust = createDust(scene); dawn = createDawn(scene, sun, stage)
  spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.whole(); spider.plant(player.surface)
  const up = lens.warm(scene).then(() => { if (!lifecycle.disposed) { awake = true; mark('spider') } }); up.catch(() => {})

  // Then the kitchen, built out of sight. Its shapes come first, put together while the driver is still busy with the spider. While the pictures are on their way, all shaders are built
  // and everything is drawn once where nobody sees it. Everyone else in the kitchen waits outside until their own shaders are ready.
  const shape = await coming.shape; if (lifecycle.disposed || !shape) return
  world = {...world, ...shape}; wait.jobs.read = 1; mark('shapes')
  const bvh = world.bvh, scenery = [world.scene, ...lights], here = new Set(scene.children)
  // The swatter, the others and whatever a leap or a bite leaves behind are not there to be seen yet. Their shaders come
  // right behind the menu, so that nobody waits for them there. Until then they stay out of the scene.
  const joining = await others, few = coarse ? await import('./net/fused.js').catch(() => null) : null; if (lifecycle.disposed) return
  const parts = {flies: createFlies(scene, bvh)}; if (towel) scene.add(towel)
  const soon = new Set(scene.children); Object.assign(parts, {remains: createRemains(scene), silk: createSilk(scene), swatter: createSwatter(scene, bvh), crumbs: createCrumbs(scene), tufts: createTufts(scene), arc: createArc(scene)}); joining?.first(scene, bvh, coarse)
  const stand = few?.stand(spider); if (stand) { scene.add(stand.group); camera.layers.enable(few.LAYER) }
  const late = scene.children.filter(o => !soon.has(o)); scene.remove(...late)
  const guests = scene.children.filter(o => !here.has(o)), shown = guests.filter(o => o.visible); for (const o of guests) o.visible = false
  const looks = coming.looks.then(async l => {
    if (lifecycle.disposed) return
    Object.assign(world, l); await steady(); if (lifecycle.disposed) return
    let since = performance.now()
    await l.send(async () => { if (lifecycle.disposed) return; if (performance.now() - since > 4) { await frame(); since = performance.now() } }, n => { wait.jobs.sent = n })
  }); looks.catch(() => {})
  // Compiling needs the meshes and lights. Only the first draw needs the finished sky.
  const pause = async () => { await frame(); await steady() }, drawn = roots => { const list = []; for (const r of roots) r.traverse(o => { if (o.isMesh || o.isLine || o.isPoints) list.push(o) }); return list }
  world.scene.visible = false; scene.add(world.scene)
  await up; await steady(); if (lifecycle.disposed) return
  await lens.warm(scene, n => { wait.jobs.shaders = n }, pause)
  // The sky draws itself with a shader of its own. Asked for any earlier it would stand in line behind all of the kitchen's, and everything with it.
  const panorama = await coming.sky; await steady(); if (lifecycle.disposed) return
  sky = panorama; await sky.fill()
  if (lifecycle.disposed) return
  await steady(); if (lifecycle.disposed) return; mark('shaders')
  const kitchen = drawn([world.scene]), company = drawn(guests), all = kitchen.length + company.length; let done = 0; const tell = () => { wait.jobs.tried = ++done / all }
  await lens.rehearse(kitchen, lights, sky.texture, pause, {tell}); if (lifecycle.disposed) return
  await lens.rehearse(company, lights, sky.texture, pause, {tell, shadows: true}); if (lifecycle.disposed) return
  mark('drawn'); await looks; mark('pictures'); const early = cloth; await early?.(renderer, pause); await steady(); if (lifecycle.disposed) return
  mark('cloth'); await dawn.close(); mark('dusk'); await steady(); if (lifecycle.disposed) return
  for (const o of shown) o.visible = true
  world.scene.visible = true; world.show(scene); const dark = room; room = createRoom(renderer, scene, sun, undefined, scenery); dark.dispose(); eyesight.forget()
  player = createPlayer(bvh, events); player.reset(); tape = createTape(player); view = createView(bvh); ({remains, silk, flies, swatter, crumbs, tufts, arc} = parts); flies.reset(START.at)
  strand = createReturnLine({player, skills, button: $('#weave'), toast, sound: (name, ...a) => audio.play(name, ...a), hint: (text, ms) => hint(text, ms), touch: coarse})
  ground?.geometry?.dispose?.(); ground = null
  await together.open(); if (lifecycle.disposed) return
  if(able) journey=createJourney({pause,calm:hurried=>breaks?.before(15_000,hurried),nerve,struckFrom,towel,lamps,twin,say:showHint,kitchen:world.scene,daylight,scene,camera,player,bvh,net,cam,lens,spider,swatter:parts.swatter,shoes:()=>cook?.shoes,game,toast,hint,coarse,input,wardrobe,audio,learn,earn,shadeGround,eyesight,
    clear(){
      if(tape.enough)shelve(false)
      strand.clear();silk.clear();shut();clearTimeout(cardTimer);cardTimer=cards.length=0;game.prey=null;game.film=1;game.combo=0
      marks(null,player,false,false);nerve(null);lab(0,player,false);hint('')
    },
    resume(look){cam.blend=0;cam.fov=camera.fov;cam.aim.subVectors(look,player.pos);view.reset()}})
  dawn.open(); mark('menu'); setScreen('menu'); wait.done(); together.draw(); profile.refresh(); $('#dailyHint').disabled = $('#nestShortcut').disabled = $('#mySpider').disabled = $('#skills').disabled = $('#collection').disabled = tips.disabled = false
  if (pet.name) game.cheer = 2.2
  morning()
  const behind = lens.warm(compileView(drawn(late)), () => {}, pause).catch(e => console.info('Some shaders come later:', e.message)).then(() => {
    if (lifecycle.disposed) return
    scene.add(...late); return lens.rehearse(drawn(late), lights, sky.texture, pause, {shadows: true})
  }).catch(e => { if (!lifecycle.disposed) console.info('Some shaders come later:', e.message) })
  behind.then(() => { mark('others'); if (!lifecycle.disposed) double = stand })
  if (!early) behind.then(() => woven).then(() => { if (!lifecycle.disposed) return cloth?.(renderer, pause, true) }).catch(e => { if (!lifecycle.disposed) console.info('The towel stays plain:', e.message) })
  // Sharper pictures slide in one by one, slower while somebody plays. A computer that hardly keeps up gets them in the breaks, see breaks.js.
  const rest = ms => new Promise(r => { if (lifecycle.disposed) return r(); sharpenTimer = setTimeout(() => { sharpenTimer = 0; r() }, ms) })
  const begun = async () => { while (LIGHT_MENU && game.screen !== 'play' && !lifecycle.disposed) await rest(250) }
  breaks = createBreaks({rest, playing: () => game.screen === 'play', gone: () => lifecycle.disposed})
  rest(1500).then(begun).then(() => breaks.before(45_000)).then(() => { if (!lifecycle.disposed) return world.sharpen(async () => { await rest(game.screen !== 'play' ? 30 : breaks.strained ? 900 : 120); if (!lifecycle.disposed) await frame() }) }).catch(e => { if (!lifecycle.disposed) console.info('It stays a little softer:', e.message) })
  // Last of all, once a round runs, so that nothing on the way to the menu waits for them.
  behind.then(() => rest(2500)).then(begun).then(() => breaks.before(60_000)).then(() => lifecycle.disposed ? null : import('./cook/index.js')).then(m => {
    if (!m || lifecycle.disposed) return
    cook = m.createCook({scene, room: world.scene, renderer: lens.renderer, swatter: parts.swatter, lean: () => PHONE || breaks.strained}); if (TEST) window.cook = cook
    return cook.ready
  }).catch(e => { if (!lifecycle.disposed) console.info('Nobody is at breakfast:', e.message) })
  // And only then the way down. A phone waits until somebody comes near the towel: it has neither the memory nor the time to spare.
  .then(() => PHONE ? null : breaks.before(180_000)).then(() => { if (!lifecycle.disposed && !PHONE) return journey?.prepare() })
  if (TEST) Object.assign(window, {journey,caught,net, sight, view, double: () => double, orbit, audio, game, strand, player, cam, camera, lens, scene, swatter, flies, spider, silk, tick, input, keys: hands.keys, leap, learn, page, openNotes, NOTES, begin, T, world, sun, close, wardrobe, lifecycle, disposeAll})
  if (TEST) window.setClock = v => { clock = v; wasStep = 0 }
  if (TEST) window.shot = (p, l, fov = 60, focus = .1, ev = EXPOSURE, ap = 1) => { window.__manual = 1; camera.position.set(...p); camera.up.set(0, 1, 0); camera.lookAt(...l); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); lens.render({time: 1, near: focus - .005, far: focus + .005, aperture: ap, exposure: ev}) }
}
start().catch(e => {
  if (lifecycle.disposed) return
  console.error(e); wait.fail(); $('#play').onclick = () => location.reload()
  flow($('#menu'), () => { swap($('#label'), 'Try again'); swap($('#story'), 'The game couldn’t load all its scenes. Check your connection and WebGL 2 support, then try again.') })
})

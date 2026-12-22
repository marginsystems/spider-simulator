import './style.css'
import * as T from 'three'
import {createLens} from './lens.js'
import {loadLevel, loadWorld} from './world.js'
import {createStage, createDawn, levelGround} from './stage.js'
import {createSpider, RIDE} from './spider.js'
import {createPlayer, ballistics, START, G} from './player.js'
import {createSilk} from './silk.js'
import {createFlies} from './flies.js'
import {createSwatter} from './swatter.js'
import {createAudio} from './audio.js'
import {screen as hairScreen, castSize, turn} from './hair.js'
import {cutaway, blockers, field, CLOSE} from './light.js'
import {createView} from './view.js'
import {createRemains} from './crushed.js'
import {createRoom} from './room.js'
import {createMirror, mirror} from './mirror.js'
import {NOTES, JUMPS, found, find} from './notes.js'
import {createOrbit} from './orbit.js'

const $ = s => document.querySelector(s), V = T.Vector3, {clamp, lerp, smoothstep, damp} = T.MathUtils
const query = new URLSearchParams(location.search), TEST = import.meta.env.DEV && query.has('test'), coarse = matchMedia('(pointer:coarse)').matches
if (TEST) { window.errs = []; for (const k of ['error', 'warn']) { const f = console[k]; console[k] = (...a) => { errs.push(a.map(String).join(' ').slice(0, 1500)); f(...a) } } }
const ROUND = 75, scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 1, .0035, 14)
const audio = createAudio(), orbit = createOrbit()
const sun = new T.DirectionalLight(0xffffff, 1), close = new T.DirectionalLight(0x000000, 1)
let eyesight, lens, world, spider, player, silk, flies, swatter, view, remains, net = null // net: only at a shared table, see src/net

// ---------------------------------------------------------------- interface
const places = new Map()
// The old words leave upward while the new ones spring in, so no text is ever replaced between two frames.
function swap(el, text) {
  if (el.textContent === text) return
  const spot = places.get(el) || el, room = el.closest('#menu,#notes')
  if (el.textContent.trim() && el.offsetParent && (!room || getComputedStyle(room).opacity > .1)) {
    const old = document.createElement('div'), look = getComputedStyle(el); old.textContent = el.textContent; old.className = 'gone'; old.setAttribute('aria-hidden', 'true')
    for (const k of ['font', 'letterSpacing', 'color', 'textShadow', 'textWrap', 'whiteSpace', 'textAlign']) old.style[k] = look[k]
    Object.assign(old.style, {left: spot.offsetLeft + 'px', top: spot.offsetTop + 'px', width: Math.ceil(spot.offsetWidth) + 1 + 'px'}); el.offsetParent.append(old); setTimeout(() => old.remove(), 200)
  }
  const button = el.closest('button'), wide = button?.offsetWidth
  button?.stretch?.cancel(); el.textContent = text // from wherever the last change had got to
  if (wide && button.offsetWidth !== wide) button.stretch = button.animate([{width: wide + 'px'}, {width: button.offsetWidth + 'px'}], {duration: 520, easing: SPRING}) // a button is always as wide as its words
  el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap')
}
// Whatever moves because something above it grew or shrank glides to its new place.
const SPRING = 'linear(0,.009,.035 2.1%,.141 4.4%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1)'
function flow(box, change) {
  const kids = [...box.children], top = e => e.offsetTop, size = box.offsetHeight, middle = innerWidth > innerHeight, was = kids.map(e => e.offsetParent ? top(e) : null)
  for (const e of box.querySelectorAll('[id]')) places.set(e, {offsetLeft: e.offsetLeft, offsetTop: e.offsetTop, offsetWidth: e.offsetWidth})
  change(); places.clear(); const grew = box.offsetHeight - size, shift = middle ? grew / 2 : grew
  for (const e of box.querySelectorAll('.gone')) e.style.top = parseFloat(e.style.top) + shift + 'px' // the box itself moved
  kids.forEach((e, i) => { if (was[i] === null || !e.offsetParent) return; const d = was[i] - top(e) + shift; if (Math.abs(d) > 1) e.animate([{translate: `0 ${d}px`}, {translate: '0 0'}], {duration: 620, easing: SPRING}) })
}
function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') }
let toastTimer, hintTimer
function toast(text, bad = false, ms = 1100) { const t = $('#toast'); t.textContent = text; t.classList.toggle('low', $('#card').classList.contains('on')); t.classList.toggle('bad', bad); t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms) }
// One line at a time: the old one leaves before the next comes in. `ms` = 0 keeps it until something else is said.
let said = ''
function hint(text, ms = 5200) {
  const h = $('#hint'), was = h.classList.contains('on'); if (text === said && was) return
  said = text; clearTimeout(hintTimer); h.classList.remove('on'); if (!text) return
  hintTimer = setTimeout(() => { h.textContent = text; h.classList.add('on'); if (ms) hintTimer = setTimeout(() => { said = ''; h.classList.remove('on') }, ms) }, was ? 220 : 0)
}
function floater(p, text) { const v = p.clone().project(camera), b = document.createElement('b'); b.textContent = text; b.style.left = clamp(v.x * 50 + 50, 6, 92) + '%'; b.style.top = clamp(50 - v.y * 50, 12, 84) + '%'; $('#floaters').append(b); b.onanimationend = () => b.remove() }
const store = {get() { try { return Number(localStorage.getItem('spider-best')) || 0 } catch { return this.v || 0 } }, set(v) { this.v = v; try { localStorage.setItem('spider-best', v) } catch {} }}

// ---------------------------------------------------------------- state
const game = {screen: 'loading', time: ROUND, score: 0, combo: 0, comboTime: 0, best: 0, caught: 0, topCombo: 0, idle: 0, onTable: 0, attack: 0, over: 0, reason: '', shake: 0, slow: 1, grey: 0, elapsed: 0, spooked: 0, tick: 0, film: 1}
const cam = {yaw: 0, pitch: .24, dist: .1, pos: new V(), look: new V(), fov: 58, free: 0, near: .05, far: .06, open: 1, blend: 0, hold: 0, held: new T.Vector2()}
game.nest = new V(); Object.assign(game, {jumps: 0, calm: 0, told: 0, falls: 0, look: 0, seen: 0, walked: 0, longest: 0, fresh: 0, note: 0, labTime: 0})
const watch = new T.Vector2(), watchTo = new T.Vector2(), gaze = new T.Vector2(), gazeTo = new T.Vector2(), movers = Array.from({length: 8}, () => new T.Vector3())
const keys = new Set(), stick = new T.Vector2(), input = new T.Vector2()
let clock = 0, last = 0, wasStep = 0
const tmp = new V(), tmp2 = new V(), spin = new V(), at = new V()

function setScreen(name) { if (name !== game.screen && game.screen !== 'loading') { orbit.home(); cam.settle = 0 } game.screen = name; document.body.dataset.screen = name; $('#hud').inert = name !== 'play'; $('#menu').inert = name === 'play' || name === 'notes'; $('#notes').inert = name !== 'notes' }
function begin() {
  if (wait.failed) { location.reload(); return }
  if (!flies || game.screen === 'play') return
  if (game.screen === 'pause') { setScreen('play'); lock(); return }
  player.reset(); flies.reset(); swatter.reset(); silk.clear(); silk.hide(0); silk.hide(1); spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.plant(player.surface)
  Object.assign(game, {time: ROUND, score: 0, combo: 0, comboTime: 0, caught: 0, topCombo: 0, idle: 0, onTable: 0, attack: 0, over: 0, slow: 1, grey: 0, shake: 0, elapsed: 0, spooked: 0, tick: 0, film: 1, calm: 0, told: 0, falls: 0, had: found().size, look: 0, seen: 0, walked: 0, longest: 0, fresh: 0, sent: false, reason: ''}); view.reset(); cam.hold = cam.drift = 0; game.nest.copy(player.pos)
  cam.yaw = Math.atan2(-START.look.x, -START.look.z); cam.pitch = .2; $('#points').textContent = '0'; $('#combo').classList.remove('on'); $('#clock').classList.remove('late')
  setScreen('play'); lock(); audio.play('go')
  hint(''); game.lesson = lessons.done() ? 0 : 1e-6; game.stage = 0
}
function restart() { if (game.screen !== 'pause') return; setScreen('menu'); begin() }
// The first round teaches. One thing at a time, said when it is needed. The clock waits for the first catch, for 40 seconds at most.
const lessons = {done() { try { return this.v || localStorage.getItem('spider-taught') === '1' } catch { return this.v } }, pass() { this.v = true; try { localStorage.setItem('spider-taught', '1') } catch {} }}
function coach(real, nearest) {
  if (!game.lesson || game.over) return
  game.lesson += real
  if (game.caught) { game.lesson = 0; lessons.pass(); hint('Got it! More, before the alarm rings', 4200); return }
  if (player.charging) game.stage = 3
  else if (player.mode === 'ground') game.stage = game.walked < .05 ? 0 : nearest < (game.stage === 2 ? .15 : .11) ? 2 : 1
  else return
  game.scared = Math.max(0, (game.scared || 0) - real)
  if (game.scared && game.stage < 3 && game.stage) hint(coarse ? 'It heard you. Push gently' : 'It heard you run. Hold Shift to creep', 0)
  else hint([coarse ? 'Left thumb crawls, right thumb looks' : 'WASD to crawl, mouse to look', 'Follow the small arrow to a fly', coarse ? 'Close enough. Hold Pounce to crouch' : 'Close enough. Hold Space to crouch', player.prey ? 'Locked on. Let go!' : 'Turn until it locks on a fly'][game.stage], 0)
}
function pause() { if (game.screen !== 'play' || game.over) return; menu('pause', 'Holding', 'still', 'Spiders are very good at this.', 'Keep going') }
function menu(kind, a, b, text, label, results) {
  setScreen(kind); keys.clear(); game.look = 0; count(); stick.set(0, 0); player?.calm(); document.exitPointerLock?.()
  $('#menu').classList.add('round')
  flow($('#menu'), () => {
    swap($('#titleA'), a); swap($('#titleB'), b); swap($('#story'), text); swap($('#label'), label)
    $('#again').hidden = kind !== 'pause'
    const r = $('#results'); r.classList.toggle('show', !!results)
    if (results) r.innerHTML = results.map(([k, v], i) => `<div style="--i:${i}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')
  })
}
function finish(reason) {
  if (game.over) return
  game.over = 1e-6; game.reason = reason; hint(''); player.calm()
}
// On Open Web Arcade the best round goes on the leaderboard. Anywhere else this does nothing.
const report = checkpoint => { if (game.score && !net) window.OWA?.score?.(game.score, checkpoint ? {unit: 'pts', checkpoint} : {unit: 'pts'}) }
function results() {
  report()
  const top = !net && game.score > store.get(); if (top) store.set(game.score)
  const swat = game.reason === 'swat'
  menu('over', swat ? 'Swatted' : 'Good', swat ? 'flat' : 'morning', swat ? 'Jump clear when the red mark appears, or get under something.' : 'The alarm rang and the giants are awake.', 'Go again',
    [[top ? 'New best' : 'Score', game.score.toLocaleString('en')], ...(top || !store.get() ? [] : [['Best', store.get().toLocaleString('en')]]), ['Flies', game.caught], ...(found().size > game.had ? [['New facts', found().size - game.had]] : []), ['Longest', (game.longest * 100).toFixed(1) + ' cm']])
  if (game.fresh) { game.note = NOTES.indexOf(game.fresh); bump($('#have')) }
}
function caught(p, air = player.mode === 'air' && player.leaping) {
  game.combo = Math.min(8, game.combo + 1); game.comboTime = 8; game.topCombo = Math.max(game.topCombo, game.combo); game.caught++
  const points = 100 * game.combo * (air ? 2 : 1); game.score += points; game.time = Math.min(ROUND, game.time + 3)
  $('#points').textContent = game.score.toLocaleString('en'); bump($('#points')); $('#combo').textContent = '×' + game.combo; $('#combo').classList.toggle('on', game.combo > 1); if (game.combo > 1) bump($('#combo'))
  floater(p, '+' + points); audio.play('snap', game.combo); if (air) learn('ruler'); game.slow = air ? .2 : .7
  const far = Math.hypot(p.x - player.launch.x, p.z - player.launch.z)
  const record = air && far > Math.max(.05, game.longest + .001); if (air) game.longest = Math.max(game.longest, far)
  if (record) toast(`Longest yet: ${(far * 100).toFixed(1)} cm`); else if (game.combo === 5) toast('Feast')
  if (game.caught === 8) learn('many')
}

// ---------------------------------------------------------------- learning
const MM = 1000, count = () => { $('#have').textContent = found().size + '/' + NOTES.length }
const cards = []; let cardTimer = 0
function learn(id) {
  const n = find(id); if (!n) return
  game.fresh = n; count(); cards.push(n); if (!cardTimer) nextCard()
}
// One card at a time: the old one leaves before the next comes in.
function nextCard() {
  const c = $('#card'), was = c.classList.contains('on'); c.classList.remove('on'); cardTimer = 0
  if (was) { cardTimer = setTimeout(nextCard, 450); return }
  if (game.screen !== 'play') cards.length = 0 // it is in the notebook anyway
  if (cards.length && innerWidth < innerHeight && ($('#toast').classList.contains('on') || $('#hint').classList.contains('on'))) { cardTimer = setTimeout(nextCard, 300); return } // on a tall screen they share one spot
  const n = cards.shift(); if (!n) return
  $('#cardFigure').textContent = n.figure; $('#cardTitle').textContent = n.title; $('#cardText').textContent = n.text
  game.calm = 0; c.classList.add('on'); audio.play('note'); cardTimer = setTimeout(nextCard, 8000)
}
// Now and then, when nothing is going on, one turns up by itself. Who has them all sees an old one again, once a round.
const again = new Set()
function chat(dt, nearest) {
  if (game.lesson || cardTimer || swatter.phase !== 'away' || player.mode !== 'ground' || player.charging || nearest < .07 || game.time < 12) return
  if ((game.calm += dt) < (game.told ? 22 : 9)) return
  const fresh = NOTES.filter(n => n.quiet && !found().has(n.id)); game.calm = 0
  if (fresh.length) { game.told++; learn(fresh[Math.floor(Math.random() * fresh.length)].id); return }
  if (game.told) return
  const old = NOTES.filter(n => found().has(n.id) && !again.has(n.id)); if (!old.length) { again.clear(); return }
  const n = old[Math.floor(Math.random() * old.length)]; game.told++; again.add(n.id); cards.push(n); nextCard()
}
function openNotes() { if (game.screen === 'play' || game.screen === 'loading') return; game.from = game.screen; setScreen('notes'); page(game.note) }
function closeNotes() { setScreen(game.from === 'pause' ? 'pause' : game.from || 'menu') }
function page(i) {
  orbit.home(); cam.settle = cam.side = 0; game.note = i = (i + NOTES.length) % NOTES.length; const n = NOTES[i], open = found().has(n.id)
  flow($('#notes'), () => { swap($('#page'), `Field note ${i + 1} of ${NOTES.length}`); swap($('#figure'), open ? n.figure : ''); swap($('#fact'), open ? n.title : 'Still to find'); swap($('#words'), open ? n.text : n.how); swap($('#source'), open ? n.source : ''); $('#notes').classList.toggle('locked', !open) })
  ;[...$('#marks').children].forEach((b, k) => { b.classList.toggle('now', k === i); b.classList.toggle('have', found().has(NOTES[k].id)); b.setAttribute('aria-selected', k === i) })
}
NOTES.forEach((n, i) => { const b = document.createElement('button'); b.setAttribute('role', 'tab'); b.setAttribute('aria-label', 'Note ' + (i + 1)); b.append(document.createElement('i')); b.onclick = () => page(i); $('#marks').append(b) })
$('#open').onclick = openNotes; $('#again').onclick = restart; $('#back').onclick = closeNotes; $('#prev').onclick = () => page(game.note - 1); $('#next').onclick = () => page(game.note + 1)
count(); document.body.classList.toggle('arcade', !!window.OWA)
// The arcade's frame opens no new windows by itself: the page around it does it for the game.
if (window.OWA?.open) $('#maker').onclick = e => { e.preventDefault(); OWA.open($('#maker').href) }; else if (window.OWA) $('#maker').removeAttribute('href')
// The launch, live: the same numbers the physics is about to use.
function lab(real) {
  const el = $('#lab'), playing = game.screen === 'play' && !game.over, live = playing && (player.charging || player.leaping)
  game.labTime = live ? 1.8 : Math.max(0, game.labTime - real); const on = playing && game.labTime > 0
  if (on !== game.labOn) { game.labOn = on; el.classList.toggle('on', on) }
  if (!live) { game.aimed = false; if (on) swap($('#labTitle'), 'Landed'); return }
  if (!game.aimed) { game.aimed = true; swap($('#why'), JUMPS[game.jumps++ % JUMPS.length]) }
  const v = player.leap.length(), a = player.leaping ? player.angle : Math.asin(clamp(player.leap.y / Math.max(v, 1e-4), -1, 1)), from = player.leaping ? player.launch : player.pos, gap = Math.hypot(player.aim.x - from.x, player.aim.z - from.z)
  swap($('#labTitle'), player.leaping ? `Slowed ${Math.round(1 / FILM)} times` : player.prey ? 'Locked on' : 'Aiming')
  $('#gap').textContent = `${(gap * 100).toFixed(1)} cm`; $('#speed').textContent = `${v.toFixed(2)} m/s`; $('#angle').textContent = `${Math.round(a * 180 / Math.PI)}°`
  $('#air').textContent = `${Math.round((player.mode === 'air' ? Math.min(player.airTime, player.flight) : player.flight) * MM)} ms`
  const c = Math.cos(a); $('#path').textContent = c > .2 ? `y = ${Math.tan(a).toFixed(2)}x − ${(G / (2 * v * v * c * c)).toFixed(1)}x²` : ''
}

// ---------------------------------------------------------------- input
const lock = () => { if (!coarse && !TEST) try { $('#world').requestPointerLock?.()?.catch?.(() => {}) } catch {} }
function leap(down) {
  $('#leap').classList.toggle('down', down)
  if (game.screen !== 'play' || game.over) return
  if (down) { player.press(); if (!game.lesson) hint('') } else player.release()
}
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && (game.screen === 'play' || !document.activeElement?.matches('button'))) e.preventDefault()
  if (e.repeat) return
  keys.add(e.code)
  if (e.code === 'KeyM') sound()
  else if (game.screen === 'notes') { if (e.code === 'ArrowLeft') page(game.note - 1); else if (e.code === 'ArrowRight') page(game.note + 1); else if (e.code === 'Escape') closeNotes() }
  else if (game.screen === 'play') { if (e.code === 'Space') leap(true); else if (e.code === 'KeyE') game.look = 1; else if (e.code === 'Escape' || e.code === 'KeyP') pause() }
  else if (game.screen === 'pause' && e.code === 'KeyR') restart()
  else if ((game.screen === 'menu' || game.screen === 'loading') && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) orbit.push(e.code === 'ArrowLeft' ? -2.4 : 2.4)
  else if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR' && game.screen === 'over') && !$('#play').disabled && document.activeElement !== $('#play') && !document.activeElement?.matches('#sound,#open,#again')) begin()
})
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') leap(false); if (e.code === 'KeyE') game.look = 0 })
{ const b = $('#eyes'), hold = on => { b.classList.toggle('down', on); game.look = on ? 1 : 0 }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); hold(true) }); b.addEventListener('lostpointercapture', () => hold(false)) }
addEventListener('resize', () => { game.still = 0 })
addEventListener('blur', () => { keys.clear(); game.look = 0; pause() })
document.addEventListener('visibilitychange', () => { if (document.hidden) { keys.clear(); game.look = 0; pause() } }) // a phone does not always say blur
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && game.screen === 'play' && !coarse && !TEST) pause() })
function look(dx, dy, k) { cam.yaw -= dx * k; cam.pitch = clamp(cam.pitch + dy * k, -.75, 1.25); cam.free = 1.6 }
let dragging = null
addEventListener('pointermove', e => { watchTo.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); game.watched = clock; if (game.screen !== 'play') return; if (document.pointerLockElement) look(e.movementX, e.movementY, .0023); else if (dragging && dragging.id === e.pointerId) { look(e.clientX - dragging.x, e.clientY - dragging.y, coarse ? .006 : .004); dragging.x = e.clientX; dragging.y = e.clientY } })
// In the menu and the notebook a drag anywhere but on a button turns the animal.
const lobby = () => game.screen === 'menu' || game.screen === 'loading' || game.screen === 'notes' || game.screen === 'over'
addEventListener('pointerdown', e => { if (!lobby() || e.button || e.target.closest?.('button,a')) return; orbit.grab(e); document.body.classList.add('turning') })
addEventListener('pointermove', e => orbit.move(e))
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { orbit.drop(e); if (!orbit.held()) document.body.classList.remove('turning') })
addEventListener('blur', () => { orbit.release(); document.body.classList.remove('turning') })
addEventListener('wheel', e => { if (lobby()) orbit.closer(-e.deltaY * (e.deltaMode ? 16 : 1) * .0016) }, {passive: true})
$('#world').addEventListener('pointerdown', e => { if (game.screen !== 'play') return; if (!coarse && !document.pointerLockElement) lock(); dragging = {id: e.pointerId, x: e.clientX, y: e.clientY} })
addEventListener('pointerup', e => { if (dragging?.id === e.pointerId) dragging = null })
const pad = $('#stick'), nub = pad.firstElementChild
const steer = e => { const r = pad.getBoundingClientRect(); stick.set((e.clientX - r.left - r.width / 2) / 40, -(e.clientY - r.top - r.height / 2) / 40).clampLength(0, 1); nub.style.transform = `translate(${stick.x * 34}px,${-stick.y * 34}px)` }
pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); steer(e) }); pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) steer(e) }); pad.addEventListener('lostpointercapture', () => { stick.set(0, 0); nub.style.transform = '' })
$('#leap').addEventListener('pointerdown', e => { e.preventDefault(); $('#leap').setPointerCapture(e.pointerId); leap(true) }); $('#leap').addEventListener('lostpointercapture', () => leap(false))
function sound() { const on = audio.toggle(), b = $('#sound'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on') }
$('#sound').onclick = sound; $('#pause').onclick = pause; $('#play').onclick = begin

// ---------------------------------------------------------------- particles: dust in the beams and crumbs under the swatter
function createDust() {
  const n = 700, p = new Float32Array(n * 3), k = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) { p.set([(Math.random() - .5) * 2, Math.random() * .75, (Math.random() - .5) * 1.3], i * 3); k.set([Math.random() * 6.28, .4 + Math.random()], i * 2) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('k', new T.BufferAttribute(k, 2))
  const m = new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: {time: {value: 0}, open: {value: 1}, screen: hairScreen, map: {value: null}, matrix: {value: new T.Matrix4()}}, vertexShader: `#include <packing>
    attribute vec2 k;uniform float time,open;uniform vec2 screen;uniform sampler2D map;uniform mat4 matrix;varying float vL;
    void main(){vec3 p=position+vec3(sin(time*.21*k.y+k.x),sin(time*.17+k.x*3.)*.6,cos(time*.19*k.y+k.x*2.))*.035;vec4 s=matrix*vec4(p,1.);s.xyz/=s.w;vL=mix(1.,step(s.z-.001,unpackRGBAToDepth(texture2D(map,s.xy))),open);
    vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(.00042*k.y*projectionMatrix[1][1]*screen.y/-v.z,1.2,26.);vL*=min(1.,.03/-v.z+.3)*smoothstep(.01,.04,-v.z);}`,
    fragmentShader: 'varying float vL;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(2.4,1.8,1.15)*smoothstep(.5,.1,d)*vL,1.);}'})
  const o = new T.Points(g, m); o.frustumCulled = false; scene.add(o); return m.uniforms
}
function createCrumbs() {
  const n = 90, geo = new T.IcosahedronGeometry(1, 0), mat = new T.MeshStandardMaterial({color: 0x9a5f2c, roughness: .9}), mesh = new T.InstancedMesh(geo, mat, n), list = []
  mesh.castShadow = true; mesh.frustumCulled = false; mesh.count = n; scene.add(mesh)
  for (let i = 0; i < n; i++) list.push({p: new V(0, -9, 0), v: new V(), s: 0, r: Math.random() * 6})
  const m = new T.Matrix4(), q = new T.Quaternion(), s = new V()
  return {burst(at, floor, amount = 60, power = 1) { let k = 0; for (const c of list) { if (k >= amount) break; if (c.s > .0002) continue; k++; const a = Math.random() * 6.28, r = .035 + Math.random() * .03; c.p.set(at.x + Math.cos(a) * r, floor + .003, at.z + Math.sin(a) * r); c.v.set(Math.cos(a) * (.1 + Math.random() * .35), .15 + Math.random() * .5, Math.sin(a) * (.1 + Math.random() * .35)).multiplyScalar(power); c.s = .0006 + Math.random() * .0016; c.f = floor } },
    update(dt) { for (let i = 0; i < n; i++) { const c = list[i]; if (c.s > .0001) { c.v.y -= 2.4 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < c.f + c.s) { c.p.y = c.f + c.s; c.v.y *= -.35; c.v.x *= .7; c.v.z *= .7 } c.s *= Math.exp(-dt * .55); c.r += dt * 9 * c.v.length() } else c.s = 0; mesh.setMatrixAt(i, m.compose(c.p, q.setFromAxisAngle(s.set(.5, .7, .5).normalize(), c.r), s.setScalar(Math.max(c.s, 1e-7)))) } mesh.instanceMatrix.needsUpdate = true }}
}
let dust, crumbs

// ---------------------------------------------------------------- loop
const events = {
  jump: () => { audio.play('jump'); game.idle = 0; game.film = FILM },
  land: (fell, leapt) => {
    audio.play('land', clamp(fell, .2, 1)); const d = Math.hypot(player.pos.x - player.launch.x, player.pos.z - player.launch.z)
    if (!leapt) return
    if (game.screen === 'play' && !game.over && player.launch.distanceTo(player.pos) > .008) { game.longest = Math.max(game.longest, d); learn('pump'); if (player.launch.y - player.pos.y > .035) learn('brake'); if (d > .078) learn('arc'); if (d > .05) learn('push') }
    silk.leave(player.launch, tmp.copy(player.pos).addScaledVector(player.up, -RIDE * .0008), .004, 2.5) },
  rescue: () => { toast('Saved by the dragline'); if (found().has('line') && ++game.falls) learn('hang'); learn('line'); audio.play('thwip'); game.combo = 0; $('#combo').classList.remove('on') }
}
// A real pounce is over in about a tenth of a second, so it is shown the way it is
// studied: through a high-speed camera.
const FILM = 1 / 5
const swat = {
  lock: () => audio.play('lock'), swing: () => audio.play('swing'),
  hit({hit, saved, close}, p, floor) {
    audio.play('slam'); crumbs.burst(p, floor); const d = p.distanceTo(player.pos); game.shake = Math.max(game.shake, clamp(1.15 - d * 1.6, .25, 1))
    if (hit && !game.over) { finish('swat'); learn('blue'); player.squash = 1; player.pin(); spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.root.updateMatrixWorld(true); remains.leave(spider.root.matrixWorld, player.closest, -RIDE); audio.play('squash') }
    else if (saved && !game.over) { toast('Under cover'); learn('nest') }
    else if (close && !game.over) { game.score += 250; $('#points').textContent = game.score.toLocaleString('en'); bump($('#points')); toast('Close one +250'); learn('hear') }
  }
}
function control(dt) {
  const down = (a, b) => keys.has(a) || keys.has(b) ? 1 : 0
  input.set(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown')).add(stick).clampLength(0, 1); if (keys.has('ShiftLeft') || keys.has('ShiftRight')) input.multiplyScalar(.28) // stalking
  if (game.over || game.screen !== 'play') input.set(0, 0)
  // Forward is away from the lens. While a direction is held it stays what it was, even if the view walks around something.
  if (input.length() < .1) { cam.hold = view.turn.x; cam.held.set(0, 0) } else if (cam.held.lengthSq() < .01 || Math.abs(cam.held.angleTo(input)) > .5) { cam.hold = view.turn.x; cam.held.copy(input) } else cam.hold += clamp(wrap(view.turn.x - cam.hold), -.35 * dt, .35 * dt)
  if (player.mode === 'ground') player.plan(input, heading(), player.charging ? target() : null)
}
function rules(dt, real) {
  if (game.over) { game.over += real; game.slow = damp(game.slow, game.reason === 'swat' ? game.over < .35 ? .4 : 1 : .25, 6, real); game.grey = damp(game.grey, .75, 2.4, dt); player.squash = game.reason === 'swat' ? 1 : 0; if (game.over > (game.reason === 'swat' ? 3.2 : 2.4) && game.screen === 'play') results(); return }
  if (!game.lesson || game.lesson > 40) { game.elapsed += dt; game.time -= dt }
  game.slow = damp(game.slow, 1, 5, dt)
  if (game.combo && (game.comboTime -= dt) <= 0) { game.combo = 0; $('#combo').classList.remove('on') }
  const shown = Math.max(0, Math.ceil(game.time)); if (shown !== game.tick) { game.tick = shown; $('#time').textContent = shown; if (shown <= 10) { audio.play('tick'); $('#clock').classList.add('late') } else $('#clock').classList.remove('late') }
  $('#ring').style.strokeDashoffset = 1 - Math.max(0, game.time / ROUND)
  if (game.time <= 0) { learn('sleep'); finish('time'); audio.play('alarm'); toast('Alarm!', true, 1700); return }
  if (player.mode === 'ground') { game.walked += player.vel.length() * dt; if (game.walked > 4) learn('gait'); if (player.up.y < -.6 && player.vel.length() > .03) learn('grip') }
  if (player.mode === 'ground' && player.up.y > .6 && player.pos.y > .1) learn('high')
  if (game.elapsed > 40 && !game.sent) { game.sent = true; report(true) }
  if (game.look && (game.seen += real) > 1.2) learn('window')
  // The swatter goes for spiders that hang around in one spot.
  if (player.pos.distanceTo(game.nest) > .16) { game.nest.copy(player.pos); game.onTable = 0 } else game.onTable += dt;
  game.attack -= dt
  const patience = lerp(7, 3.4, clamp(game.elapsed / 90, 0, 1))
  if (game.elapsed > 13 && game.attack <= 0 && game.onTable > patience && swatter.phase === 'away' && player.mode === 'ground' && player.up.y > .5 && Math.abs(player.pos.x) < .86 && Math.abs(player.pos.z) < .48 && exposed()) { swatter.start(player.pos, lerp(.72, 1.6, clamp(game.elapsed / 110, 0, 1))); game.attack = lerp(6, 3, clamp(game.elapsed / 90, 0, 1)); audio.play('warn'); toast('Move!', true, 900) }
}
// The fly it is looking at: in range, near the middle of the view, nothing in the way.
function target() {
  let best = null, score = 1
  for (const f of flies.flies) if (f.alive && f.trip >= 1) {
    tmp.subVectors(f.pos, player.pos); const d = tmp.length(); if (d < .02 || !ballistics(Math.hypot(tmp.x, tmp.z), tmp.y)) continue
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(-tmp.x, -tmp.z) - cam.yaw), Math.cos(Math.atan2(-tmp.x, -tmp.z) - cam.yaw))), k = off / .6 + d * 2
    if (k > score || off > .6) continue
    ray.origin.copy(player.pos).addScaledVector(player.up, .004); ray.direction.subVectors(f.pos, ray.origin).normalize(); const h = world.bvh.raycastFirst(ray, T.DoubleSide); if (h && h.distance < d - .012) continue
    score = k; best = f
  }
  game.prey = best || (player.leaping ? game.prey : null)
  return best && at.copy(best.pos)
}
// Under a plate or between two books the swatter cannot reach.
const exposed = (at = player.pos) => { ray.origin.copy(at); ray.direction.set(0, 1, 0); const h = world.bvh.raycastFirst(ray, T.DoubleSide); return !h || h.distance > .3 }
const ray = new T.Ray(), UP = new V(0, 1, 0), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const heading = () => cam.yaw + cam.hold
const SIDES = [[0, 0], [0, .4], [.5, .1], [-.5, .1], [0, .8], [1, .2], [-1, .2], [1.6, .3], [-1.6, .3], [2.3, .4], [-2.3, .4], [3.1, .4], [0, 1.3]] // turns away from the wanted view of a page, nearest first
function frameCamera(step, real) {
  const dt = Math.max(step, real * .6)
  if (game.screen !== 'play' && game.screen !== 'over') cam.first = damp(cam.first || 0, 0, 9, real)
  const portrait = camera.aspect < 1, fly = player.mode !== 'ground'
  // A new screen glides into place. After that the view follows the hand exactly.
  cam.settle = Math.min(1, (cam.settle || 0) + real * .7); const glide = rate => lerp(1 - Math.exp(-real * rate), 1, smoothstep(cam.settle, .45, 1))
  if (game.screen !== 'play') orbit.step(real, -.2, 1.15, game.screen === 'menu' || game.screen === 'loading')
  if (game.screen === 'notes') {
    // The notebook: the camera walks around the animal to whatever the page is about.
    const [turn, height, away, z, y] = NOTES[game.note].shot, turned = Math.atan2(player.forward.x, player.forward.z) + turn + Math.sin(clock * .3) * .07 + orbit.yaw.x, d = away * .001 * (portrait ? 1.35 : 1.1) * (1 - orbit.zoom.x * .3), rise = Math.asin(clamp(height / Math.hypot(height, away), -1, 1)) + orbit.pitch.x
    at.copy(player.pos).addScaledVector(player.forward, z * .001); at.y += y * .001
    // Paused beside a plate, that place may be inside the plate. Then it looks from the nearest open side.
    const seat = (n, out) => { const a = turned + SIDES[n][0], b = Math.min(1.3, rise + SIDES[n][1]); return out.set(at.x + Math.sin(a) * Math.cos(b) * d, Math.max(player.pos.y - RIDE * .001 + .003, at.y + Math.sin(b) * d), at.z + Math.cos(a) * Math.cos(b) * d) }
    const clear = n => { ray.origin.copy(player.pos).addScaledVector(player.up, .002); ray.direction.subVectors(seat(n, tmp), ray.origin); const l = ray.direction.length(); ray.direction.divideScalar(l); const h = world.bvh.raycastFirst(ray, T.DoubleSide); return h ? Math.min(1, h.distance / (l + .004)) : 1 }
    if (clear(cam.side || 0) < 1) { let best = 0; for (let n = 0; n < SIDES.length && best < 1; n++) { const v = clear(n); if (v > best) { best = v; cam.side = n } } }
    const open = clear(cam.side || 0); seat(cam.side || 0, tmp); if (open < 1) tmp.sub(at).multiplyScalar(Math.max(.4, open * .92)).add(at)
    const k = glide(4.2)
    // Swing round on an arc so the lens never cuts through the spider.
    tmp2.subVectors(cam.pos, player.pos); const far = tmp2.length(); cam.pos.lerp(tmp, k); const near = tmp2.subVectors(cam.pos, player.pos).length(), keep = lerp(far, tmp.distanceTo(player.pos), k); if (near < keep && near > 1e-5) cam.pos.copy(player.pos).addScaledVector(tmp2, keep / near)
    tmp.subVectors(at, cam.pos).normalize(); tmp2.set(-tmp.z, 0, tmp.x); tmp.copy(at).addScaledVector(tmp2, portrait ? 0 : -d * .26); if (portrait) tmp.y -= d * .22
    cam.look.lerp(tmp, k); camera.position.copy(cam.pos); camera.lookAt(cam.look); cam.fov = damp(cam.fov, portrait ? 52 : 40, 5, real); focus(real, depth(at) - .005, depth(at) + .003, 1); cam.blend = 0
  } else if (game.screen === 'menu' || game.screen === 'loading') {
    // Portrait shot: the spider looks at whoever is holding the screen, who can turn it around.
    const t = clock * .16, calm = 1 - smoothstep(Math.abs(orbit.yaw.x) + Math.abs(orbit.pitch.x), .1, .7), a = Math.atan2(player.forward.x, player.forward.z) + .1 + Math.sin(t) * .1 * calm + orbit.yaw.x
    const want = lerp(portrait ? .064 : .05 + Math.sin(t * .7) * .003 * calm, portrait ? .042 : .031, orbit.zoom.x), floor = player.pos.y - RIDE * .001 + .003
    at.copy(player.pos).addScaledVector(player.up, .001); const rise = Math.max(.08 + Math.sin(t * 1.3) * .03 * calm + orbit.pitch.x, -Math.asin(clamp((at.y - floor) / want, 0, 1)))
    tmp2.set(Math.sin(a) * Math.cos(rise), Math.sin(rise), Math.cos(a) * Math.cos(rise))
    // Come closer where the fruit is in the way.
    ray.origin.copy(at); ray.direction.copy(tmp2); const wall = world.bvh.raycastFirst(ray, T.DoubleSide), d = cam.reach = Math.min(damp(cam.reach || want, want, 4, real), wall ? Math.max(.02, wall.distance - .006) : want)
    tmp.copy(at).addScaledVector(tmp2, d)
    // Coming back from the notebook the camera glides, on an arc that never passes through the animal.
    const k = cam.home ? glide(5) : 1; if (!cam.home) cam.settle = 1; cam.home = true; tmp2.subVectors(cam.pos, player.pos); const far = tmp2.length(); cam.pos.lerp(tmp, k); const near = tmp2.subVectors(cam.pos, player.pos).length(), keep = lerp(far, tmp.distanceTo(player.pos), k); if (near < keep && near > 1e-5) cam.pos.copy(player.pos).addScaledVector(tmp2, keep / near)
    const aside = portrait ? 0 : d * .21; tmp.set(at.x - Math.cos(a) * aside, at.y - (portrait ? d * .2 : 0), at.z + Math.sin(a) * aside)
    cam.look.lerp(tmp, k); camera.position.copy(cam.pos); camera.lookAt(cam.look); cam.fov = k < 1 ? damp(cam.fov, portrait ? 52 : 38, 5, real) : portrait ? 52 : 38
    // From the front the eyes are sharp. From anywhere else, all of it.
    eyesAt(tmp); const eyes = depth(tmp), whole = depth(player.pos); focus(real, lerp(whole - .014, eyes - .004, calm), lerp(whole + .013, eyes + .005, calm), lerp(.8, 1.35, calm)); cam.blend = 0
  } else {
    cam.blend = Math.min(1, cam.blend + real * .85); const ease = 1 - Math.pow(1 - cam.blend, 4)
    cam.free = Math.max(0, cam.free - real); if (game.screen === 'over') cam.yaw += real * .1
    // Left alone, the view drifts in behind the direction of travel. It waits until that is clearly somewhere else.
    const h = Math.hypot(player.vel.x, player.vel.z), off = wrap(Math.atan2(-player.vel.x, -player.vel.z) - cam.yaw), lost = cam.free === 0 && !game.over && !player.charging && !fly && h > .05 && player.up.y > .75
    cam.lost = lost && Math.abs(off) < 2.3 && Math.abs(off) > (cam.lost ? .12 : .6)
    cam.drift = damp(cam.drift || 0, cam.lost ? clamp(off * .9, -.6, .6) : 0, 2.5, real); cam.yaw += cam.drift * real
    if (lost) cam.pitch = damp(cam.pitch, .27, .35, real)
    const speed = player.leaping ? 0 : player.vel.length(), struck = game.over > .9 && game.reason === 'swat', want = .072 * (portrait ? 1.35 : 1) * (struck ? .68 : game.over && game.reason !== 'swat' ? .75 : 1)
    // Once the swatter is gone the view rises to look at what is left.
    if (struck) cam.pitch = damp(cam.pitch, .72, 1.5, real)
    cam.dist = damp(cam.dist, want, 1.6, real)
    view.step(real, {pos: player.pos, normal: player.mode === 'ground' ? player.climb?.normal || player.up : UP, vel: player.mode === 'ground' ? player.vel : null, yaw: cam.yaw + orbit.yaw.x, pitch: clamp(cam.pitch + orbit.pitch.x, -.75, 1.35), dist: cam.dist, low: struck ? .9 : 0})
    cam.pos.copy(view.pos); cam.look.copy(view.look); cam.cut = cam.first ? 0 : view.cut
    cam.sink = damp(cam.sink || 0, portrait && game.screen !== 'play' ? game.screen === 'pause' ? .06 : .046 : 0, 3, real); cam.look.y -= cam.sink // clear of the results
    const k = ease; camera.position.lerpVectors(camera.position, cam.pos, k < 1 ? k * .14 + (k > .97 ? .86 : 0) : 1)
    tmp2.copy(cam.look); if (k < 1) tmp2.lerp(player.pos, 1 - k); camera.lookAt(tmp2)
    // Through its eyes.
    cam.first = damp(cam.first || 0, game.look && (game.facing || cam.first > .5) && !game.over && game.screen === 'play' ? 1 : 0, 9, real)
    if (cam.first > .002) {
      const e = smoothstep(cam.first, 0, 1); tmp.set(0, 2.2, 9.6).applyMatrix4(spider.root.matrixWorld); camera.position.lerp(tmp, e)
      tmp2.set(-Math.sin(cam.yaw), -Math.sin(Math.max(-.6, cam.pitch - .2)), -Math.cos(cam.yaw)).addScaledVector(player.up, -Math.max(0, 1 - Math.abs(player.up.y)) * .2); m4.lookAt(tmp, tmp.clone().add(tmp2), UP); camera.quaternion.slerp(quat.setFromRotationMatrix(m4), e)
    }
    if (game.shake > .001) { const s = game.shake * game.shake * .007; camera.rotateX(Math.sin(clock * 47) * s); camera.rotateY(Math.sin(clock * 39 + 2) * s * .6); game.shake *= Math.exp(-real * 6) }
    cam.fov = damp(cam.fov, (portrait ? 74 : 60) + clamp(speed - .25, 0, 1.4) * 4 - (cam.first || 0) * 14, 5, dt);
    // Hold the hunter sharp, and the hunted with it.
    const own = depth(player.pos), prey = game.prey?.alive ? depth(game.prey.pos) : 0, first = (cam.first || 0) > .5
    if (first) focus(real, .04, .5, .8); else focus(real, own - .008, Math.max(own, prey < .3 ? prey : 0) + .006, lerp(.95, .7, clamp(cam.dist * 8 - .5, 0, 1)))
  }
  if (Math.abs(camera.fov - cam.fov) > .01) { camera.fov = cam.fov; camera.updateProjectionMatrix() }
  camera.updateMatrixWorld()
  if (game.screen !== 'play' && game.screen !== 'over') cam.cut = 0
  tmp.copy(player.pos).applyMatrix4(camera.matrixWorldInverse); cutaway.value.set(tmp.x, tmp.y, tmp.z, cam.cut > .02 ? cam.cut * .045 : 0)
}
// Distance straight out from the lens, which is what the blur is measured from.
const deep = new V(), depth = p => { camera.updateMatrixWorld(); return -deep.copy(p).applyMatrix4(camera.matrixWorldInverse).z }
const eyesAt = out => out.set(0, 1.05, 8.9).applyMatrix4(spider.head.matrixWorld)
function focus(real, near, far, open) { const k = cam.set ? 12 : 1e3; cam.set = true; cam.near = damp(cam.near, Math.max(.006, near), k, real); cam.far = damp(cam.far, Math.max(.008, far), k, real); cam.open = damp(cam.open, open, k / 2, real) }
// What darkens the table under it: the two halves of the body, each foot, and the nearest flies.
function shadeGround() {
  const b = blockers.value, set = (i, p, r) => b[i].set(p.x, p.y, p.z, r)
  set(0, tmp.set(0, .2, 3.6).applyMatrix4(spider.root.matrixWorld), .0043); set(1, tmp.set(0, .2, -7.4).applyMatrix4(spider.root.matrixWorld), .0046)
  spider.legs.forEach((l, i) => set(2 + i, tmp.copy(l.foot).setY(l.foot.y + .9).applyMatrix4(spider.root.matrixWorld), .00095))
  const close = !flies ? [] : flies.flies.filter(f => f.g.visible && f.held <= 0).sort((p, q) => p.pos.distanceToSquared(player.pos) - q.pos.distanceToSquared(player.pos))
  for (let i = 0; i < 4; i++) close[i] ? set(10 + i, close[i].pos, .0024) : b[10 + i].set(0, -9, 0, 0)
}
function interfaceMarks(near) {
  const inRange = game.screen === 'play' && player.mode === 'ground' && !player.charging && !!target(); if (inRange !== game.inRange) { game.inRange = inRange; $('#prey').classList.toggle('close', inRange) }
  const ret = $('#reticle'), prey = $('#prey'), playing = game.screen === 'play' && !game.over
  const showR = playing && player.charging
  if (showR) { tmp.copy(player.aim).project(camera); if (tmp.z < 1) ret.style.transform = `translate(${(tmp.x * 50 + 50) * innerWidth / 100}px,${(50 - tmp.y * 50) * innerHeight / 100}px)` }
  ret.style.setProperty('--s', showR ? 1 : .4); ret.style.setProperty('--o', showR ? 1 : 0)
  if (near && playing) {
    tmp.copy(near.pos).project(camera); let x = tmp.x, y = tmp.y; const behind = tmp.z > 1; if (behind) { x = -x; y = -Math.abs(y) - 1 }
    const off = behind || Math.abs(x) > .93 || Math.abs(y) > .86; let r = 0
    if (off) { const k = Math.max(Math.abs(x) / .92, Math.abs(y) / .8, 1e-3); x /= k; y /= k; r = Math.atan2(-x * innerWidth, -y * innerHeight) * 180 / Math.PI }
    prey.style.transform = `translate(${(x * 50 + 50) * innerWidth / 100}px,${(50 - y * 50) * innerHeight / 100}px)`; prey.style.setProperty('--r', (off ? r : 0) + 'deg'); prey.style.setProperty('--o', 1)
  } else prey.style.setProperty('--o', 0)
}
const m4 = new T.Matrix4(), quat = new T.Quaternion()
// The path the leap will take, dotted in the air while the spider takes aim.
function createArc() {
  const n = 22, mesh = new T.InstancedMesh(new T.SphereGeometry(.0006, 10, 8), new T.MeshBasicMaterial({color: new T.Color(2.2, 1.5, .55), transparent: true, opacity: .9}), n), m = new T.Matrix4(); mesh.frustumCulled = false; scene.add(mesh); let size = 0
  return real => {
    size = damp(size, player.charging && game.screen === 'play' ? 1 : 0, 14, real); mesh.visible = size > .02; if (!mesh.visible || !player.charging && !player.leaping) { if (!mesh.visible) return }
    if (player.charging) for (let i = 0; i < n; i++) { const t = player.flight * (i + 1.5) / (n + 1), s = size * lerp(1, .55, i / n); tmp.copy(player.pos).add(player.lift).addScaledVector(player.leap, t); tmp.y -= G * t * t / 2; mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(tmp)) }
    else for (let i = 0; i < n; i++) { mesh.getMatrixAt(i, m); tmp.setFromMatrixPosition(m); mesh.setMatrixAt(i, m.makeScale(size, size, size).setPosition(tmp)) }
    mesh.instanceMatrix.needsUpdate = true
  }
}
let arc
const spinner = new V(), idleLook = {yaw: 0, wave: 0}
function tick(real) {
  net?.step(real)
  if (game.screen === 'pause' && !net) {
    // Time stands still. The lens only finishes its move, then rests.
    audio.update({}); if ((game.still += real) < 2.5) { frameCamera(0, real); arc?.(real); interfaceMarks(null); expose(real, false) }
    return
  }
  game.still = 0
  if (!player.leaping || player.airTime > player.flight * 1.25) game.film = Math.min(1, game.film + real * 2.2 * (.15 + game.film))
  const dt = real * Math.min(game.slow, game.film); clock += dt
  const playing = game.screen === 'play'
  control(dt)
  if (playing) { if (game.over && game.reason === 'swat') player.vel.set(0, 0, 0); else player.update(dt, input, heading()); rules(dt, real) }
  const moving = player.vel.length() > .02 || player.mode !== 'ground'; game.idle = moving ? 0 : game.idle + dt
  // Left alone, it turns around to see who is playing.
  const curious = playing && !game.over && !game.look && game.idle > 3.2
  if (curious) { tmp.subVectors(camera.position, player.pos); tmp.addScaledVector(player.up, -tmp.dot(player.up)).normalize(); const turn = player.forward.angleTo(tmp); if (turn > .06) { if (turn > 3) tmp.addScaledVector(tmp2.crossVectors(player.up, player.forward), .3); player.forward.lerp(tmp, 1 - Math.exp(-dt * 3.4)).normalize(); player.up && player.update(0, input, cam.yaw) } }
  const book = game.screen === 'notes', pose = book && NOTES[game.note].pose, intro = game.screen === 'menu' || game.screen === 'loading' || book && NOTES[game.note].id === 'eight', wave = intro ? (Math.sin(clock * .7) > .55 ? 1 : 0) : curious && game.idle > 4.6 && game.idle % 6 < 2.6 ? 1 : 0
  // To look at something a jumping spider turns its whole body, so it does that before the view moves in.
  game.facing = false
  if (playing && game.look && !game.over && player.mode === 'ground') { tmp.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)); tmp.addScaledVector(player.up, -tmp.dot(player.up)); if (tmp.lengthSq() > .02) { const off = player.forward.angleTo(tmp.normalize()); game.facing = off < .7; if (off > .02) { if (off > 3) tmp.addScaledVector(tmp2.crossVectors(player.up, player.forward), .3); player.forward.lerp(tmp, 1 - Math.exp(-dt * 11)).normalize(); player.update(0, input, cam.yaw) } } else game.facing = true }
  if (curious && game.idle > 5) learn('eight')
  // In the menu it looks at the pointer, and around the room when nothing moves.
  if (game.watched === undefined || clock - game.watched > 4) watchTo.set(Math.sin(clock * .8) * .75, -.1 + Math.sin(clock * .5) * .25)
  watch.lerp(watchTo, 1 - Math.exp(-real * 5)); mirror.gaze.value.set(watch.x * .1 + Math.sin(clock * 1.9) * .05, -watch.y * .07)
  game.pose = damp(game.pose || 0, pose ? 1 : 0, 6, real)
  spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation)
  const flat = player.squash && (playing || game.screen === 'over' || game.screen === 'pause') ? 1 : 0; remains?.show(!!flat); if (flat) remains.update(dt)
  spider.update(dt, {grounded: player.mode === 'ground' || player.mode === 'push', push: player.mode === 'push', flight: player.airTime / Math.max(.02, player.flight), velocity: player.vel, surface: player.foothold, open: player.open, wave, near: player.near, ready: Math.max(game.pose, player.charging ? smoothstep(player.ready, 0, .16) : 0), squash: flat, hold: flies ? flies.holding() : 0, crouch: clamp(Math.max(player.landing, player.charging ? smoothstep(player.ready, 0, .12) : 0, game.pose), 0, 1), lookYaw: intro ? clamp(watch.x * .22 * Math.cos(orbit.yaw.x) + Math.sin(orbit.yaw.x) * .3, -.24, .24) : Math.sin(clock * 1.3) * .05 * (moving ? 0 : 1), lookPitch: intro ? clamp(-.05 + watch.y * .09, -.14, .06) : 0})
  if (player.mode === 'ground' && moving && playing && clock - wasStep > .055) { wasStep = clock; audio.play('step', clamp(player.vel.length() / .19, 0, 1)) }
  spider.root.updateMatrixWorld(true)
  let hunt = {near: null, nearest: 9}
  if (flies) { // the rest of the kitchen has arrived
    hunt = flies.update(dt, clock, playing && !game.over ? player.pos : spinner.set(0, -9, 0), {airborne: player.mode === 'air', speed: player.vel.length(), mouth: tmp.set(0, -3.3, 9.9).applyMatrix4(spider.head.matrixWorld), quat: spider.head.getWorldQuaternion(quat)}, caught, () => { game.scared = 2.6; if (!game.lesson) learn('fly'); if (!game.spooked++ && !game.lesson) hint(coarse ? 'Running scares flies. Push gently' : 'Running scares flies. Hold Shift to creep closer') })
    if (playing) { coach(real, hunt.nearest); if (!game.over) chat(real, hunt.nearest) }
    swatter.update(dt, player.pos, player.vel, player.mode === 'ground', swat)
    spinner.copy(spider.spinneret).applyMatrix4(spider.body.matrixWorld)
    if (player.anchor) silk.live(0, player.anchor, spinner, {width: .00007, alpha: .4}); else silk.hide(0)
    if (player.mode === 'air' && player.leaping) silk.live(1, player.launch, spinner, {sag: .0003, width: .00006, alpha: .22}); else silk.hide(1)
    silk.update(dt, clock); crumbs.update(dt)
  }
  frameCamera(dt, real); arc?.(real); lab(real)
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
  // It moves by whole texels, so the edges of shadows stand still while it does.
  shadowReach(playing || game.screen === 'over' ? .13 : .055)
  if (!snap.side) { snap.side = new V().crossVectors(UP, world.sunDir).normalize(); snap.top = new V().crossVectors(world.sunDir, snap.side) }
  for (const axis of [snap.side, snap.top]) { const d = tmp.dot(axis); tmp.addScaledVector(axis, Math.round(d / snap.texel) * snap.texel - d) }
  close.target.position.copy(tmp); close.position.copy(tmp).addScaledVector(world.sunDir, .5); close.target.updateMatrixWorld(); close.updateMatrixWorld()
  dust.time.value = clock; dust.open.value = field.settled.value; dust.map.value = sun.shadow.map?.texture; dust.matrix.value.copy(sun.shadow.matrix)
  hairScreen.value.set(...lens.size())
  // From straight behind only the two rear eyes show, and they are small.
  tmp.subVectors(camera.position, player.pos).normalize(); eyesight.update(tmp.dot(player.forward) > -.35)
  shadeGround(); interfaceMarks(hunt.near); audio.update({fly: hunt.nearest, level: playing ? clamp(game.combo / 5 + (player.charging ? .3 : 0), .15, 1) : 0})
  expose(real, playing)
}
function expose(real, playing) {
  const speed = player.leaping ? 0 : clamp((player.vel.length() - .7) * .9, 0, 1)
  close.shadow.radius = turn.value = (turn.value + 1) % 32
  lens.render({time: clock, near: cam.near, far: cam.far, aperture: cam.open, fade: 1 - smoothstep(cam.dawn = Math.min(1, (cam.dawn || 0) + real / 1.1), 0, 1), speed: playing ? speed : 0, exposure: adapt(real), grey: game.screen === 'play' || game.screen === 'over' ? game.grey : 0, eyes: smoothstep(cam.first || 0, .35, .95), gaze, movers, animal: spider, mist: field.settled.value})
}
const snap = {}, TEXELS = 2048
// In a portrait the close shadow map covers only the animal, so every hair of it shows. In play it covers its surroundings.
function shadowReach(half) {
  if (snap.half === half) return
  snap.half = half; snap.texel = half * 2 / TEXELS; Object.assign(close.shadow.camera, {left: -half, right: half, top: half, bottom: -half}); close.shadow.camera.updateProjectionMatrix()
  close.shadow.intensity = CLOSE.soft(half); close.shadow.normalBias = half * .0009
}
const EXPOSURE = Number(query.get('ev')) || .8
// Eyes open up in the shade.
let iris = 1
function adapt(real) {
  ray.origin.copy(player.pos).addScaledVector(player.up, .003); ray.direction.copy(world.sunDir); const shade = world.bvh.raycastFirst(ray, T.DoubleSide) ? 1 : 0
  ray.direction.copy(UP); const roof = shade && world.bvh.raycastFirst(ray, T.DoubleSide), open = roof && roof.distance < .2 ? 3 : shade ? 1.8 : 1
  iris = damp(iris, open, shade ? 1.6 : 3, real); return EXPOSURE * iris
}
// A graphics reset wipes every picture on the card. The game waits, then takes them again and fades back in.
let room = null, lost = false
function survive(canvas) {
  let given = 0
  canvas.addEventListener('webglcontextlost', () => { lost = true; clearTimeout(given); given = setTimeout(() => { if (lost) stuck('The graphics card stopped and did not come back.') }, 6000) })
  canvas.addEventListener('webglcontextrestored', () => { lost = false; clearTimeout(given); cam.dawn = game.still = 0; eyesight?.forget(); lens.forget(); world.sky?.fill(); room?.picture() }) // picture last: if it fails, the round still goes on
}
// One bad frame must not end the game: the next is asked for first. Half a second of nothing else is told to the player.
let faults = 0
function loop(now) {
  requestAnimationFrame(loop); const ms = now - last; last = now
  if (window.__manual || lost || faults > 30) return
  try {
    waiting(ms / 1000); dawn?.step(Math.min(.05, ms / 1000), wait.all); tick(Math.min(.05, ms / 1000)); faults = 0
    if (ms < 200 && dawn?.done && (game.screen === 'play' || game.screen === 'menu')) lens.adapt(ms)
  } catch (e) { console.error(e); if (++faults > 30) stuck('Something went wrong in the kitchen.') }
}
function stuck(why) {
  if (wait.failed) return
  if (game.screen !== 'over') { report(); if (!net && game.score > store.get()) store.set(game.score) }
  wait.failed = true; $('#go').classList.add('ready', 'up'); $('#play').disabled = false
  menu('over', 'Stuck', 'still', why + ' Your best score is safe.', 'Load again')
}

let dawn = null
// What is on the wait line: how much has come down, then how much of it the graphics card has ready.
const wait = {failed: false, late: false, bytes: 0, built: 0, shown: 0, words: '', get all() { return .82 * this.bytes + .18 * this.built }}
function waiting(real) {
  if (game.screen !== 'loading') return
  wait.shown = Math.max(wait.shown, damp(wait.shown, wait.all, 5, real)); const n = Math.min(99, Math.round(wait.shown * 100))
  $('#thread').style.transform = `scaleX(${wait.shown.toFixed(4)})`; $('#bead').style.transform = `translateX(${(wait.shown * $('#wait').offsetWidth).toFixed(1)}px)`
  if (wait.n !== n) { wait.n = n; $('#percent').textContent = n + '%'; $('#wait').setAttribute('aria-valuenow', n) }
  const words = wait.late ? 'Slow connection, still trying' : wait.bytes < .999 ? 'Laying the table' : 'Opening the curtains'; if (words !== wait.words) swap($('#stage'), wait.words = words)
}
async function start() {
  lens = createLens($('#world'), scene, camera, sun); survive($('#world'))
  const {renderer} = lens, level = await loadLevel(), total = Object.values(__SIZES__).reduce((a, b) => a + b)
  // First the spider, alone, on a level bit of nothing.
  world = {bvh: levelGround(), sunDir: new V(...level.sun).normalize()}
  sun.color.setRGB(1, .8, .56); sun.intensity = level.sunEnergy; sun.castShadow = close.castShadow = true
  sun.position.copy(world.sunDir).multiplyScalar(2.2).add(tmp.set(0, .1, 0)); sun.target.position.set(0, .1, 0)
  sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, {left: -1.3, right: 1.3, top: 1, bottom: -1, near: .3, far: 4.4}); sun.shadow.bias = -.00012; sun.shadow.normalBias = .0012; sun.shadow.radius = 1.4
  close.shadow.mapSize.set(TEXELS, TEXELS); castSize.value.setScalar(TEXELS); Object.assign(close.shadow.camera, {near: CLOSE.near, far: CLOSE.far}); close.shadow.bias = -.0004; shadowReach(.055)
  const lights = [sun, sun.target, close, close.target], stage = createStage(scene, START.at); scene.add(...lights)
  const coming = loadWorld(level, renderer, n => { wait.bytes = Math.min(1, n / total) }, late => { wait.late = late }); coming.catch(() => {})
  room = createRoom(renderer, scene, sun)
  spider = createSpider({density: Number(query.get('fur')) || (coarse ? .45 : 1)}); scene.add(spider.root); eyesight = createMirror(renderer, scene, spider, sun)
  player = createPlayer(world.bvh, events); player.reset(); view = createView(world.bvh); dust = createDust(); dawn = createDawn(scene, sun, stage)
  spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.plant(player.surface)
  await lens.warm(scene)
  requestAnimationFrame(t => { last = t; loop(t) })

  // Then the kitchen, built out of sight and handed to the graphics card a piece at a time.
  world = {...world, ...await coming}
  const bvh = world.bvh, scenery = [world.scene, ...lights]
  await lens.warm(world.scene, n => { wait.built = n * .6 })
  for (const [i, picture] of world.pictures.entries()) { renderer.initTexture(picture); wait.built = .6 + .3 * (i + 1) / world.pictures.length; await new Promise(r => requestAnimationFrame(r)) }
  world.sky.fill()
  // Everyone else at the table waits outside until their own shaders are ready.
  const here = new Set(scene.children), parts = {remains: createRemains(scene), silk: createSilk(scene), flies: createFlies(scene, bvh), swatter: createSwatter(scene, bvh), crumbs: createCrumbs(), arc: createArc()}
  const guests = scene.children.filter(o => !here.has(o)), shown = guests.filter(o => o.visible); for (const o of guests) o.visible = false
  await lens.warm(scene); wait.built = 1
  world.scene.visible = false; scene.add(world.scene); await lens.rehearse(world.scene, lights, world.sky.texture, () => new Promise(r => requestAnimationFrame(r)))
  await dawn.close()
  for (const o of shown) o.visible = true
  world.scene.visible = true; world.show(scene); const dark = room; room = createRoom(renderer, scene, sun, undefined, scenery); dark.dispose(); eyesight.forget()
  player = createPlayer(bvh, events); player.reset(); view = createView(bvh); ({remains, silk, flies, swatter, crumbs, arc} = parts); flies.reset(START.at)
  if (query.has('room')) try { net = (await import('./net/join.js')).join({room: query.get('room'), dev: import.meta.env.DEV, game, scene, camera, bvh, player, flies, swatter, caught, toast, audio, exposed: at => exposed(at), coarse}); ({flies, swatter} = net) } catch (e) { console.error(e); toast('The table could not be reached. Hunting alone', true, 5000) }
  dawn.open(); ready()
  if (TEST) Object.assign(window, {net, view, orbit, audio, game, player, cam, camera, lens, scene, swatter, flies, spider, silk, tick, input, keys, leap, learn, page, openNotes, NOTES, begin, T, world, sun, close})
  if (TEST) window.setClock = v => { clock = v; wasStep = 0 }
  if (TEST) window.shot = (p, l, fov = 60, focus = .1, ev = EXPOSURE, ap = 1) => { window.__manual = 1; camera.position.set(...p); camera.up.set(0, 1, 0); camera.lookAt(...l); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); lens.render({time: 1, near: focus - .005, far: focus + .005, aperture: ap, exposure: ev}) }
}
// The wait line runs out, and the buttons spring up where it was.
function ready() {
  wait.shown = 1; setScreen('menu'); $('#play').disabled = $('#open').disabled = false; $('#go').classList.add('ready'); setTimeout(() => $('#go').classList.add('up'), 700)
}
start().catch(e => {
  console.error(e); wait.failed = true; $('#go').classList.add('ready'); $('#play').disabled = false; $('#play').onclick = () => location.reload()
  flow($('#menu'), () => { swap($('#label'), 'Try again'); swap($('#story'), 'The kitchen did not arrive. This game needs WebGL 2 and a working connection.') })
})

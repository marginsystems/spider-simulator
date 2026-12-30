// Everything written over the picture: how words change, short messages, the leap panel and the markers.
import * as T from 'three'
import {G} from './player.js'
import {pane} from './size.js'
import {JUMPS} from './notes.js'

export const $ = s => document.querySelector(s)
const {clamp} = T.MathUtils
const places = new Map()
// The old words leave upward while the new ones spring in, so no text is ever replaced between two frames.
export function swap(el, text) {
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
export const SPRING = 'linear(0,.009,.035 2.1%,.141 4.4%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1)'
export function flow(box, change) {
  const kids = [...box.children], top = e => e.offsetTop, size = box.offsetHeight, middle = innerWidth > innerHeight, was = kids.map(e => e.offsetParent ? top(e) : null)
  for (const e of box.querySelectorAll('[id]')) places.set(e, {offsetLeft: e.offsetLeft, offsetTop: e.offsetTop, offsetWidth: e.offsetWidth})
  change(); places.clear(); const grew = box.offsetHeight - size, shift = middle ? grew / 2 : grew
  for (const e of box.querySelectorAll('.gone')) e.style.top = parseFloat(e.style.top) + shift + 'px' // the box itself moved
  kids.forEach((e, i) => { if (was[i] === null || !e.offsetParent) return; const d = was[i] - top(e) + shift; if (Math.abs(d) > 1) e.animate([{translate: `0 ${d}px`}, {translate: '0 0'}], {duration: 620, easing: SPRING}) })
}
// A button comes in by growing out of the row and leaves by closing up, so its neighbours never jump.
export function show(el, on) {
  if (on === (el.dataset.on === '1')) return
  el.dataset.on = on ? '1' : ''; const seen = !el.hidden && el.offsetWidth, from = seen ? {width: seen + 'px', opacity: getComputedStyle(el).opacity} : {width: 0, opacity: 0}; el.grow?.cancel(); el.hidden = false
  const full = {width: el.offsetWidth + 'px', opacity: 1}, none = {width: 0, paddingInline: 0, opacity: 0, marginInlineStart: -parseFloat(getComputedStyle(el.parentElement).columnGap) + 'px'}
  el.style.overflow = 'hidden'; el.inert = !on
  el.grow = el.animate(on ? [{...none, ...from}, full] : [from, none], {duration: on ? 520 : 260, easing: on ? SPRING : 'cubic-bezier(.3,0,.2,1)', fill: 'backwards'})
  el.grow.onfinish = () => { el.style.overflow = ''; if (!on) el.hidden = true }
}
// Rolls the text of an element up until only what stands above it is left, or puts it back.
export function roll(el, up) {
  el.rolled?.cancel(); el.rolled = null; if (!up) return
  const {overflow} = el.style, h = el.offsetHeight; el.style.overflow = 'hidden'
  el.rolled = el.animate([{height: h + 'px', opacity: 1}, {height: 0, opacity: 0}], {duration: 620, easing: SPRING, fill: 'forwards'})
  el.rolled.oncancel = () => { el.style.overflow = overflow }
}
export function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') }
let toastTimer, hintTimer
// What comes after a dot is the small print: it stands below in a line of its own.
export function toast(text, bad = false, ms = 1100) { const t = $('#toast'), [head, ...more] = text.split(/\s+·\s+/); t.textContent = head; if (more.length) { const s = document.createElement('small'); s.textContent = more.join(' · '); t.append(' ', s) } t.classList.toggle('low', $('#card').classList.contains('on')); t.classList.toggle('bad', bad); t.classList.add('on'); aside(); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms) }
// One line at a time: the old one leaves before the next comes in. `ms` = 0 keeps it until something else is said.
let said = ''
// Upright, the panels below a hint make room for every line it has. The styles need its height for that.
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { const h = $('#hint').offsetHeight; if (h) document.body.style.setProperty('--hint', h + 'px') }).observe($('#hint'))
export function hint(text, ms = 5200) {
  const h = $('#hint'), was = h.classList.contains('on'); if (text === said && was) return
  said = text; clearTimeout(hintTimer); h.classList.remove('on'); if (!text) return
  hintTimer = setTimeout(() => { h.textContent = text; h.classList.add('on'); if (ms) hintTimer = setTimeout(() => { said = ''; h.classList.remove('on') }, ms) }, was ? 220 : 0)
}
// A few words that rise from a place in the kitchen.
export function floater(p, text, camera, healed = false) {
  const v = p.clone().project(camera), b = document.createElement('b')
  b.textContent = text
  if (healed) {
    const gain = document.createElement('small')
    gain.textContent = '+1 HP'
    b.append(gain)
  }
  b.style.left = clamp(v.x * 50 + 50, 6, 92) + '%'
  b.style.top = clamp(50 - v.y * 50, 12, 84) + '%'
  $('#floaters').append(b)
  b.onanimationend = () => b.remove()
  aside([b])
}
// Points rise by this much. Where that would lead through a message they go above it, or start further down where it stands
// high up. Those already on their way glide there.
const RISE = 58
export function beside({x, y, wide, high}, {left, top, width, height}, tall) { // where they start instead, or null if they are in nobody's way
  if (x > left + width + 8 || x + wide < left - 8 || y + high < top - 4 || y - RISE > top + height + 4) return null
  return top > tall * .42 ? top - high - 8 : top + height + RISE + 8
}
function aside(all = $('#floaters').children) {
  const message = $('#toast'); if (!message.classList.contains('on')) return
  const {offsetWidth: width, offsetHeight: height, offsetTop: top} = message, place = {left: message.offsetLeft - width / 2, top, width, height}
  for (const b of all) {
    const y = b.offsetTop, to = beside({x: b.offsetLeft, y, wide: b.offsetWidth, high: b.offsetHeight}, place, pane.h); if (to === null) continue
    if (b.getAnimations?.()[0]?.currentTime > 60) b.animate({translate: ['0 0', `0 ${to - y}px`]}, {duration: 420, easing: SPRING, fill: 'forwards'})
    else b.style.top = `calc(${to}px + .7em)`
  }
}
// The launch, live: the same numbers the physics is about to use.
export function createLab(slowed) {
  const el = $('#lab'), state = {jumps: 0, labTime: 0}
  return (real, player, playing) => {
    const live = playing && (player.charging || player.leaping)
    state.labTime = live ? 1.8 : playing ? Math.max(0, state.labTime - real) : 0; const on = state.labTime > 0
    if (on !== state.labOn) { state.labOn = on; el.classList.toggle('on', on) }
    if (!live) { state.aimed = false; if (on) swap($('#labTitle'), 'Landed'); return }
    if (!state.aimed) { state.aimed = true; swap($('#why'), JUMPS[state.jumps++ % JUMPS.length]) }
    const v = player.leap.length(), a = player.leaping ? player.angle : Math.asin(clamp(player.leap.y / Math.max(v, 1e-4), -1, 1)), from = player.leaping ? player.launch : player.pos, gap = Math.hypot(player.aim.x - from.x, player.aim.z - from.z)
    swap($('#labTitle'), player.leaping ? `Slowed ${slowed()} times` : player.prey ? 'Locked on' : 'Aiming')
    $('#gap').textContent = `${(gap * 100).toFixed(1)} cm`; $('#speed').textContent = `${v.toFixed(2)} m/s`; $('#angle').textContent = `${Math.round(a * 180 / Math.PI)}°`
    $('#air').textContent = `${Math.round((player.mode === 'air' ? Math.min(player.airTime, player.flight) : player.flight) * 1000)} ms`
    const c = Math.cos(a); $('#path').textContent = c > .2 ? `y = ${Math.tan(a).toFixed(2)}x − ${(G / (2 * v * v * c * c)).toFixed(1)}x²` : ''
  }
}
// Where the leap lands, and the way to the nearest fly.
export function createMarks(camera) {
  const ret = $('#reticle'), prey = $('#prey'), tmp = new T.Vector3(); let close = false
  return (near, player, playing, inRange) => {
    if (inRange !== close) { close = inRange; prey.classList.toggle('close', inRange) }
    const showR = playing && player.charging
    if (showR) { tmp.copy(player.aim).project(camera); if (tmp.z < 1) ret.style.transform = `translate(${(tmp.x * 50 + 50) * pane.w / 100}px,${(50 - tmp.y * 50) * pane.h / 100}px)` }
    ret.style.setProperty('--s', showR ? 1 : .4); ret.style.setProperty('--o', showR ? 1 : 0)
    if (near && playing) {
      tmp.copy(near.pos).project(camera); let x = tmp.x, y = tmp.y; const behind = tmp.z > 1; if (behind) { x = -x; y = -Math.abs(y) - 1 }
      const off = behind || Math.abs(x) > .93 || Math.abs(y) > .86; let r = 0
      if (off) { const k = Math.max(Math.abs(x) / .92, Math.abs(y) / .8, 1e-3); x /= k; y /= k; r = Math.atan2(-x * pane.w, -y * pane.h) * 180 / Math.PI }
      prey.style.transform = `translate(${(x * 50 + 50) * pane.w / 100}px,${(50 - y * 50) * pane.h / 100}px)`; prey.style.setProperty('--r', (off ? r : 0) + 'deg'); prey.style.setProperty('--o', 1)
    } else prey.style.setProperty('--o', 0)
  }
}
// The hits a spider can still take, as pips. The ones that are lost stay as empty rings, and only a change moves.
function pips(box, left, most) {
  const fresh = box.children.length !== most; if (fresh) box.replaceChildren(...Array.from({length: most}, () => document.createElement('b')))
  for (let i = 0; i < most; i++) { const e = box.children[i], full = i < left; if (fresh) e.className = full ? '' : 'lost'; else if (full === e.className.startsWith('lost')) e.className = full ? 'back' : 'lost now' }
}
// The shield can still protect a peaceful player. Session stats belong to combat only.
export function createNerve() {
  const el = $('#nerve'), bar = $('#hpBar')
  let last
  return state => {
    if (!state?.most && !state?.shield && !state?.bionic) {
      if (last) { el.hidden = true; last = null }
      return
    }
    const {most, safe, wins = 0, deaths = 0, streak = 0, shield, bionic} = state
    const left = clamp(state.left, 0, most)
    if (last && left === last.left && most === last.most && safe === last.safe && shield === last.shield && bionic === last.bionic &&
        wins === last.wins && deaths === last.deaths && streak === last.streak) return
    if (!last) el.hidden = false
    if (most && (left !== last?.left || most !== last?.most)) {
      pips(bar, left, most)
      $('#hpValue').textContent = left + '/' + most
      el.classList.toggle('critical', left <= 1)
    }
    if (wins !== last?.wins || deaths !== last?.deaths) $('#kd').textContent = wins + '/' + deaths
    if (streak !== last?.streak) {
      $('#winStreak').hidden = streak < 2
      $('#streakCount').textContent = streak
    }
    el.classList.toggle('peace', !most)
    el.classList.toggle('armed', !!shield)
    el.classList.toggle('bionic', !!bionic)
    el.classList.toggle('safe', !!safe && !!most)
    const combat = most ? left + ' of ' + most + ' HP' + (safe ? ', protected' : '') +
      '. This session, ' + wins + ' KOs, ' + deaths + ' deaths.' + (streak > 1 ? ' Win streak of ' + streak + '.' : '') : ''
    el.setAttribute('aria-label', [combat, shield && 'Shield ready.', bionic && 'Bionic legs active.'].filter(Boolean).join(' '))
    last = {left, most, safe, wins, deaths, streak, shield, bionic}
  }
}
// A red glow at the edge the blow came from. 0 is ahead, which is the top, and positive angles are to the right.
let glow
export function struckFrom(angle) {
  const el = $('#struck'), x = Math.sin(angle), y = -Math.cos(angle), k = 50 / Math.max(Math.abs(x), Math.abs(y)), calm = matchMedia('(prefers-reduced-motion:reduce)').matches
  el.style.background = `radial-gradient(${(16 + 36 * Math.abs(y)).toFixed(1)}% ${(16 + 36 * Math.abs(x)).toFixed(1)}% at ${(50 + x * k).toFixed(1)}% ${(50 + y * k).toFixed(1)}%,#d8301cd0,#d8301c50 45%,transparent)`
  glow?.cancel(); glow = el.animate(calm ? [{opacity: .4}, {opacity: .4, offset: .5}, {opacity: 0}] : [{opacity: 0}, {opacity: 1, offset: .12}, {opacity: 0}], {duration: 520, easing: 'ease-out'})
}
export function clearHudTimers() {
  clearTimeout(toastTimer); toastTimer = 0
  clearTimeout(hintTimer); hintTimer = 0
  glow?.cancel?.(); glow = null
}
// What a name tag wears. It is asked every frame, so what it wears is remembered as one number and nothing is touched while that stays.
const worn = new WeakMap()
export function dressTag(tag, {left, most, safe, leader}) {
  left = clamp(left, 0, most); const key = (left < most ? most * 32 + left + 1 : 0) * 4 + (safe ? 2 : 0) + (leader ? 1 : 0); let w = worn.get(tag)
  if (!w) worn.set(tag, w = {key: 0, pips: null, crown: null}); if (w.key === key) return
  w.key = key; tag.classList.toggle('safe', !!safe)
  if (left < most) { if (!w.pips) { w.pips = document.createElement('span'); w.pips.className = 'pips'; tag.append(w.pips) } pips(w.pips, left, most) } else if (w.pips) { w.pips.remove(); w.pips = null }
  if (leader && !w.crown) { w.crown = document.createElement('span'); w.crown.className = 'crown'; tag.prepend(w.crown) } else if (!leader && w.crown) { w.crown.remove(); w.crown = null }
}

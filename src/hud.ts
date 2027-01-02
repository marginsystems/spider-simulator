import * as T from 'three'
import {G} from './player.ts'
import {pane} from './size.ts'
import {JUMPS} from './notes.ts'
import type {Player} from './player.ts'

type Spot = Pick<HTMLElement, 'offsetLeft' | 'offsetTop' | 'offsetWidth'>
type Timer = ReturnType<typeof setTimeout>
type Stretching = HTMLButtonElement & {stretch?: Animation}
type Growing = HTMLElement & {grow?: Animation}
type Rolling = HTMLElement & {rolled?: Animation | null}
export interface Tally extends HTMLElement {
  get textContent(): string
  set textContent(value: string | number | null)
}
interface FloaterBox {
  x: number
  y: number
  wide: number
  high: number
}
interface MessageBox {
  left: number
  top: number
  width: number
  height: number
}
type Leaper = Pick<
  Player,
  'charging' | 'leaping' | 'leap' | 'angle' | 'launch' | 'pos' | 'aim' | 'prey' | 'mode' | 'airTime' | 'flight'
>
export interface Health {
  left: number
  most: number
  safe?: boolean
}
export interface Vitals extends Health {
  wins?: number
  deaths?: number
  streak?: number
  shield?: boolean
  bionic?: boolean
}
export interface Badge extends Health {
  leader?: boolean
}
interface Worn {
  key: number
  pips: HTMLElement | null
  crown: HTMLElement | null
}

export const $ = <E extends Element = HTMLElement>(s: string) => document.querySelector<E>(s)!
const {clamp} = T.MathUtils
const places = new Map<Element, Spot>()
export function swap(el: HTMLElement, text: string) {
  if (el.textContent === text) return
  const spot = places.get(el) || el,
    room = el.closest('#menu,#notes')
  if (
    el.textContent.trim() &&
    el.offsetParent &&
    (!room || getComputedStyle(room).opacity > (0.1 as string | number))
  ) {
    const old = document.createElement('div'),
      look = getComputedStyle(el)
    old.textContent = el.textContent
    old.className = 'gone'
    old.setAttribute('aria-hidden', 'true')
    for (const k of ['font', 'letterSpacing', 'color', 'textShadow', 'textWrap', 'whiteSpace', 'textAlign'] as const)
      old.style[k] = look[k]
    Object.assign(old.style, {
      left: spot.offsetLeft + 'px',
      top: spot.offsetTop + 'px',
      width: Math.ceil(spot.offsetWidth) + 1 + 'px',
    })
    el.offsetParent.append(old)
    setTimeout(() => old.remove(), 200)
  }
  const button = el.closest<Stretching>('button'),
    wide = button?.offsetWidth
  button?.stretch?.cancel()
  el.textContent = text
  if (wide && button!.offsetWidth !== wide)
    button!.stretch = button!.animate([{width: wide + 'px'}, {width: button!.offsetWidth + 'px'}], {
      duration: 520,
      easing: SPRING,
    })
  el.classList.remove('swap')
  void el.offsetWidth
  el.classList.add('swap')
}
export const SPRING =
  'linear(0,.009,.035 2.1%,.141 4.4%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1)'
export function flow(box: HTMLElement, change: () => void) {
  const kids = [...box.children] as HTMLElement[],
    top = (e: HTMLElement) => e.offsetTop,
    size = box.offsetHeight,
    middle = innerWidth > innerHeight,
    was = kids.map(e => (e.offsetParent ? top(e) : null))
  for (const e of box.querySelectorAll<HTMLElement>('[id]'))
    places.set(e, {offsetLeft: e.offsetLeft, offsetTop: e.offsetTop, offsetWidth: e.offsetWidth})
  change()
  places.clear()
  const grew = box.offsetHeight - size,
    shift = middle ? grew / 2 : grew
  for (const e of box.querySelectorAll<HTMLElement>('.gone')) e.style.top = parseFloat(e.style.top) + shift + 'px'
  kids.forEach((e, i) => {
    if (was[i] === null || !e.offsetParent) return
    const d = was[i] - top(e) + shift
    if (Math.abs(d) > 1) e.animate([{translate: `0 ${d}px`}, {translate: '0 0'}], {duration: 620, easing: SPRING})
  })
}
export function show(el: Growing, on: boolean) {
  if (on === (el.dataset.on === '1')) return
  el.dataset.on = on ? '1' : ''
  const seen = !el.hidden && el.offsetWidth,
    from = seen ? {width: seen + 'px', opacity: getComputedStyle(el).opacity} : {width: 0, opacity: 0}
  el.grow?.cancel()
  el.hidden = false
  const full = {width: el.offsetWidth + 'px', opacity: 1},
    none = {
      width: 0,
      paddingInline: 0,
      opacity: 0,
      marginInlineStart: -parseFloat(getComputedStyle(el.parentElement!).columnGap) + 'px',
    }
  el.style.overflow = 'hidden'
  el.inert = !on
  el.grow = el.animate(on ? [{...none, ...from}, full] : [from, none], {
    duration: on ? 520 : 260,
    easing: on ? SPRING : 'cubic-bezier(.3,0,.2,1)',
    fill: 'backwards',
  })
  el.grow.onfinish = () => {
    el.style.overflow = ''
    if (!on) el.hidden = true
  }
}
export function roll(el: Rolling, up: boolean) {
  el.rolled?.cancel()
  el.rolled = null
  if (!up) return
  const {overflow} = el.style,
    h = el.offsetHeight
  el.style.overflow = 'hidden'
  el.rolled = el.animate(
    [
      {height: h + 'px', opacity: 1},
      {height: 0, opacity: 0},
    ],
    {duration: 620, easing: SPRING, fill: 'forwards'},
  )
  el.rolled.oncancel = () => {
    el.style.overflow = overflow
  }
}
export function bump(el: HTMLElement) {
  el.classList.remove('bump')
  void el.offsetWidth
  el.classList.add('bump')
}
let toastTimer: Timer | 0 | undefined, hintTimer: Timer | 0 | undefined
export function toast(text: string, bad = false, ms = 1100) {
  const t = $('#toast'),
    [head, ...more] = text.split(/\s+·\s+/)
  t.textContent = head
  if (more.length) {
    const s = document.createElement('small')
    s.textContent = more.join(' · ')
    t.append(' ', s)
  }
  t.classList.toggle('low', $('#card').classList.contains('on'))
  t.classList.toggle('bad', bad)
  t.classList.add('on')
  aside()
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => t.classList.remove('on'), ms)
}
let said = ''
if (typeof ResizeObserver !== 'undefined')
  new ResizeObserver(() => {
    const h = $('#hint').offsetHeight
    if (h) document.body.style.setProperty('--hint', h + 'px')
  }).observe($('#hint'))
export function hint(text: string, ms = 5200) {
  const h = $('#hint'),
    was = h.classList.contains('on')
  if (text === said && was) return
  said = text
  clearTimeout(hintTimer)
  h.classList.remove('on')
  if (!text) return
  hintTimer = setTimeout(
    () => {
      h.textContent = text
      h.classList.add('on')
      if (ms)
        hintTimer = setTimeout(() => {
          said = ''
          h.classList.remove('on')
        }, ms)
    },
    was ? 220 : 0,
  )
}
export function floater(p: T.Vector3, text: string, camera: T.Camera, healed = false) {
  const v = p.clone().project(camera),
    b = document.createElement('b')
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
const RISE = 58
export function beside({x, y, wide, high}: FloaterBox, {left, top, width, height}: MessageBox, tall: number) {
  if (x > left + width + 8 || x + wide < left - 8 || y + high < top - 4 || y - RISE > top + height + 4) return null
  return top > tall * 0.42 ? top - high - 8 : top + height + RISE + 8
}
function aside(all: Iterable<HTMLElement> = $('#floaters').children as HTMLCollectionOf<HTMLElement>) {
  const message = $('#toast')
  if (!message.classList.contains('on')) return
  const {offsetWidth: width, offsetHeight: height, offsetTop: top} = message,
    place = {left: message.offsetLeft - width / 2, top, width, height}
  for (const b of all) {
    const y = b.offsetTop,
      to = beside({x: b.offsetLeft, y, wide: b.offsetWidth, high: b.offsetHeight}, place, pane.h)
    if (to === null) continue
    if ((b.getAnimations?.()[0]?.currentTime as number) > 60)
      b.animate({translate: ['0 0', `0 ${to - y}px`]}, {duration: 420, easing: SPRING, fill: 'forwards'})
    else b.style.top = `calc(${to}px + .7em)`
  }
}
export function createLab(slowed: () => number | string) {
  const el = $('#lab'),
    title = $('#labTitle'),
    why = $('#why'),
    gapEl = $('#gap'),
    speedEl = $('#speed'),
    angleEl = $('#angle'),
    airEl = $('#air'),
    pathEl = $('#path'),
    state: {jumps: number; labTime: number; labOn?: boolean; aimed?: boolean} = {jumps: 0, labTime: 0}
  return (real: number, player: Leaper, playing: boolean) => {
    const live = playing && (player.charging || player.leaping)
    state.labTime = live ? 1.8 : playing ? Math.max(0, state.labTime - real) : 0
    const on = state.labTime > 0
    if (on !== state.labOn) {
      state.labOn = on
      el.classList.toggle('on', on)
    }
    if (!live) {
      state.aimed = false
      if (on) swap(title, 'Landed')
      return
    }
    if (!state.aimed) {
      state.aimed = true
      swap(why, JUMPS[state.jumps++ % JUMPS.length])
    }
    const v = player.leap.length(),
      a = player.leaping ? player.angle : Math.asin(clamp(player.leap.y / Math.max(v, 1e-4), -1, 1)),
      from = player.leaping ? player.launch : player.pos,
      gap = Math.hypot(player.aim.x - from.x, player.aim.z - from.z)
    swap(title, player.leaping ? `Slowed ${slowed()} times` : player.prey ? 'Locked on' : 'Aiming')
    gapEl.textContent = `${(gap * 100).toFixed(1)} cm`
    speedEl.textContent = `${v.toFixed(2)} m/s`
    angleEl.textContent = `${Math.round((a * 180) / Math.PI)}°`
    airEl.textContent = `${Math.round((player.mode === 'air' ? Math.min(player.airTime, player.flight) : player.flight) * 1000)} ms`
    const c = Math.cos(a)
    pathEl.textContent = c > 0.2 ? `y = ${Math.tan(a).toFixed(2)}x − ${(G / (2 * v * v * c * c)).toFixed(1)}x²` : ''
  }
}
export function createMarks(camera: T.Camera) {
  const ret = $('#reticle'),
    prey = $('#prey'),
    tmp = new T.Vector3()
  let close = false,
    wasR: boolean | null = null,
    wasP: boolean | null = null,
    lastRet = '',
    lastPrey = '',
    lastRot = ''
  return (
    near: {pos: T.Vector3} | null | undefined,
    player: Pick<Player, 'charging' | 'aim'>,
    playing: boolean,
    inRange: boolean,
  ) => {
    if (inRange !== close) {
      close = inRange
      prey.classList.toggle('close', inRange)
    }
    const showR = playing && player.charging
    if (showR) {
      tmp.copy(player.aim).project(camera)
      if (tmp.z < 1) {
        const next = `translate(${((tmp.x * 50 + 50) * pane.w) / 100}px,${((50 - tmp.y * 50) * pane.h) / 100}px)`
        if (next !== lastRet) {
          lastRet = next
          ret.style.transform = next
        }
      }
    }
    if (showR !== wasR) {
      wasR = showR
      ret.style.setProperty('--s', showR ? 1 : 0.4)
      ret.style.setProperty('--o', showR ? 1 : 0)
    }
    const showP = Boolean(near && playing)
    if (showP) {
      tmp.copy(near!.pos).project(camera)
      let x = tmp.x,
        y = tmp.y
      const behind = tmp.z > 1
      if (behind) {
        x = -x
        y = -Math.abs(y) - 1
      }
      const off = behind || Math.abs(x) > 0.93 || Math.abs(y) > 0.86
      let r = 0
      if (off) {
        const k = Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.8, 1e-3)
        x /= k
        y /= k
        r = (Math.atan2(-x * pane.w, -y * pane.h) * 180) / Math.PI
      }
      const next = `translate(${((x * 50 + 50) * pane.w) / 100}px,${((50 - y * 50) * pane.h) / 100}px)`,
        rot = (off ? r : 0) + 'deg'
      if (next !== lastPrey) {
        lastPrey = next
        prey.style.transform = next
      }
      if (rot !== lastRot) {
        lastRot = rot
        prey.style.setProperty('--r', rot)
      }
    }
    if (showP !== wasP) {
      wasP = showP
      prey.style.setProperty('--o', showP ? 1 : 0)
    }
  }
}
function pips(box: HTMLElement, left: number, most: number) {
  const fresh = box.children.length !== most
  if (fresh) box.replaceChildren(...Array.from({length: most}, () => document.createElement('b')))
  for (let i = 0; i < most; i++) {
    const e = box.children[i],
      full = i < left
    if (fresh) e.className = full ? '' : 'lost'
    else if (full === e.className.startsWith('lost')) e.className = full ? 'back' : 'lost now'
  }
}
export function createNerve() {
  const el = $('#nerve'),
    bar = $('#hpBar')
  let last: Vitals | null | undefined
  return (state: Vitals | null | undefined) => {
    if (!state?.most && !state?.shield && !state?.bionic) {
      if (last) {
        el.hidden = true
        last = null
      }
      return
    }
    const {most, safe, wins = 0, deaths = 0, streak = 0, shield, bionic} = state
    const left = clamp(state.left, 0, most)
    if (
      last &&
      left === last.left &&
      most === last.most &&
      safe === last.safe &&
      shield === last.shield &&
      bionic === last.bionic &&
      wins === last.wins &&
      deaths === last.deaths &&
      streak === last.streak
    )
      return
    if (!last) el.hidden = false
    if (most && (left !== last?.left || most !== last?.most)) {
      pips(bar, left, most)
      $('#hpValue').textContent = left + '/' + most
      el.classList.toggle('critical', left <= 1)
    }
    if (wins !== last?.wins || deaths !== last?.deaths) $('#kd').textContent = wins + '/' + deaths
    if (streak !== last?.streak) {
      $('#winStreak').hidden = streak < 2
      $<Tally>('#streakCount').textContent = streak
    }
    el.classList.toggle('peace', !most)
    el.classList.toggle('armed', !!shield)
    el.classList.toggle('bionic', !!bionic)
    el.classList.toggle('safe', !!safe && !!most)
    const combat = most
      ? left +
        ' of ' +
        most +
        ' HP' +
        (safe ? ', protected' : '') +
        '. This session, ' +
        wins +
        ' KOs, ' +
        deaths +
        ' deaths.' +
        (streak > 1 ? ' Win streak of ' + streak + '.' : '')
      : ''
    el.setAttribute(
      'aria-label',
      [combat, shield && 'Shield ready.', bionic && 'Bionic legs active.'].filter(Boolean).join(' '),
    )
    last = {left, most, safe, wins, deaths, streak, shield, bionic}
  }
}
let glow: Animation | null | undefined
export function struckFrom(angle: number) {
  const el = $('#struck'),
    x = Math.sin(angle),
    y = -Math.cos(angle),
    k = 50 / Math.max(Math.abs(x), Math.abs(y)),
    calm = matchMedia('(prefers-reduced-motion:reduce)').matches
  el.style.background = `radial-gradient(${(16 + 36 * Math.abs(y)).toFixed(1)}% ${(16 + 36 * Math.abs(x)).toFixed(1)}% at ${(50 + x * k).toFixed(1)}% ${(50 + y * k).toFixed(1)}%,#d8301cd0,#d8301c50 45%,transparent)`
  glow?.cancel()
  glow = el.animate(
    calm
      ? [{opacity: 0.4}, {opacity: 0.4, offset: 0.5}, {opacity: 0}]
      : [{opacity: 0}, {opacity: 1, offset: 0.12}, {opacity: 0}],
    {duration: 520, easing: 'ease-out'},
  )
}
export function clearHudTimers() {
  clearTimeout(toastTimer)
  toastTimer = 0
  clearTimeout(hintTimer)
  hintTimer = 0
  glow?.cancel?.()
  glow = null
}
const worn = new WeakMap<HTMLElement, Worn>()
export function dressTag(tag: HTMLElement, {left, most, safe, leader}: Badge) {
  left = clamp(left, 0, most)
  const key = (left < most ? most * 32 + left + 1 : 0) * 4 + (safe ? 2 : 0) + (leader ? 1 : 0)
  let w = worn.get(tag)
  if (!w) worn.set(tag, (w = {key: 0, pips: null, crown: null}))
  if (w.key === key) return
  w.key = key
  tag.classList.toggle('safe', !!safe)
  if (left < most) {
    if (!w.pips) {
      w.pips = document.createElement('span')
      w.pips.className = 'pips'
      tag.append(w.pips)
    }
    pips(w.pips, left, most)
  } else if (w.pips) {
    w.pips.remove()
    w.pips = null
  }
  if (leader && !w.crown) {
    w.crown = document.createElement('span')
    w.crown.className = 'crown'
    tag.prepend(w.crown)
  } else if (!leader && w.crown) {
    w.crown.remove()
    w.crown = null
  }
}

export type Lab = ReturnType<typeof createLab>
export type Marks = ReturnType<typeof createMarks>
export type Nerve = ReturnType<typeof createNerve>

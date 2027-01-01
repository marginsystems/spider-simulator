import {$, show, swap} from './hud.ts'
import {roomOf, OPEN} from './net/wire.ts'
import {HOME, LINKED, PORTAL} from './portal.ts'
import type {LineStatus} from './net/wire.ts'
import type {Screen} from './round.ts'

export interface Kitchen {
  status: LineStatus
  alone?: boolean
  here?: number
  recorded?: number
  bots?: number
}
type Room = string | null | undefined
interface TogetherOptions {
  net: () => Kitchen | null
  change: (room: string) => Promise<void>
  screen: () => Screen
  able?: boolean
}

const WORDS = [
  'amber',
  'apple',
  'apricot',
  'basil',
  'berry',
  'biscuit',
  'brioche',
  'cedar',
  'cider',
  'clover',
  'cocoa',
  'copper',
  'cream',
  'crumb',
  'fig',
  'ginger',
  'hazel',
  'honey',
  'maple',
  'mint',
  'nutmeg',
  'oat',
  'olive',
  'peach',
  'pear',
  'pebble',
  'plum',
  'sage',
  'silk',
  'thyme',
  'toast',
  'walnut',
]
const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'

export const link = (room?: Room) => {
  const name = roomOf(room)
  return (PORTAL && !LINKED ? '' : HOME) + (name === OPEN ? '' : '?room=' + name)
}
export const isPrivate = (room?: Room) => roomOf(room) !== OPEN
export const roomMessage = (room?: Room) => ({owa: 'room', room: isPrivate(room) ? roomOf(room) : ''})
export function privateRoom(random?: () => number) {
  let indices: number[]
  if (!random && globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(9)
    globalThis.crypto.getRandomValues(bytes)
    indices = Array.from(bytes, b => b & 31)
  } else {
    const rng = random || Math.random
    indices = Array.from({length: 9}, () => Math.min(31, Math.max(0, Math.floor(rng() * 32))))
  }
  const word = WORDS[indices[0]]
  const token = indices
    .slice(1)
    .map(i => ALPHABET[i])
    .join('')
  return roomOf(`${word}-${token}`)
}
export function parseRoom(input?: string | null) {
  let raw = String(input ?? '').trim()
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw)) {
    try {
      raw = new URL(raw).searchParams.get('room') || ''
    } catch {
      return ''
    }
  } else {
    const match = /(?:^|[?&])room=([^&#]+)/i.exec(raw)
    if (match) {
      try {
        raw = decodeURIComponent(match[1])
      } catch {
        raw = match[1]
      }
    }
  }
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 30)
    .replace(/^-+|-+$/g, '')
  return slug ? roomOf(slug) : ''
}
export const STORY =
  (PORTAL ? 'Eight legs. One breakfast.' : 'Breakfast on the kitchen table.') + '\nCatch flies. Follow the red thread.'
export const SOFT =
  'This will be slow without your graphics card. Turn on graphics acceleration in your browser’s settings.'
const OVER: Partial<Record<LineStatus, string>> = {
  none: 'Only on Open Web Arcade',
  full: 'It is full right now',
  elsewhere: 'Open in another tab',
  refused: 'It could not be reached',
}
export function company(net: Kitchen | null, room = OPEN) {
  if (!net) return ''
  if (OVER[net.status]) return OVER[net.status]!
  const prefix = net.alone ? 'On your own · ' : isPrivate(room) ? `Room ${roomOf(room)} · ` : ''
  if (net.status === 'connecting') return prefix + 'Opening the kitchen'
  if (net.status === 'offline') return prefix + 'Trying to reconnect'
  const n = net.here!,
    bots = net.bots || 0,
    k = net.recorded! - bots,
    some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`
  if (!n && !net.recorded && net.alone) return 'On your own for now'
  if (!n && bots)
    return prefix + (k > 0 ? `${k} recorded, ${some(bots, 'bot')}` : (net.alone ? '' : 'You and ') + some(bots, 'bot'))
  if (!n && k) return prefix + some(k, 'recorded rival')
  return prefix + (n === 0 ? 'Just you so far' : n === 1 ? '1 other here now' : `${n} others here now`)
}
export const ended = (net: Kitchen | null) => !!OVER[net?.status as LineStatus]

async function copy(text: string) {
  const t = document.createElement('textarea'),
    from = document.activeElement as HTMLElement | null
  t.value = text
  t.readOnly = true
  t.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px'
  document.body.append(t)
  t.select()
  t.setSelectionRange(0, text.length)
  let done = false
  try {
    done = document.execCommand('copy')
  } catch {}
  t.remove()
  from?.focus?.({preventScroll: true})
  return (
    done ||
    !!(await navigator.clipboard?.writeText(text).then(
      () => true,
      () => false,
    ))
  )
}

export function createTogether({net, change, screen, able = true}: TogetherOptions) {
  if (!able) {
    $('#table').hidden = true
    return {open() {}, draw() {}, dispose() {}, step() {}}
  }
  let copied: ReturnType<typeof setTimeout> | 0 = 0,
    elapsed = 0
  $('#table').hidden = false
  $('#story').textContent = STORY
  $('#label').textContent = 'Play'
  const invite = $('#invite')
  show(invite, !PORTAL)
  invite.onclick = async () => {
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && window.self === window.top
    const ok = await copy(local ? new URL('.', location.href).href : link(OPEN))
    swap($('#inviteLabel'), ok ? 'Link copied' : 'Copy unavailable')
    clearTimeout(copied)
    copied = setTimeout(() => swap($('#inviteLabel'), 'Invite a friend'), 2200)
  }
  function draw() {
    const at = net()
    swap($('#company'), company(at) || 'Connecting to the kitchen')
    if (!['menu', 'pause', 'over'].includes(screen())) return
    ;($('#play') as HTMLButtonElement).disabled = at?.status !== 'online' && !ended(at)
    if (ended(at)) swap($('#label'), at!.status === 'none' ? 'Open Web Arcade' : 'Reconnect')
    else if (screen() === 'menu') swap($('#label'), 'Play')
  }
  return {
    draw,
    get room() {
      return OPEN
    },
    async open() {
      await change(OPEN)
      draw()
    },
    dispose() {
      clearTimeout(copied)
    },
    step(dt: number) {
      if ((elapsed += dt) > 0.24) {
        elapsed = 0
        draw()
      }
    },
  }
}

export type Together = ReturnType<typeof createTogether>

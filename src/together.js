// The two ways to play, in the menu: in the open kitchen with everybody who is there, or a hunt alone against the clock.
import {$, flow, show, swap} from './hud.js'
import {roomOf, OPEN} from './net/wire.js'
import {HOME, LINKED, PORTAL} from './portal.js'

const WORDS = ['amber', 'apple', 'apricot', 'basil', 'berry', 'biscuit', 'brioche', 'cedar', 'cider', 'clover', 'cocoa', 'copper', 'cream', 'crumb', 'fig', 'ginger', 'hazel', 'honey', 'maple', 'mint', 'nutmeg', 'oat', 'olive', 'peach', 'pear', 'pebble', 'plum', 'sage', 'silk', 'thyme', 'toast', 'walnut']
const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'

// The link for a friend. Everybody is in the same kitchen, so it only names a room if this is one of its own.
export const link = room => { const name = roomOf(room); return (PORTAL && !LINKED ? '' : HOME) + (name === OPEN ? '' : '?room=' + name) }
export const isPrivate = room => roomOf(room) !== OPEN
export const roomMessage = room => ({owa: 'room', room: isPrivate(room) ? roomOf(room) : ''})
export function privateRoom(random) {
  let indices
  if (!random && globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(9)
    globalThis.crypto.getRandomValues(bytes)
    indices = Array.from(bytes, b => b & 31)
  } else {
    const rng = random || Math.random
    indices = Array.from({length: 9}, () => Math.min(31, Math.max(0, Math.floor(rng() * 32))))
  }
  const word = WORDS[indices[0]]
  const token = indices.slice(1).map(i => ALPHABET[i]).join('')
  return roomOf(`${word}-${token}`)
}
// Accepts a plain room code or a pasted invite URL and normalizes it with roomOf. Returns '' when blank or invalid.
export function parseRoom(input) {
  let raw = String(input ?? '').trim()
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw)) {
    try { raw = new URL(raw).searchParams.get('room') || '' } catch { return '' }
  } else {
    const match = /(?:^|[?&])room=([^&#]+)/i.exec(raw)
    if (match) {
      try { raw = decodeURIComponent(match[1]) } catch { raw = match[1] }
    }
  }
  const slug = raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30).replace(/^-+|-+$/g, '')
  return slug ? roomOf(slug) : ''
}
export const STORY = (PORTAL ? 'Eight legs. One breakfast.' : 'One kitchen, open to everybody.') + '\nHunt flies. Pounce on rivals. Level up.'
const OVER = {none: 'Only on Open Web Arcade', full: 'It is full right now', elsewhere: 'Open in another tab', refused: 'It could not be reached'}
// Who is there, in a few words. `net` is null for who hunts alone.
export function company(net, room = OPEN) {
  if (!net) return ''
  if (OVER[net.status]) return OVER[net.status]
  const prefix = isPrivate(room) ? `Room ${roomOf(room)} · ` : ''
  if (net.status === 'connecting') return prefix + 'Opening the kitchen'
  if (net.status === 'offline') return prefix + 'Trying to reconnect'
  const n = net.here, bots = net.bots || 0, k = net.recorded - bots, some = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`
  if (!n && bots) return prefix + (k > 0 ? `${k} recorded, ${some(bots, 'bot')}` : `You and ${some(bots, 'bot')}`)
  if (!n && k) return prefix + some(k, 'recorded rival')
  return prefix + (n === 0 ? 'Just you so far' : n === 1 ? '1 other here now' : `${n} others here now`)
}
export const ended = net => !!OVER[net?.status]

// The game may sit in a frame that has no right to the clipboard, and there only this old way works.
async function copy(text) {
  const t = document.createElement('textarea'), from = document.activeElement; t.value = text; t.readOnly = true; t.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px'; document.body.append(t); t.select(); t.setSelectionRange(0, text.length)
  let done = false; try { done = document.execCommand('copy') } catch {} t.remove(); from?.focus?.({preventScroll: true})
  return done || !!await navigator.clipboard?.writeText(text).then(() => true, () => false)
}

// screen() names the one that is open, net() is the kitchen, change(room) goes there, or away from it with null. start() begins.
export function createTogether({room, able, screen, net, change, start}) {
  const alone = $('#story').textContent, hunt = $('#label').textContent
  const dialog = $('#rooms'), roomBtn = $('#privateRoom'), createBtn = $('#roomCreate'), form = $('#roomForm'), codeInput = $('#roomCode'), errorEl = $('#roomError'), publicBtn = $('#roomPublic'), statusEl = $('#roomCurrent'), closeBtn = $('#roomsBack')
  let current = roomOf(room), busy = false, last = 0, why = '', copied = 0
  $('#table').hidden = !able
  if (able) {
    $('#story').textContent = STORY; $('#label').textContent = 'Play'; $('#togetherLabel').textContent = 'Timed hunt'
    show($('#invite'), !PORTAL); if (roomBtn) show(roomBtn, !PORTAL)
  } // while it loads nobody sees them change
  function syncDialog() {
    if (!dialog) return
    const connected = !!net() || busy
    const priv = connected && isPrivate(current)
    if (statusEl) statusEl.textContent = !connected ? 'Not connected to a kitchen' : priv ? `In private room: ${current}` : 'In the public open kitchen'
    if (publicBtn) publicBtn.hidden = !priv
  }
  function draw() {
    if (!able) return
    const at = busy ? {status: 'connecting'} : net()
    swap($('#company'), at ? company(at, current) : why)
    swap($('#togetherLabel'), at ? 'Timed hunt' : PORTAL ? 'Kitchen hunt' : 'Open kitchen')
    show($('#invite'), !!at && !PORTAL)
    if (roomBtn) show(roomBtn, !PORTAL)
    syncDialog()
    if (screen() !== 'menu') return
    const text = at ? STORY : alone; if ($('#story').textContent !== text) flow($('#menu'), () => { swap($('#story'), text); swap($('#label'), at ? 'Play' : hunt) })
  }
  function notifyRoom(next) {
    if (!able) return
    try { if (typeof window !== 'undefined' && window.parent && window.parent !== window) window.parent.postMessage(roomMessage(next), '*') } catch {}
  }
  async function go(there) {
    why = ''; busy = there; draw()
    try { await change(there ? current : null) } catch (e) { console.error(e); why = OVER.refused } finally { busy = false }
    draw(); return !why
  }
  async function switchRoom(next) {
    if (busy) return false
    current = roomOf(next)
    const ok = await go(true)
    if (!ok && !net()) { current = OPEN; draw() }
    notifyRoom(current)
    return ok
  }
  async function invite() {
    clearTimeout(copied); const done = await copy(link(current))
    if (done) { swap($('#inviteLabel'), 'Link copied'); copied = setTimeout(() => swap($('#inviteLabel'), 'Invite a friend'), 2200) } else if (screen() === 'menu') flow($('#menu'), () => swap($('#story'), link(current))) // to copy by hand
  }
  function openRooms() {
    if (!dialog || busy || !able) return
    if (dialog.open) return dialog.close()
    if (!['menu', 'pause', 'over'].includes(screen())) return
    if (errorEl) errorEl.textContent = ''
    if (codeInput) codeInput.value = isPrivate(current) ? current : ''
    syncDialog()
    dialog.showModal()
  }
  if (roomBtn) roomBtn.onclick = openRooms
  if (closeBtn) closeBtn.onclick = () => dialog?.close()
  if (createBtn) createBtn.onclick = async () => {
    if (busy) return
    const next = privateRoom()
    dialog?.close()
    if (await switchRoom(next)) invite()
  }
  if (publicBtn) publicBtn.onclick = async () => {
    if (busy) return
    dialog?.close()
    await switchRoom(OPEN)
  }
  if (form) form.onsubmit = async e => {
    e.preventDefault()
    if (busy) return
    const target = parseRoom(codeInput?.value)
    if (!target) {
      if (errorEl) errorEl.textContent = 'Enter a room code or invite link.'
      codeInput?.focus()
      return
    }
    if (errorEl) errorEl.textContent = ''
    dialog?.close()
    await switchRoom(target)
  }
  // The other way to play, at once.
  $('#together').onclick = async () => {
    if (busy) return
    const entering = !net()
    if (!await go(entering)) return
    if (!entering) { current = OPEN; notifyRoom(OPEN); draw() }
    start()
  }
  $('#invite').onclick = invite
  return {
    draw,
    get openDialog() { return !!dialog?.open },
    get room() { return current },
    open: async () => { if (able) await go(true) },
    dispose() { clearTimeout(copied); copied = 0; if (dialog?.open) dialog.close() },
    // Looks now and then. A kitchen that is gone for good is left when nobody is hunting in it, and Play is the timed hunt again.
    step(real) {
      if (!able || (last += real) < .4 || busy || dialog?.open || ['play', 'pause', 'loading', 'notes', 'coats', 'spider'].includes(screen())) return; last = 0
      if (ended(net())) { why = company(net()); current = OPEN; change(null); notifyRoom(current); draw() }
      if (net()) swap($('#company'), company(net(), current))
    }
  }
}

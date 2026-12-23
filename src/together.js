// The shared table, in the menu: sit down at it, send a friend the link, or go back to hunting alone.
import {$, flow, show, swap} from './hud.js'
import {worldOf} from './net/wire.js'

// The link to a table, with its name the way the server knows it, so everyone who opens it ends up at the same one.
export const link = room => 'https://openwebarcade.com/games/spider-simulator?room=' + worldOf(room)
export const STORY = 'Everyone here hunts the same flies.\nPoints stay off the leaderboard.'
const OVER = {none: 'The table is only on Open Web Arcade', full: 'Every table is full right now', elsewhere: 'You are at this table in another tab', refused: 'The table could not be reached'}
// How the table is, in a few words. `net` is null for who hunts alone.
export function company(net) {
  if (!net) return ''
  if (net.status === 'connecting') return 'Finding the table'
  if (net.status === 'offline') return 'Trying to reconnect'
  if (OVER[net.status]) return OVER[net.status]
  const n = [...net.rivals.values()].filter(r => !r.recorded).length, k = net.recorded
  if (!n && k) return k === 1 ? '1 recorded rival' : `${k} recorded rivals`
  return n === 0 ? 'Just you so far' : n === 1 ? '1 other player here' : `${n} other players here`
}
export const ended = net => !!OVER[net?.status]

// The game may sit in a frame that has no right to the clipboard, and there only this old way works.
async function copy(text) {
  const t = document.createElement('textarea'), from = document.activeElement; t.value = text; t.readOnly = true; t.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px'; document.body.append(t); t.select(); t.setSelectionRange(0, text.length)
  let done = false; try { done = document.execCommand('copy') } catch {} t.remove(); from?.focus?.({preventScroll: true})
  return done || !!await navigator.clipboard?.writeText(text).then(() => true, () => false)
}

// screen() names the one that is open, net() is the table, change(room) sits down at one, or gets up with null.
export function createTogether({room, able, screen, net, change}) {
  const table = worldOf(room), alone = $('#story').textContent; let busy = false, last = 0, why = '', copied = 0
  $('#table').hidden = !able
  function draw() {
    const at = net() || busy && {status: 'connecting'}; swap($('#company'), at ? company(at) : why); swap($('#togetherLabel'), at ? 'Hunt alone' : 'Play together'); show($('#invite'), !!at)
    const text = at ? STORY : alone; if (screen() === 'menu' && $('#story').textContent !== text) flow($('#menu'), () => swap($('#story'), text))
  }
  async function press() {
    if (busy) return; const sitting = !net(); why = ''
    if (sitting) { busy = true; draw() }
    try { await change(sitting ? table : null) } catch (e) { console.error(e); why = OVER.refused } finally { busy = false }
    draw()
  }
  async function invite() {
    clearTimeout(copied); const done = await copy(link(table))
    if (done) { swap($('#inviteLabel'), 'Link copied'); copied = setTimeout(() => swap($('#inviteLabel'), 'Invite a friend'), 2200) } else if (screen() === 'menu') flow($('#menu'), () => swap($('#story'), link(table))) // to copy by hand
  }
  $('#together').onclick = press; $('#invite').onclick = invite
  return {
    draw,
    // In the pause there is no getting up: the round goes on.
    place(kind) { $('#table').hidden = !able || kind === 'pause' },
    // Looks now and then. A table that is gone for good is left between two rounds, so points count again.
    step(real) {
      if (!able || (last += real) < .4 || busy || screen() === 'play' || screen() === 'pause') return; last = 0
      if (ended(net())) { why = company(net()); change(null) }
      if (net()) { swap($('#company'), company(net())) } else if ($('#invite').hidden === false) draw()
    }
  }
}

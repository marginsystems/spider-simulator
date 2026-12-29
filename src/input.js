// Keys, mouse, touch and stick. This only finds out what the player wants and passes it on through `on`; the game decides what comes of it.
import {Vector2} from 'three'
import {$} from './hud.js'
import {REMIX} from './remix.config.js'

// screen() names the one that is open. `free`: the mouse is never caught, for tests.
export function createInput({screen, orbit, coarse, free, on}) {
  const keys = new Set(), stick = new Vector2(), ends = new AbortController(), {signal} = ends; let dragging = null
  const lock = () => { if (!coarse && !free) try { $('#world').requestPointerLock?.()?.catch?.(() => {}) } catch {} }
  addEventListener('keydown', e => {
    if (screen() === 'skills') {
      if (e.code === 'KeyK' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) on.skills()
      return
    }
    if (screen() === 'rooms' || screen() === 'photo' || document.activeElement?.matches('input,textarea')) return
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && (screen() === 'play' || !document.activeElement?.matches('button'))) e.preventDefault()
    if (e.repeat) return
    keys.add(e.code)
    if (e.code === 'KeyM') on.sound()
    else if (e.code === 'KeyX') on.shut()
    else if (e.code === 'KeyJ' && !e.ctrlKey && !e.metaKey && !e.altKey) on.journal()
    else if (e.code === 'KeyK' && !e.ctrlKey && !e.metaKey && !e.altKey) on.skills()
    else if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey && !e.altKey) on.coats()
    else if (screen() === 'coats') {
      const by = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -6, ArrowDown: 6}[e.code]
      if (by) on.browse(by)
      else if (e.code === 'Escape') on.coats()
    }
    else if (screen() === 'spider') { if (e.code === 'Escape') on.journal(); else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') orbit.push(e.code === 'ArrowLeft' ? -2.4 : 2.4) }
    else if (screen() === 'notes') { if (e.code === 'ArrowLeft') on.leaf(-1); else if (e.code === 'ArrowRight') on.leaf(1); else if (e.code === 'Escape') on.close() }
    else if (screen() === 'play') { if (e.code === 'Space') on.leap(true); else if (e.code === 'KeyE') on.eyes(1); else if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey && !e.altKey) on.weave(true); else if (e.code === 'KeyQ') on.signal(1); else if (/^Digit[1-4]$/.test(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) on.signal(Number(e.code.at(-1))); else if (e.code === 'Escape' || e.code === 'KeyP') on.pause() }
    else if (screen() === 'pause' && e.code === 'KeyR') on.restart()
    else if ((screen() === 'menu' || screen() === 'loading') && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) orbit.push(e.code === 'ArrowLeft' ? -2.4 : 2.4)
    else if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR' && screen() === 'over') && !$('#play').disabled && document.activeElement !== $('#play') && !document.activeElement?.matches('#sound,#open,#again,#together,#invite,#privateRoom,#shut,#collection,#skills,#tips,#mySpider,#dailyHint')) on.begin()
  }, {signal})
  addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') on.leap(false); if (e.code === 'KeyE') on.eyes(0); if (e.code === 'KeyF') on.weave(false) }, {signal})
  { const b = $('#eyes'), hold = down => { b.classList.toggle('down', down); on.eyes(down ? 1 : 0) }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); hold(true) }, {signal}); b.addEventListener('lostpointercapture', () => hold(false), {signal}) }
  // At once, not as a click: while the other thumb is on the stick a phone sends none.
  $('#shut').addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { e.preventDefault(); on.shut() } }, {signal})
  const away = () => { keys.clear(); on.eyes(0); on.weave(false); on.pause(); on.leap(false) } // paused first, or letting go would leap
  addEventListener('blur', away, {signal})
  document.addEventListener('visibilitychange', () => { if (document.hidden) away() }, {signal}) // a phone does not always say blur
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && screen() === 'play' && !coarse && !free) on.pause() }, {signal})
  addEventListener('pointermove', e => { on.point(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); if (screen() !== 'play') return; if (document.pointerLockElement) on.look(e.movementX, e.movementY, .0023); else if (dragging && dragging.id === e.pointerId) { on.look(e.clientX - dragging.x, e.clientY - dragging.y, coarse ? .006 : .004); dragging.x = e.clientX; dragging.y = e.clientY } }, {signal})
  // In the menu and the notebook a drag anywhere but on a button turns the animal.
  const lobby = () => ['menu', 'loading', 'notes', 'coats', 'spider', 'over'].includes(screen())
  addEventListener('pointerdown', e => { if (!lobby() || e.button || e.target.closest?.('button,a,#ledger')) return; orbit.grab(e); document.body.classList.add('turning') }, {signal})
  addEventListener('pointermove', e => orbit.move(e), {signal})
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { orbit.drop(e); if (!orbit.held()) document.body.classList.remove('turning') }, {signal})
  addEventListener('blur', () => { orbit.release(); document.body.classList.remove('turning') }, {signal})
  addEventListener('wheel', e => { if (lobby() && !e.target.closest?.('#ledger')) orbit.closer(-e.deltaY * (e.deltaMode ? 16 : 1) * .0016) }, {passive: true, signal})
  $('#world').addEventListener('pointerdown', e => { if (screen() !== 'play') return; if (!coarse && !document.pointerLockElement) lock(); dragging = {id: e.pointerId, x: e.clientX, y: e.clientY} }, {signal})
  addEventListener('pointerup', e => { if (dragging?.id === e.pointerId) dragging = null }, {signal})
  const pad = $('#stick'), nub = pad.firstElementChild
  const steer = e => { const r = pad.getBoundingClientRect(); stick.set((e.clientX - r.left - r.width / 2) / 40, -(e.clientY - r.top - r.height / 2) / 40).clampLength(0, 1); nub.style.transform = `translate(${stick.x * 34}px,${-stick.y * 34}px)` }
  pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); steer(e) }, {signal}); pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) steer(e) }, {signal}); pad.addEventListener('lostpointercapture', () => { stick.set(0, 0); nub.style.transform = '' }, {signal})
  $('#leap').addEventListener('pointerdown', e => { e.preventDefault(); $('#leap').setPointerCapture(e.pointerId); on.leap(true) }, {signal}); $('#leap').addEventListener('lostpointercapture', () => on.leap(false), {signal})
  // Act on contact even if the other thumb holds Pounce or the stick. Holding on keeps the front legs out for the strand.
  // A primary finger may also generate a click. Reserve that for the
  // mouse, keyboard and assistive technology.
  const weave = $('#weave')
  let tapped = false
  weave.addEventListener('pointerdown', e => {
    tapped = e.pointerType !== 'mouse'
    if (!tapped) return
    e.preventDefault()
    if (screen() !== 'play') return
    weave.setPointerCapture(e.pointerId); on.weave(true)
  }, {signal})
  weave.addEventListener('lostpointercapture', () => on.weave(false), {signal})
  weave.addEventListener('click', e => {
    weave.blur()
    if (tapped && e.detail) return
    if (screen() === 'play') { on.weave(true); on.weave(false) }
  }, {signal})
  const down = (a, b) => keys.has(a) || keys.has(b) ? 1 : 0
  return {
    keys, lock,
    // Everything let go, when a menu opens.
    clear() { keys.clear(); stick.set(0, 0) },
    dispose() { if (ends.signal.aborted) return; ends.abort(); keys.clear(); stick.set(0, 0); dragging = null },
    // Which way to walk, x right and y ahead, 1 at most. Shift stalks.
    way(out) { out.set(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown')).add(stick).clampLength(0, 1); return keys.has('ShiftLeft') || keys.has('ShiftRight') ? out.multiplyScalar(REMIX.spider.stalk) : out }
  }
}

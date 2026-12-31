// Keys, mouse, touch and stick. This only finds out what the player wants and passes it on through `on`; the game decides what comes of it.
import {Vector2} from 'three'
import {$} from './hud.js'
import {REMIX} from './remix.config.js'

// screen() names the one that is open. `free`: the mouse is never caught, for tests.
export function createInput({screen, orbit, coarse, free, on}) {
  const keys = new Set(), stick = new Vector2(), ends = new AbortController(), {signal} = ends
  const pad = $('#stick'), nub = pad.firstElementChild, pounce = $('#leap')
  let dragging = null, steering = null, aiming = null
  const lock = () => { if (!coarse && !free) try { $('#world').requestPointerLock?.()?.catch?.(() => {}) } catch {} }
  addEventListener('keydown', e => {
    if (screen() === 'skills') {
      if (e.code === 'KeyK' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) on.skills()
      return
    }
    if (screen() === 'rooms' || screen() === 'photo' || screen() === 'home' || document.activeElement?.matches('input,textarea')) return
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && (screen() === 'play' || !document.activeElement?.matches('button'))) e.preventDefault()
    if (e.repeat) return
    keys.add(e.code)
    if (e.code === 'KeyM') on.sound()
    else if (e.code === 'KeyX') on.shut()
    else if (e.code === 'KeyJ' && !e.ctrlKey && !e.metaKey && !e.altKey) on.journal()
    else if (e.code === 'KeyN' && !e.ctrlKey && !e.metaKey && !e.altKey) on.nest?.()
    else if (screen() === 'play' && e.code === 'KeyV' && !e.ctrlKey && !e.metaKey && !e.altKey) on.wear?.()
    else if (e.code === 'KeyK' && !e.ctrlKey && !e.metaKey && !e.altKey) on.skills()
    else if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey && !e.altKey) on.coats()
    else if (screen() === 'coats') {
      const by = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -6, ArrowDown: 6}[e.code]
      if (by) on.browse(by)
      else if (e.code === 'Escape') on.coats()
    }
    else if (screen() === 'spider') { if (e.code === 'Escape') on.journal(); else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') orbit.push(e.code === 'ArrowLeft' ? -2.4 : 2.4) }
    else if (screen() === 'notes') { if (e.code === 'ArrowLeft') on.leaf(-1); else if (e.code === 'ArrowRight') on.leaf(1); else if (e.code === 'Escape') on.close() }
    else if (screen() === 'play') { if (e.code === 'Space' && !aiming) on.leap(true); else if (e.code === 'KeyE') on.eyes(1); else if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey && !e.altKey) on.weave(true); else if (e.code === 'KeyQ') on.signal(1); else if (/^Digit[1-4]$/.test(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) on.signal(Number(e.code.at(-1))); else if (e.code === 'Escape' || e.code === 'KeyP') on.pause() }
    else if (screen() === 'pause' && e.code === 'KeyR') on.restart()
    else if ((screen() === 'menu' || screen() === 'loading') && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) orbit.push(e.code === 'ArrowLeft' ? -2.4 : 2.4)
    else if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR' && screen() === 'over') && !$('#play').disabled && document.activeElement !== $('#play') && !document.activeElement?.matches('#sound,#open,#again,#together,#invite,#privateRoom,#shut,#collection,#skills,#tips,#mySpider,#dailyHint,#nestShortcut')) on.begin()
  }, {signal})
  addEventListener('keyup', e => { const held = keys.delete(e.code); if (e.code === 'Space' && held && !aiming) on.leap(false); if (e.code === 'KeyE') on.eyes(0); if (e.code === 'KeyF') on.weave(false) }, {signal})
  { const b = $('#eyes'), hold = down => { b.classList.toggle('down', down); on.eyes(down ? 1 : 0) }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); hold(true) }, {signal}); b.addEventListener('lostpointercapture', () => hold(false), {signal}) }
  // At once, not as a click: while the other thumb is on the stick a phone sends none.
  $('#shut').addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { e.preventDefault(); on.shut() } }, {signal})
  const away = () => { clear(); on.eyes(0); on.weave(false); on.pause('auto') }
  addEventListener('blur', away, {signal})
  document.addEventListener('visibilitychange', () => { if (document.hidden) away() }, {signal}) // a phone does not always say blur
  // While Chrome is capturing the mouse it can send a move from the Play
  // button to (0, 0) with pointerLockElement already set. Wait for the
  // change event before treating relative motion as a look around.
  let captured = false
  document.addEventListener('pointerlockchange', () => {
    captured = document.pointerLockElement === $('#world')
    if (!document.pointerLockElement && screen() === 'play' && !coarse && !free) on.pause('auto')
  }, {signal})
  addEventListener('pointermove', e => {
    on.point(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1)
    if (screen() !== 'play') return
    if (document.pointerLockElement) {
      if (captured) on.look(e.movementX, e.movementY, .0023)
    } else if (dragging && dragging.id === e.pointerId) {
      on.look(e.clientX - dragging.x, e.clientY - dragging.y, coarse ? .006 : .004)
      dragging.x = e.clientX; dragging.y = e.clientY
    }
  }, {signal})
  // In the menu and the notebook a drag anywhere but on a button turns the animal.
  const lobby = () => ['menu', 'loading', 'notes', 'coats', 'spider', 'over'].includes(screen())
  addEventListener('pointerdown', e => { if (!lobby() || e.button || e.target.closest?.('button,a,#ledger')) return; orbit.grab(e); document.body.classList.add('turning') }, {signal})
  addEventListener('pointermove', e => orbit.move(e), {signal})
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { orbit.drop(e); if (!orbit.held()) document.body.classList.remove('turning') }, {signal})
  addEventListener('blur', () => { orbit.release(); document.body.classList.remove('turning') }, {signal})
  addEventListener('wheel', e => { if (lobby() && !e.target.closest?.('#ledger')) orbit.closer(-e.deltaY * (e.deltaMode ? 16 : 1) * .0016) }, {passive: true, signal})
  $('#world').addEventListener('pointerdown', e => { if (screen() !== 'play') return; if (!coarse && !document.pointerLockElement) lock(); dragging = {id: e.pointerId, x: e.clientX, y: e.clientY} }, {signal})
  const endsTouch = ['pointerup', 'pointercancel', 'lostpointercapture']
  for (const type of endsTouch) addEventListener(type, e => { if (dragging?.id === e.pointerId) dragging = null }, {signal})

  // Work in the unscaled 112 px pad, even on a small phone. The first half
  // of the throw is for creeping up on a fly, the rim still gives full speed.
  function rest() { steering = null; stick.set(0, 0); nub.style.transform = '' }
  function steer(e) {
    if (e.pointerId !== steering) return
    const r = pad.getBoundingClientRect()
    if (!r.width || !r.height || screen() !== 'play') return rest()
    stick.set(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY).multiplyScalar(112 / r.width)
    const d = Math.min(38, stick.length()), slow = REMIX.spider.stalk
    if (d <= 4) { stick.set(0, 0); nub.style.transform = ''; return }
    stick.setLength(Math.min(d, 34))
    nub.style.transform = `translate(${stick.x}px,${-stick.y}px)`
    stick.setLength(d <= 22 ? slow * (d - 4) / 18 : slow + (1 - slow) * (d - 22) / 16)
  }
  pad.addEventListener('pointerdown', e => {
    if (steering !== null || screen() !== 'play') return
    pad.setPointerCapture(e.pointerId); steering = e.pointerId; steer(e)
  }, {signal})
  pad.addEventListener('pointermove', steer, {signal})
  for (const type of endsTouch) pad.addEventListener(type, e => { if (steering === e.pointerId) rest() }, {signal})

  // The thumb holding Pounce can also turn the view. Ignore the first
  // five pixels of a press so resting a thumb does not spoil a good aim.
  pounce.addEventListener('pointerdown', e => {
    if (aiming || screen() !== 'play') return
    e.preventDefault(); pounce.setPointerCapture(e.pointerId)
    aiming = {id: e.pointerId, x: e.clientX, y: e.clientY, moved: false}
    if (!keys.has('Space')) on.leap(true)
  }, {signal})
  function aim(e) {
    if (aiming?.id !== e.pointerId || screen() !== 'play' || e.pointerType === 'mouse') return
    const dx = e.clientX - aiming.x, dy = e.clientY - aiming.y, distance = Math.hypot(dx, dy)
    const slack = aiming.moved ? 0 : 5
    if (distance <= slack) return
    on.look(dx, dy, .006 * (1 - slack / distance))
    aiming.x = e.clientX; aiming.y = e.clientY; aiming.moved = true
  }
  pounce.addEventListener('pointermove', aim, {signal})
  for (const type of endsTouch) pounce.addEventListener(type, e => {
    if (aiming?.id !== e.pointerId) return
    const fire = type === 'pointerup' && screen() === 'play'
    if (fire) aim(e)
    aiming = null // releasing capture after pointerup must not cancel the jump
    if (!keys.has('Space')) { if (fire) on.leap(false); else on.cancelLeap() }
  }, {signal})
  function clear() {
    if (aiming || keys.has('Space')) on.cancelLeap()
    aiming = dragging = null; keys.clear(); rest()
  }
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
    clear,
    dispose() { if (ends.signal.aborted) return; ends.abort(); clear() },
    // Which way to walk, x right and y ahead, 1 at most. Shift stalks.
    way(out) { out.set(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown')).add(stick).clampLength(0, 1); return keys.has('ShiftLeft') || keys.has('ShiftRight') ? out.multiplyScalar(REMIX.spider.stalk) : out }
  }
}

// A player owns one strand. Wall time keeps the countdown independent of
// pounce slow motion and prevents background tabs from banking extra time.
// Hopping off and catching it again never winds the clock back.
import {REACH} from './line-path.js'
import {GRAB} from './silk-ride.js'
export const WEAVE_LEVEL = 3, LIFE = 45, COOLDOWN = 10
export const GRACE = 3 // s a strand still holds the spider that is on it after its time is up. Others drop a rider without a line after 5 s, see net/lines.js.
const SPRING = 'cubic-bezier(.22,1.18,.36,1)'
const near = Math.max(GRAB, .05) // m: from here on a strand lights up for a spider in the air

export function createReturnLine({player, skills, button, toast, sound, hint = () => {}, touch = false, now = () => performance.now() / 1000}) {
  const label = button.querySelector('strong'), timer = button.querySelector('small'), key = button.querySelector('kbd')
  const feel = {at: null, k: 0} // what its front legs reach for in the air
  let path = null, drawn = null, end = 0, replace = 0, last = '', armed = false, held = false, taught = 0, told = 0, was = null, warned = 0
  const unlocked = () => skills.level >= WEAVE_LEVEL
  const set = value => { player.weave = armed = value }
  function gone() { if (player.riding && player.drop()) sound('snapped'); path?.sway.free(); path = drawn = player.line = null; warned = 0 }
  function clear() {
    path = drawn = was = player.line = null
    end = replace = warned = 0; held = false
    set(false); player.reach(false)
    button.hidden = true
  }
  function expire(t) {
    if (!path || t < end) return
    // It gives way under whoever is still on it, a moment later than it fades for a new trip.
    if (!player.riding || t >= end + GRACE) gone()
  }
  // How far along the strand it could take hold from where it stands, or -1.
  function anchor() {
    if (!path || player.mode !== 'ground' || player.charging || player.fire || player.down || player.climb) return -1
    const {d, a} = path.sway.near(player.pos, player.pos); return d <= REACH ? a : -1
  }
  // Pressed: from the ground onto the strand, or the next pounce spins a new one. In the air it feels for the strand as long as it is held.
  function press() {
    held = true
    if (!unlocked()) { toast('Silk lines unlock at level 3'); return }
    const t = now(); expire(t)
    if (player.mode !== 'silk') player.reach(true)
    if (player.mode !== 'ground' || player.down || player.fire || player.climb) return
    if (armed) { set(false); return }
    if (anchor() >= 0) {
      if (player.ride(path)) sound('grip', 1); else toast('No room to climb on here')
      return
    }
    if (t < replace) { toast('Your line is still fresh'); return }
    set(true)
    toast(path ? 'Pounce to replace your line' : 'Pounce to spin a silk line')
  }
  function release() { held = false; player.reach(false) }
  function woven(route) {
    const t = now()
    if (!route) { toast('No clear path · Try a longer jump'); return false }
    path?.sway.free(); path = player.line = route; warned = 0
    end = t + LIFE
    replace = t + COOLDOWN
    drawn = {local: true, sway: route.sway, points: route.points, normals: route.normals, grip: null, glow: 0, at: route.points[0].clone(), age: 0, left: LIFE}
    route.sway.pluck(route.length / 2, {x: 0, y: -.12, z: 0}); sound('thwip')
    toast(touch ? 'Line set · Tap to climb' : 'Line set · F to climb')
    return true
  }
  function display(name, seconds, active, disabled) {
    const shown = !button.hidden; button.hidden = false
    const state = name + seconds + active + disabled + armed
    if (last === state) return
    last = state
    const other = label.textContent !== name, size = shown && other && button.animate && !matchMedia('(prefers-reduced-motion:reduce)').matches && [button.offsetWidth, button.offsetHeight]
    label.textContent = name
    timer.hidden = !seconds
    if (key) key.hidden = touch || !!player.riding // it does nothing up there
    timer.textContent = seconds ? seconds + 's' : ''
    button.setAttribute('aria-pressed', String(armed || held && player.mode === 'air'))
    button.disabled = disabled
    button.classList.toggle('lit', active)
    button.classList.toggle('fading', seconds > 0 && seconds <= 5)
    // The button grows to the new word, which rises into its place.
    if (size) {
      const how = {duration: 420, easing: SPRING}
      button.animate([{width: size[0] + 'px', height: size[1] + 'px'}, {width: button.offsetWidth + 'px', height: button.offsetHeight + 'px'}], how)
      label.animate([{opacity: 0, transform: 'translateY(6px)'}, {opacity: 1, transform: 'none'}], how)
    }
  }
  function frame(net, playing, dt = 0) {
    const t = now()
    expire(t)
    if (!playing && (armed || held)) { set(false); release() }
    let close = -1, reach = 0
    if (drawn) {
      const {sway} = path, riding = player.riding, spot = riding ? -1 : anchor()
      drawn.left = Math.max(0, end - t)
      drawn.age = LIFE - Math.max(0, end - t)
      drawn.grip = riding?.grip || null
      // In reach it lights up where the claws would take hold.
      let k = 0
      if (spot >= 0) { close = spot; sway.at(spot, drawn.at); k = 1 }
      else if (player.mode === 'air' && !player.down) { const n = sway.near(player.pos, player.pos); if (n.d < near) { sway.at(n.a, drawn.at); k = 1 - n.d / near * .5; if (player.grab) reach = Math.min(1, (near - n.d) / .02); if (n.d < GRAB) close = n.a } }
      feel.at = drawn.at
      drawn.glow += (k - drawn.glow) * (1 - Math.exp(-dt * 11))
      // Its last seconds: it creaks and shivers, faster and faster.
      const left = end + GRACE - t
      if (riding && end - t < 5 && playing) { if (!warned) { warned = left; toast('Your line is giving way'); hint('') } if (warned - left > .28 + left * .11) { warned = left; sway.pluck(riding.distance, {x: (Math.random() - .5) * .1, y: -.09, z: (Math.random() - .5) * .1}); sound('creak', 1 - left / 8) } }
      sway.step(dt); if (player.tether && player.leaping && !riding) sway.at(player.tether, player.tie) // the thread of a leap from the strand moves with it
    }
    feel.k += (reach - feel.k) * (1 - Math.exp(-dt * 24))
    // The first two times it says how.
    if (player.riding && !was && playing && taught < 2) { taught++; hint(touch ? 'Stick up or down to climb · Let go to hang · Hold Pounce to leap off' : 'W up · S down · Let go to hang · Hold Space to leap off', 6500) }
    if (was && !player.riding && player.leaping && playing && told < 2) { told++; hint(touch ? 'Hold Grab in the air to catch your line again' : 'Hold F in the air to catch your line again', 3500) }
    was = player.riding
    net?.showLine(path, drawn?.left || 0)
    if (!net || !playing || !unlocked()) button.hidden = true
    else {
      const seconds = Math.ceil(drawn?.left || 0)
      if (player.riding) display(seconds ? 'On silk' : 'Breaking', seconds, true, false)
      else if (armed) display('Ready', 0, true, false)
      else if (player.mode === 'air' && path && !player.down) display(held ? 'Reaching' : touch ? 'Grab' : 'Hold to grab', seconds, close >= 0 || held, false)
      else if (close >= 0) display(path.rise * (close < path.length / 2 ? 1 : -1) > .1 ? 'Climb' : 'Ride', seconds, true, false)
      else if (t < replace) display('Line', seconds, false, false)
      else display(path ? 'Reweave' : 'Weave', seconds, false, false)
    }
    return drawn
  }
  return {press, release, frame, clear, woven, launched() { armed = false }, get path() { return path }, get feel() { return feel.at && feel.k > .02 && !player.riding ? feel : null }}
}

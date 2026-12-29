// A player owns one strand. Wall time keeps the countdown independent of
// pounce slow motion and prevents background tabs from banking extra time.
// Hopping off and catching it again never winds the clock back.
import {REACH} from './line-path.js'
import {GRAB} from './silk-ride.js'
export const WEAVE_LEVEL = 3, LIFE = 45, COOLDOWN = 10
export const GRACE = 3 // s a strand still holds the spider that is on it after its time is up. Others drop a rider without a line after 5 s, see net/lines.js.
const SPRING = 'cubic-bezier(.22,1.18,.36,1)'
const near = Math.max(GRAB, .05) // m: from here on a strand lights up for a spider in the air

// What a hint says about silk, with keys and with thumbs. The game check measures these against everything else on the screen.
export const SAY = {
  ride: ['W up · S down · Let go to hang · Hold Space to leap off', 'Stick up or down to climb · Let go to hang · Hold Pounce to leap off'].map(t => t.replace(/ ·/g, '\u00a0·').replace('Let go to hang', 'Let\u00a0go\u00a0to\u00a0hang')), // no line starts with a dot
  grab: ['Hold F in the air to catch any silk line', 'Hold Grab in the air to catch any silk line']
}

export function createReturnLine({player, skills, button, toast, sound, hint = () => {}, touch = false, now = () => performance.now() / 1000}) {
  const label = button.querySelector('strong'), timer = button.querySelector('small'), key = button.querySelector('kbd')
  const feel = {at: null, k: 0} // what its front legs reach for in the air
  let path = null, drawn = null, end = 0, replace = 0, last = '', armed = false, held = false, taught = 0, told = 0, was = null, warned = 0
  const unlocked = () => skills.level >= WEAVE_LEVEL
  const set = value => { player.weave = armed = value }
  const routes = new WeakMap()
  let shared = []
  function snap() { if (player.drop()) sound('snapped') }
  function gone() {
    if (player.riding?.path === path) snap()
    path?.sway.free(); path = drawn = player.line = null
  }
  function clear() {
    if (player.riding) player.drop()
    shared = []; player.shared.length = 0
    path = drawn = was = player.line = null
    end = replace = warned = 0; held = false
    set(false); player.reach(false)
    button.hidden = true
  }
  function expire(t) {
    if (!path || t < end) return
    // During the last shiver existing riders can finish, but no one can board.
    player.lineClosing = true
    if (t >= end + GRACE || !(path.sway.loaded || player.riding?.path === path || drawn.grip)) gone()
  }
  // Called before motion. Check the knots and sweep a body against our
  // kitchen once per nearby strand, never on every network heartbeat.
  function sync(net) {
    expire(now())
    shared = net?.lines || []
    player.shared.length = 0
    const ride = player.riding
    if (ride && ride.path !== path && !shared.some(line => line.sway === ride.line)) snap()
    if (!unlocked()) return
    for (const line of shared) {
      if (line.left <= 0) continue
      if (!routes.has(line)) {
        if (line.sway.near(player.pos, player.pos).d > .13) continue
        const route = player.route(line)
        routes.set(line, route)
        if (route) line.normals = route.normals
      }
      const route = routes.get(line)
      if (route) player.shared.push(route)
    }
  }
  function targets() {
    const air = player.mode === 'air', hits = []
    if (!unlocked() || player.down || !air && (player.mode !== 'ground' || player.charging || player.fire || player.climb)) return hits
    function check(route, line) {
      const {d, a} = route.sway.reach(player.pos, player.pos)
      if (d <= (air ? near : REACH)) hits.push({route, line, a, d})
    }
    if (player.line && !player.lineClosing) check(player.line, drawn)
    for (const line of shared) if (line.left > 0 && routes.get(line)) check(routes.get(line), line)
    return hits.sort((a, b) => a.d - b.d)
  }
  // Pressed: from the ground onto the strand, or the next pounce spins a new one. In the air it feels for the strand as long as it is held.
  function press() {
    held = true
    if (!unlocked()) { toast('Silk lines unlock at level 3'); return }
    const t = now(); expire(t)
    if (player.mode !== 'silk') player.reach(true)
    if (player.mode !== 'ground' || player.down || player.fire || player.climb) return
    if (armed) { set(false); return }
    const hits = targets()
    if (hits.length) {
      if (hits.some(hit => player.ride(hit.route))) sound('grip', 1); else toast('No room to climb on here')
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
    path?.sway.free(); path = player.line = route; player.lineClosing = false; warned = 0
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
    const riding = player.riding, air = player.mode === 'air'
    const target = targets()[0], close = target && (!air || target.d < GRAB)
    const lit = target?.line, active = riding ? (riding.path === path ? drawn : shared.find(line => line.sway === riding.line)) : lit
    let reach = 0
    if (drawn) {
      drawn.left = Math.max(0, end - t)
      drawn.age = LIFE + t - end
      drawn.sway.step(dt)
    }
    function light(line) {
      let k = 0
      line.grip = riding?.line === line.sway ? riding.grip : null
      if (!line.grip && line.sway.loaded) {
        for (const r of net?.rivals?.values() || []) {
          if (r.body?.riding?.line === line.sway) { line.grip = r.body.riding.grip; break }
        }
      }
      if (line === lit) {
        line.sway.at(target.a, line.at)
        k = air ? 1 - target.d / near * .5 : 1
        if (air && player.grab) reach = Math.min(1, (near - target.d) / .02)
        feel.at = line.at
      }
      line.glow += (k - line.glow) * (1 - Math.exp(-dt * 11))
    }
    if (drawn) light(drawn)
    for (const line of shared) light(line)
    if (riding !== was) warned = 0
    if (riding && active && active.left < 5 && playing) {
      const left = LIFE + GRACE - active.age
      if (!warned) { warned = left; toast('The line is giving way'); hint('') }
      if (warned - left > .28 + left * .11) {
        warned = left; active.sway.pluck(riding.distance, {x: (Math.random() - .5) * .1, y: -.09, z: (Math.random() - .5) * .1}); sound('creak', 1 - left / 8)
      }
    }
    if (player.tetherLine && player.leaping && !riding) player.tetherLine.at(player.tether, player.tie)
    feel.k += (reach - feel.k) * (1 - Math.exp(-dt * 24))
    // The first two times it says how.
    if (player.riding && !was && playing && taught < 2) { taught++; hint(SAY.ride[+touch], 6500) }
    if (was && !player.riding && player.leaping && playing && told < 2) { told++; hint(SAY.grab[+touch], 3500) }
    was = player.riding
    net?.showLine(path, drawn?.left || 0)
    if (!net || !playing || !unlocked()) button.hidden = true
    else {
      const seconds = Math.ceil((active || drawn)?.left || 0)
      if (player.riding) display(seconds ? 'On silk' : 'Breaking', seconds, true, false)
      else if (armed) display('Ready', 0, true, false)
      else if (air && (player.line && !player.lineClosing || player.shared.length) && !player.down) display(held ? 'Reaching' : touch ? 'Grab' : 'Hold to grab', seconds, !!close || held, false)
      else if (close) display(target.route.rise * (target.a < target.route.length / 2 ? 1 : -1) > .1 ? 'Climb' : 'Ride', seconds, true, false)
      else if (t < replace) display('Line', seconds, false, false)
      else display(path ? 'Reweave' : 'Weave', seconds, false, false)
    }
    return drawn
  }
  return {press, release, sync, frame, clear, woven, launched() { armed = false }, get path() { return path }, get feel() { return feel.at && feel.k > .02 && !player.riding ? feel : null }}
}

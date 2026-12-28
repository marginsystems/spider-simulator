// A player owns one strand. Wall time keeps the countdown independent of
// pounce slow motion and prevents background tabs from banking extra time.
import {REACH} from './line-path.js'
export const WEAVE_LEVEL = 3, LIFE = 45, COOLDOWN = 10
export function createReturnLine({player, skills, button, toast, sound, now = () => performance.now() / 1000}) {
  const label = button.querySelector('strong'), timer = button.querySelector('small')
  let path = null, drawn = null, end = 0, replace = 0, last = '', armed = false
  const unlocked = () => skills.level >= WEAVE_LEVEL
  const set = value => { player.weave = armed = value }
  function clear() {
    path = drawn = null
    end = replace = 0
    set(false)
    button.hidden = true
  }
  function expire(t) {
    // Finish a ride already underway. No new trips after the timer ends.
    if (path && t >= end && !player.riding) path = drawn = null
  }
  function anchor() {
    if (!path || player.mode !== 'ground' || player.charging || player.fire) return -1
    const a = player.pos.distanceTo(path.points[0]), b = player.pos.distanceTo(path.points.at(-1))
    return Math.min(a, b) > REACH ? -1 : a < b ? 0 : 1
  }
  function action() {
    if (!unlocked()) { toast('Silk lines unlock at level 3'); return }
    if (player.mode !== 'ground' || player.down || player.fire || player.climb) return
    const t = now()
    expire(t)
    if (armed) { set(false); return }
    const side = anchor()
    if (side !== -1) {
      if (!player.ride(path, !!side)) { toast('Move closer to the silk knot'); return }
      sound('thwip')
      return
    }
    if (t < replace) { toast('Return to either knot to ride'); return }
    set(true)
    toast(path ? 'Pounce to replace your line' : 'Pounce to spin a return line')
  }
  function woven(route) {
    const t = now()
    if (!route) { toast('No clear path · Try a longer jump'); return false }
    path = route
    end = t + LIFE
    replace = t + COOLDOWN
    drawn = {local: true, points: path.points, normals: path.normals, grip: null, age: 0, left: LIFE}
    sound('thwip')
    toast('Line set · Ride from either end')
    return true
  }
  function display(name, seconds, active, disabled) {
    button.hidden = false
    const key = name + seconds + active + disabled
    if (last === key) return
    last = key
    label.textContent = name
    timer.hidden = !seconds
    timer.textContent = seconds ? seconds + 's' : ''
    button.setAttribute('aria-pressed', String(armed))
    button.disabled = disabled
    button.classList.toggle('lit', active)
    button.classList.toggle('fading', seconds > 0 && seconds <= 5)
  }
  function frame(net, playing) {
    const t = now()
    expire(t)
    if (!playing && armed) set(false)
    if (drawn) {
      drawn.left = Math.max(0, end - t)
      drawn.age = LIFE - drawn.left
      drawn.grip = player.riding?.grip || null
    }
    net?.showLine(path, drawn?.left || 0)
    if (!net || !playing || !unlocked()) button.hidden = true
    else {
      const side = anchor(), seconds = Math.ceil(drawn?.left || 0)
      const uphill = side >= 0 && (path.points.at(-1).y - path.points[0].y) * (side ? -1 : 1) > .015
      if (player.riding) display('Riding', seconds, true, true)
      else if (armed) display('Ready', 0, true, false)
      else if (side !== -1) display(uphill ? 'Climb' : 'Ride', seconds, true, false)
      else if (t < replace) display('Line', seconds, false, false)
      else display(path ? 'Reweave' : 'Weave', seconds, false, player.mode !== 'ground')
    }
    return drawn
  }
  return {action, frame, clear, woven, launched() { armed = false }, get path() { return path }}
}

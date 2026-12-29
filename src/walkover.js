// The kitchen remains the reference surface. A step over another spider adds a
// rounded rise along its normal, so the regular walker still guards each tiny
// step against walls and edges. Positions in the game and on the wire include it.
import {Vector3 as V, Quaternion, MathUtils} from 'three'
const {clamp, smoothstep} = MathUtils
// Fur over the abdomen, plus a rider's clearance. Ease in from the knees.
const HEIGHT = .011, SHOULDER = .002

export function createWalkover(s, up, open, sight) {
  const rise = new V(), tilt = new V(), normal = new V(), turn = new Quaternion()
  const last = new V(), delta = new V(), center = new V(), radial = new V(), top = new V()
  const carried = s.carried = new V()
  let life, fraction = 1, height = 0, width = 0, duration = 0
  function clear() {
    s.onBack = null; s.backStep = height = 0
    carried.set(0, 0, 0)
    rise.set(0, 0, 0); tilt.set(0, 0, 0); delta.set(0, 0, 0)
  }
  clear()

  // A remote pose is sampled once per frame. Divide its displacement among
  // the walker's substeps, never integrating a stale network velocity.
  function frame(dt) {
    duration = dt
    carried.set(0, 0, 0)
    delta.set(0, 0, 0)
    const o = s.onBack
    if (!o) return
    if (!s.crowd.includes(o) || !o.walkable || o.life !== life || o.backStep && o.side > 0 ||
        o.pos.distanceTo(last) > Math.min(.035, dt * .5 + .003)) {
      s.onBack = null
      return
    }
    delta.subVectors(o.pos, last)
    last.copy(o.pos)
  }
  function lower(t) {
    fraction = t
    s.pos.sub(rise)
    rise.set(0, 0, 0)
  }
  function carry(stride, dt) {
    if (s.onBack && duration) {
      const weight = smoothstep(s.backStep, .18, .85)
      // Travel with the back while the feet grip it. The player's own
      // velocity still drives the gait, steering and the step off the far side.
      stride.multiplyScalar(1 - .22 * weight).addScaledVector(delta, weight / duration).projectOnPlane(up)
      carried.addScaledVector(delta, weight * dt / duration)
    }
  }

  // Return true when the pair can pass instead of pushing shoulder to shoulder.
  function pass(o, away, gap, span, advance, dt) {
    if (o === s.onBack) { width = span + SHOULDER; return true }
    if (o.backStep || o.walkable === false || s.backStep && !s.onBack) return true
    if (!o.walkable || o.up.dot(up) < .8) return false
    // Do not brake for a newer, still invisible pose several steps ahead.
    if (gap > SHOULDER + Math.max(0, advance * dt)) return true
    const incoming = o.vel.dot(away)
    // A paused playback sample has zero velocity, even mid-stride. Never
    // displace a resting spider or one already moving out from underneath.
    if (advance <= .005) return true
    // When both walk into the contact only the lower seat steps up.
    if (incoming > .005 && o.side > 0) return true
    if (s.onBack || s.charging || advance + incoming <= 0 || !open(s.pos, o.pos)) return false
    const offset = radial.subVectors(o.pos, s.pos).dot(up)
    if (Math.abs(offset) > .004 || sight(o.pos, up, HEIGHT + .005) < HEIGHT + .005) return false
    s.onBack = o; life = o.life; width = span + SHOULDER
    last.copy(o.pos); delta.set(0, 0, 0)
    return true
  }

  function raise(dt) {
    const o = s.onBack
    if (!o && !height && !tilt.lengthSq()) return
    let goal = 0
    normal.set(0, 0, 0)
    if (o) {
      center.copy(o.pos).addScaledVector(delta, fraction - 1)
      radial.subVectors(s.pos, center)
      const offset = radial.dot(up), d = radial.projectOnPlane(up).length(), t = d / width
      if (t >= 1 || Math.abs(offset) > .005 || o.up.dot(up) < .8 || !open(s.pos, center)) s.onBack = null
      else {
        const weight = 1 - smoothstep(t, .28, 1)
        goal = (HEIGHT - offset) * weight
        // Pitch into the ascent, level at the crown and reach down on exit.
        if (d > 0) normal.copy(radial).multiplyScalar(1.95 * weight * (1 - weight) / d)
      }
    }
    const next = height + clamp(goal - height, -.19 * dt, .25 * dt)
    if (next > 0) {
      const room = sight(s.pos, up, next + .005)
      height = clamp(room - .005, 0, next)
      if (height + 1e-6 < next) s.onBack = null
      top.copy(s.pos).addScaledVector(up, height)
      rise.subVectors(top, s.pos); s.pos.copy(top)
    } else height = 0
    s.backStep = Math.min(1, height / HEIGHT)
    tilt.lerp(normal, 1 - Math.exp(-dt * 58))
    if (tilt.lengthSq() > 1e-6) {
      normal.copy(s.up).add(tilt).normalize()
      s.orientation.premultiply(turn.setFromUnitVectors(s.up, normal))
    } else tilt.set(0, 0, 0)
  }
  return {frame, lower, carry, pass, raise, clear}
}

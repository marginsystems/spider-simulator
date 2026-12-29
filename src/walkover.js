// The kitchen remains the reference surface. A step over another spider adds a
// rounded rise along its normal, so the regular walker still guards each tiny
// step against walls and edges. Positions in the game and on the wire include it.
import {Vector3 as V, Quaternion, MathUtils} from 'three'
import {CAPACITY, RISE} from './net/tower.js'
const {clamp, smoothstep} = MathUtils
// Fur over the abdomen, plus a rider's clearance. Ease in from the knees.
const SHOULDER = .002

export function createWalkover(s, up, open, sight) {
  const rise = new V(), tilt = new V(), normal = new V(), turn = new Quaternion()
  const last = new V(), delta = new V(), center = new V(), radial = new V(), top = new V()
  const carried = s.carried = new V()
  let life, fraction = 1, height = 0, width = 0, duration = 0
  let crest = RISE, ascending = false, pause = 0
  function release() {
    s.stackBase = s.onBack = null
    s.stackLevel = s.stackClaim = 1
    ascending = false; pause = 0
  }
  function clear() {
    release()
    s.backStep = height = 0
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
    const o = s.stackBase
    if (!o) return
    if (!s.crowd.includes(o) || !o.walkable || o.life !== life || o.backStep && o.side > 0 ||
        o.live && (!s.slot || s.tower?.[0] !== o) ||
        o.pos.distanceTo(last) > Math.min(.035, dt * .5 + .003)) {
      release()
      return
    }
    if (o.live) {
      if (s.slot + 1 > s.stackLevel) { ascending = true; pause = 0 }
      s.stackLevel = s.slot + 1
      s.onBack = s.tower[s.slot - 1]
      // Settle immediately but advertise the lower seat only when the rider
      // below has vacated it. Otherwise old snapshots can swap the two.
      if (s.slot === 1 || s.onBack.stackLevel <= s.slot) s.stackClaim = s.stackLevel
      crest = RISE * s.slot
    }
    delta.subVectors(o.pos, last)
    last.copy(o.pos)
  }
  function lower(t) {
    fraction = t
    s.pos.sub(rise)
    rise.set(0, 0, 0)
  }
  function carry(stride, dt, walking) {
    if (s.stackBase && duration) {
      // A tall climb takes longer than a stride across the footprint. Guide
      // the feet to the crown and give the player a moment to stop there.
      if (ascending || (!walking && s.tower?.length > 2)) {
        center.copy(s.stackBase.pos).addScaledVector(delta, fraction - 1 - dt / duration)
        radial.subVectors(center, s.pos).projectOnPlane(up)
        stride.copy(radial).multiplyScalar(15).addScaledVector(delta, 1 / duration).projectOnPlane(up)
        carried.addScaledVector(delta, dt / duration)
        s.vel.set(0, 0, 0)
        if (ascending && s.backStep > .98 && radial.lengthSq() < .002 ** 2) {
          pause += dt
          if (!walking || pause >= .75) ascending = false
        }
        return
      }
      const weight = smoothstep(s.backStep, .18, .85)
      // Travel with the back while the feet grip it. The player's own
      // velocity still drives the gait, steering and the step off the far side.
      stride.multiplyScalar(1 - .22 * weight).addScaledVector(delta, weight / duration).projectOnPlane(up)
      carried.addScaledVector(delta, weight * dt / duration)
    }
  }

  // Return true when the pair can pass instead of pushing shoulder to shoulder.
  function pass(o, away, gap, span, advance, dt) {
    if (o === s.stackBase) { width = span + SHOULDER; return true }
    if (o.backStep || o.stackKey != null || o.walkable === false || s.backStep && !s.stackBase) return true
    if (!o.walkable || o.up.dot(up) < .8) return false
    // Do not brake for a newer, still invisible pose several steps ahead.
    if (gap > SHOULDER + Math.max(0, advance * dt)) return true
    const incoming = o.vel.dot(away)
    // A paused playback sample has zero velocity, even mid-stride. Never
    // displace a resting spider or one already moving out from underneath.
    if (advance <= .005) return true
    // When both walk into the contact only the lower seat steps up.
    if (incoming > .005 && o.side > 0 && !o.tower) return true
    if (s.tower && !s.slot) return true
    if (s.onBack || s.charging || advance + incoming <= 0 || !open(s.pos, o.pos)) return false
    const offset = radial.subVectors(o.pos, s.pos).dot(up)
    const levels = o.tower?.length || 1
    const need = RISE * levels + .005
    if (levels >= CAPACITY || Math.abs(offset) > .004 || sight(o.pos, up, need) < need) return false
    s.stackBase = o; s.stackLevel = s.stackClaim = levels + 1
    s.onBack = o.tower?.at(-1) || o; life = o.life; width = span + SHOULDER
    crest = RISE * levels; ascending = levels > 1
    last.copy(o.pos); delta.set(0, 0, 0)
    return true
  }

  function raise(dt) {
    const o = s.stackBase
    if (!o && !height && !tilt.lengthSq()) return
    let goal = 0
    normal.set(0, 0, 0)
    if (o) {
      center.copy(o.pos).addScaledVector(delta, fraction - 1)
      radial.subVectors(s.pos, center)
      const offset = radial.dot(up), d = radial.projectOnPlane(up).length(), t = d / width
      if (t >= 1 || Math.abs(offset) > .005 || o.up.dot(up) < .8 || !open(s.pos, center)) release()
      else {
        const weight = 1 - smoothstep(t, .28, 1)
        goal = (crest - offset) * weight
        // Pitch into the ascent, level at the crown and reach down on exit.
        if (d > 0) normal.copy(radial).multiplyScalar(1.95 * weight * (1 - weight) / d)
      }
    }
    const next = height + clamp(goal - height, -.19 * dt, .25 * dt)
    if (next > 0) {
      const room = sight(s.pos, up, next + .005)
      height = clamp(room - .005, 0, next)
      if (height + 1e-6 < next) release()
      top.copy(s.pos).addScaledVector(up, height)
      rise.subVectors(top, s.pos); s.pos.copy(top)
    } else height = 0
    s.backStep = Math.min(1, height / crest)
    tilt.lerp(normal, 1 - Math.exp(-dt * 58))
    if (tilt.lengthSq() > 1e-6) {
      normal.copy(s.up).add(tilt).normalize()
      s.orientation.premultiply(turn.setFromUnitVectors(s.up, normal))
    } else tilt.set(0, 0, 0)
  }
  return {frame, lower, carry, pass, raise, clear}
}

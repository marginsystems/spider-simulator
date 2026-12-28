// A spider on a strand. The player drives it: up, down, or let go of the keys and it stays where it is. The body hangs
// below its claws and swings there, the strand gives under it, and whatever speed it arrives with has to go somewhere:
// along the silk, into the swing and into the silk itself.
import * as T from 'three'
import {pose, clear, REACH, HANG} from './line-path.js'

const V = T.Vector3, Q = T.Quaternion, {lerp, smoothstep, clamp} = T.MathUtils, {PI, abs, sign, min, max, exp, sqrt} = Math, UP = new V(0, 1, 0), Y = UP, NONE = new Q()
export const GRAB = .024 // m: how far a spider in the air can reach for a strand with its front legs
const HAUL = .19, ZIP = .42 // m/s, up and steeply down
export const PACE = .0244 // m it climbs until every leg has had its turn
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

const at = {pos: new V(), q: new Q(), hang: 0, out: 0, home: 0}, u = new V(), knot = new V(), arm = new V(), tmp = new V(), tmp2 = new V(), x = new V(), z = new V(), q = new Q(), base = new Q(), before = new V(), dorsal = new V()
const spot = r => clamp(r.at, 0, r.line.length), hold = r => smoothstep(min(r.at, r.line.length - r.at), 0, .012) // how much of its weight is on the silk
// The body for the ride as it is now: `out` is where, `base` how it is turned, without what is left of the way it came from.
function place(r, out) {
  const a = spot(r); pose(r.path, r.at, at); r.hang = at.hang; r.line.along(a, u); r.line.rest(a, knot)
  arm.subVectors(at.pos, knot); base.copy(at.q)
  if (r.swing) { q.setFromAxisAngle(u, r.swing); arm.applyQuaternion(q); base.premultiply(q) }
  const on = hold(r), far = arm.length(); if (on && far > 1e-5) arm.multiplyScalar(1 + (r.arm - HANG) * on / far)
  base.multiply(q.setFromAxisAngle(Y, r.face)); return out.copy(knot).addScaledVector(r.give, on).add(arm)
}

// Take hold of a strand, from the ground or, `flying`, in the middle of a fall. Null if it is out of reach.
export function mount(bvh, player, path, radius, flying = false) {
  if (!path?.at) return null
  const {pos, vel, orientation} = player, line = path.sway, {length} = line, near = line.reach(pos, pos); if (near.d > (flying ? GRAB : REACH) + 1e-6) return null
  const r = {path, line, at: near.a, v: 0, way: 1, face: 0, spin: 0, swing: 0, rock: 0, give: new V(), jerk: new V(), arm: HANG, lag: new V(), turn: new Q(), key: null, back: 0, heads: 1, fresh: 0, push: null, time: 0, flying,
    hang: 0, grip: new V(), distance: 0, t: 0, blend: 0, zip: 0, charge: 0, load: 0}
  if (flying) r.at = clamp(r.at, min(.004, length / 2), length - min(.004, length / 2))
  else path.ends.forEach((end, e) => { if (abs(r.at - e * length) < .006) { const off = clamp(tmp.subVectors(pos, end.knot).dot(end.off), 0, end.room); if (off) r.at = e ? length + off : -off } })
  // The last rider can be gone while the strand is still vibrating.
  line.give(spot(r), r.give).clampLength(0, .036)
  place(r, tmp2)
  // Check the path to the displaced grip. Keep the resting knot intact
  // for the swing frame computed from the route below.
  const target = flying ? line.at(r.at, tmp) : tmp2
  if (!clear(bvh, pos, target, flying ? .0001 : .0018)) return null
  r.way = r.at < length / 2 ? 1 : -1; r.fresh = flying ? 0 : r.way
  if (flying) {
    // It keeps the side it came from and swings down from there.
    tmp.subVectors(pos, knot); tmp.addScaledVector(u, -u.dot(tmp)); const far = tmp.length(); if (far > .0015) arm.normalize(); else tmp.copy(Y).applyQuaternion(orientation).addScaledVector(u, -u.dot(tmp))
    arm.addScaledVector(u, -u.dot(arm)).normalize(); tmp.normalize(); r.swing = Math.atan2(x.crossVectors(arm, tmp).dot(u), clamp(arm.dot(tmp), -1, 1)) * at.hang
    r.v = clamp(vel.dot(u) * .8, -.6, .6); r.jerk.copy(vel).addScaledVector(u, -vel.dot(u)).multiplyScalar(.85)
    r.rock = clamp(vel.dot(x.crossVectors(u, tmp)) * .5 / max(.012, far), -13, 13) * at.hang
    if (abs(r.v) > .05) r.way = sign(r.v); if (at.hang < .98) r.way = r.at < length / 2 ? 1 : -1
  } else r.v = r.way * clamp(vel.dot(u) * r.way, 0, .2)
  place(r, tmp2); z.set(0, 0, 1).applyQuaternion(base); x.set(1, 0, 0).applyQuaternion(base); tmp.set(0, 0, 1).applyQuaternion(orientation)
  r.face = Math.atan2(tmp.dot(x), tmp.dot(z)); r.heads = flying ? Math.cos(r.face) >= 0 ? 1 : -1 : r.way
  place(r, tmp2); r.lag.subVectors(pos, tmp2); r.turn.copy(base).invert().multiply(orientation); tell(r); return r
}

// Up is up. Along a level strand it is the way the view looks. While it is still stepping onto the silk, forward is on along it,
// and from the upper knot so is down.
// What a held key means does not change under the player's hand.
function wish(r, input, yaw) {
  const size = min(1, input.length()); if (size < .12) { r.key = null; return 0 }
  if (!r.key || (r.key.x * input.x + r.key.y * input.y) / size < .55) {
    const {points} = r.line, steep = abs(r.path.rise) > .3; tmp.subVectors(points.at(-1), points[0]).normalize()
    const ahead = steep ? sign(r.path.rise) : -tmp.x * Math.sin(yaw) - tmp.z * Math.cos(yaw), aside = tmp.x * Math.cos(yaw) - tmp.z * Math.sin(yaw), d = (input.y * ahead + input.x * aside) / size
    r.key = {x: input.x / size, y: input.y / size, dir: r.fresh ? (input.y < -.5 * size && !(steep && r.path.rise * r.fresh < 0) ? -1 : 1) * r.fresh : abs(d) > .2 ? sign(d) : (input.y < -.5 * size ? -1 : 1) * r.heads}
  }
  return r.key.dir * size
}
function tell(r) { const a = spot(r); r.distance = a; r.t = a / r.line.length; r.blend = r.path.hangs ? r.hang : hold(r); r.load = hold(r); r.line.at(a, r.grip) }

// One small step. Returns 0 while it stays on the silk, otherwise which end it has stepped off, 1 or 2.
export function climb(player, dt, input, yaw, radius, closest) {
  const r = player.riding, {path, line} = r, {length} = line; r.time += dt; before.copy(player.pos)
  pose(path, r.at, at); line.along(spot(r), u)
  // Along the strand.
  const mid = path.hangs ? at.hang > .985 : min(r.at, length - r.at) > .014, aiming = player.charging && r.at > .002 && r.at < length - .002
  if (mid) r.fresh = 0; let to = wish(r, input, yaw); const asked = to; if (aiming) to = 0; else if (!to && !mid) to = r.way * .85 // half way over it does not stop, it goes on to where it can stay
  if (asked) r.way = sign(asked)
  const drop = -u.y * sign(to || r.v), steep = smoothstep(drop, -.1, .7); r.zip = steep * smoothstep(abs(r.v), .2, .34)
  to *= lerp(HAUL, ZIP, steep) * (1 + .14 * Math.cos(4 * PI * r.at / PACE) * (1 - steep)) // it hauls itself up pull by pull
  const most = (to || r.v ? (to || r.v) > 0 ? at.out : at.home : 1) * (at.hang > .9 ? 1 : 1 - .6 * min(1, abs(r.spin) / 9)); to = clamp(to, -most, most)
  const more = to * r.v >= 0 && abs(to) > abs(r.v), rate = more ? lerp(2.4, 1.5, steep) : 2.8; r.v += clamp(to - r.v, -rate * dt, rate * dt); r.v = clamp(r.v, -max(most, abs(r.v) - 6 * dt), max(most, abs(r.v) - 6 * dt))
  // Brake before the next spider on this strand. Backing away and
  // jumping stay responsive even when two catches nearly coincide.
  for (const other of player.crowd || []) {
    if (other.riding?.line !== line) continue
    const gap = other.riding.at - r.at
    // Positions on the wire are rounded to a millimetre. For a tie the
    // two clients get opposite sides from the stable player ID ordering.
    const ahead = abs(gap) < .001 ? -other.side : sign(gap)
    if (ahead * r.v > 0) r.v = sign(r.v) * min(abs(r.v), max(0, abs(gap) - .021) * 18)
  }
  r.at += r.v * dt
  if (r.at <= path.start && r.v < 0 || r.at >= path.stop && r.v > 0) return r.at <= path.start ? 1 : 2

  // It backs up a little way as it is. For more it turns round.
  if (r.v * r.heads < -.004 && !aiming) { r.back += abs(r.v) * dt; if (r.back > .009) { r.heads = -r.heads; r.back = 0 } } else r.back = max(0, r.back - dt * .02)
  let head = r.heads > 0 ? 0 : PI, lean = 0, tight = 0
  if (aiming) {
    // Before it leaps it creeps round the strand until its back is to the open side, and looks where it will go.
    tight = smoothstep(player.ready, 0, .22); const leap = tmp.copy(player.leap).normalize(); dorsal.copy(Y).applyQuaternion(at.q); dorsal.addScaledVector(u, -u.dot(dorsal)).normalize()
    const side = leap.dot(x.crossVectors(u, dorsal)), out = leap.dot(dorsal), wide = Math.hypot(side, out), off = Math.atan2(side, out)
    if (wide > .05) lean = sign(off) * max(0, abs(off) - Math.acos(min(1, .4 / wide)))
    place(r, tmp2); x.set(1, 0, 0).applyQuaternion(base); z.set(0, 0, 1).applyQuaternion(base); const right = leap.dot(x), ahead = leap.dot(z)
    if (Math.hypot(right, ahead) > .12) { head = r.face + Math.atan2(right, ahead); r.heads = Math.cos(head) >= 0 ? 1 : -1 } else head = r.face
  }
  const turn = wrap(head - r.face), stiff = aiming ? 17 : 13; r.spin += (stiff * stiff * turn - 2 * stiff * r.spin) * dt; r.spin = clamp(r.spin, -9.5, 9.5); r.face += r.spin * dt

  // It swings below its claws. Near a knot it is held upright, or whichever way the wall wants it.
  const free = at.hang, w = aiming ? 17 : 12 + 14 * (1 - free), soft = aiming ? .95 : lerp(1, .3, free), breeze = free * (.05 * Math.sin(r.time * 1.3) + .03 * Math.sin(r.time * 2.9 + 1))
  r.rock += (w * w * clamp((aiming ? lean : breeze) - r.swing, -1.5, 1.5) - 2 * soft * w * r.rock) * dt; r.swing += r.rock * dt
  // The strand gives most in the middle.
  const a = spot(r), t = a / length, slack = 4 * t * (1 - t), k = lerp(70, 27, slack), on = hold(r)
  tmp.copy(u).multiplyScalar(u.y).sub(UP).multiplyScalar(.05 * a * (length - a) / length * (1 + .35 * tight + .1 * sin2(r)))
  r.jerk.addScaledVector(tmp.sub(r.give), k * k * dt).multiplyScalar(exp(-2 * .27 * k * dt)); r.give.addScaledVector(r.jerk, dt)
  const far = r.give.length(), limit = min(.036, .45 * min(a, length - a)); if (far > limit) { tmp.copy(r.give).divideScalar(far); r.give.copy(tmp).multiplyScalar(limit); const v = r.jerk.dot(tmp); if (v > 0) r.jerk.addScaledVector(tmp, -v) }
  r.arm += (HANG - .0028 * tight - r.arm) * (1 - exp(-dt * 20)); r.charge = tight

  // What is left of the way it came from.
  const left = 2 * Math.acos(min(1, abs(r.turn.w))); if (left > 1e-5) r.turn.slerp(NONE, min(1, min(left * (1 - exp(-dt * (r.flying ? 15 : 10))), 12 * dt * smoothstep(r.time, -.02, .05)) / left))
  const late = r.lag.length(); if (late > 1e-7) r.lag.multiplyScalar(1 - min(late * (1 - exp(-dt * (r.flying ? 17 : 11))), .24 * dt) / late)
  settle(player, dt, radius, closest); return 0
}
const sin2 = r => Math.sin(4 * PI * r.at / PACE) * min(1, abs(r.v) / .1)

// Out of whatever it touches, by `tmp2`.
function keepOff(pos, radius, closest) {
  closest(pos, tmp); tmp2.subVectors(pos, tmp); const d = tmp2.length(), lack = radius - .0005 - d; if (lack <= 0 || d < 1e-6) return false
  tmp2.multiplyScalar(lack / d); pos.add(tmp2); return true
}
function settle(player, dt, radius, closest) {
  const r = player.riding, {pos} = player; place(r, pos).add(r.lag)
  // The strand was laid where a spider fits. Swinging and bouncing on it, it may still touch something.
  if (keepOff(pos, radius, closest)) { r.lag.add(tmp2); const far = tmp2.length(), v = r.jerk.dot(tmp2) / far; if (v < 0) r.jerk.addScaledVector(tmp2, -1.3 * v / far); r.rock *= .9 }
  player.orientation.copy(base).multiply(r.turn); player.vel.subVectors(pos, before).divideScalar(max(dt, 1e-6)); if (player.vel.length() > 3) player.vel.setLength(3)
  if (r.load) r.line.bear(spot(r), tmp.copy(r.give).multiplyScalar(hold(r))); else r.line.free()
  tell(r)
}

// The legs straighten against the silk, which gives the other way. True once they let go.
export function shove(player, dt, stroke, guard, radius, closest) {
  const r = player.riding, k = r.push ||= {t: 0, from: player.pos.clone(), dir: player.leap.clone().normalize(), acc: player.leap.lengthSq() / (2 * stroke), give: r.give.clone()}
  k.t += dt; before.copy(player.pos); const gone = min(stroke, k.acc * k.t * k.t / 2); r.charge = max(0, 1 - gone / stroke * 1.6); r.shoved = gone / stroke
  player.pos.copy(k.from).addScaledVector(k.dir, gone * .55); guard(before); keepOff(player.pos, radius, closest); r.give.copy(k.give).addScaledVector(k.dir, -gone * .3)
  r.line.bear(spot(r), tmp.copy(r.give).multiplyScalar(hold(r))); tell(r); player.vel.copy(k.dir).multiplyScalar(k.acc * k.t); return gone >= stroke
}
// Off it goes, by itself or not. The strand springs back.
export function leave(player, kick = 0) { const r = player.riding; r.line.free(tmp.copy(player.vel).multiplyScalar(-kick)); player.riding = null; return r }

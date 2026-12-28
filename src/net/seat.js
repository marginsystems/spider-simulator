// Another player's spider on a strand. Only where its body was comes over the network, a few times a second. The place on the strand,
// how far that gives and where the claws hold are worked out here, with the same silk and the same legs as for the player's own spider.
import * as T from 'three'
import {along} from './lines.js'
import {HANG} from '../line-path.js'

const V = T.Vector3, {smoothstep, damp, clamp} = T.MathUtils, {abs, min, sign, exp} = Math, FEEL = .06

export function createSeat() {
  const key = Symbol('rider')
  const hold = new V(), give = new V(), knot = new V(), u = new V(), start = new V(), ahead = new V(), at = new V()
  let r = null, was = 'ground', v = 0, near = 0
  // While the line is in transit the claws grip a straight piece of silk.
  const bare = {length: 10, at: (a, out) => out.copy(hold).addScaledVector(ahead, a - bare.a), rest: (a, out) => bare.at(a, out), along: (a, out) => out.copy(ahead), a: 5, was: new V()}

  function ride(dt, p, sway, {pos, up, forward}) {
    const from = was; was = p.mode; if (!p.riding) { clear(p.vel); return null }
    // A quick recatch can skip the airborne pose on a distant spider's next visible frame.
    const line = sway || bare; if (r && (r.line !== line || r.let && !p.riding.leaving)) clear()
    const first = !r
    r ||= {line, at: 0, zip: 0, charge: 0, hang: 0, load: 0, flying: from === 'air' && first, grip: new V(), silk: !!sway, let: false}
    if (r.let) return null
    r.charge = damp(r.charge, p.riding.charge || 0, 14, dt); hold.copy(pos).addScaledVector(up, .0028 * r.charge - HANG); const old = r.at
    if (sway) {
      r.at = along(sway, p.riding, hold); const s = clamp(r.at, 0, sway.length), end = min(r.at, sway.length - r.at), on = smoothstep(end, 0, .012) * smoothstep(p.riding.blend, .4, .95)
      sway.rest(s, knot); sway.along(s, u); at.subVectors(hold, knot); at.addScaledVector(u, -at.dot(u))
      // Somewhere before the next pose it leaps off. The claws let go as soon as the body is on its way.
      if (!p.riding.leaving) start.copy(at); else if (at.distanceTo(start) > .007) { sway.free(at.fromArray(p.vel).multiplyScalar(-.2), key); r.let = true; p.mode = 'air'; return null }
      at.clampLength(0, min(.036, .45 * Math.max(0, end))); if (r.fresh === undefined) { r.fresh = 0; give.set(0, 0, 0) }
      give.lerp(at, 1 - exp(-dt * 45)); r.load = on; if (on) sway.bear(s, at.copy(give).multiplyScalar(on), key); else sway.free(undefined, key)
    } else {
      ahead.copy(forward); bare.a += u.subVectors(hold, bare.was).dot(ahead); bare.was.copy(hold); if (bare.a < 1 || bare.a > 9 || first) bare.a = 5; r.at = bare.a; u.copy(ahead)
      if (p.riding.leaving && !first) { r.load++; if (r.load > 1) { r.let = true; p.mode = 'air'; return null } }
    }
    const pace = first || !dt ? 0 : clamp((r.at - old) / dt, -.8, .8); v = damp(v, pace, 18, dt)
    r.zip = smoothstep(-u.y * sign(v), -.1, .7) * smoothstep(abs(v), .2, .34); r.hang = p.riding.blend; line.at(clamp(r.at, 0, line.length), r.grip); return r
  }
  // In the air beside its strand the front legs already reach for it.
  function feel(dt, p, sway, {pos}) {
    const want = sway && p.mode === 'air' && !p.beaten && (p.reach || p.soon) ? sway.reach(pos, pos) : null, k = want && want.d < FEEL ? Math.max(p.soon || 0, smoothstep(FEEL - want.d, 0, .03)) : 0
    near = damp(near, k, 22, dt); if (near < .02) return null; if (k) sway.at(want.a, at); return {at, k: near}
  }
  function clear(vel) { if (r?.silk && !r.let) r.line.free(vel ? at.fromArray(vel).multiplyScalar(-.15) : undefined, key); r = null; v = 0 }
  return {ride, feel, clear}
}

// The camera in play. The hand turns it one to one. Everything it does by itself is a slow spring with a
// speed limit, because a picture that swings on its own makes people sick. What stands in the way for a
// moment is made see-through instead of dodged; only when it stays there does the view walk around it.
import * as T from 'three'
const V = T.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export const TURN = 1.1, TILT = .9, HURRY = 1.35 // the fastest it ever turns by itself, rad/s, and how many times faster if it has lost sight of the animal
const TIGHT = .04, HEAD = .012 // never closer than this; air behind the lens, m
// Other places to look from, as turns away from the wanted one, nearest first.
const PLACES = [[0, 0], [0, .45], [.55, .1], [-.55, .1], [.6, .6], [-.6, .6], [0, -.5], [1.15, .2], [-1.15, .2], [0, 1], [1.8, .3], [-1.8, .3], [2.5, .4], [-2.5, .4], [Math.PI, .3]]

// A critically damped spring that cannot go faster than `most`.
export function spring(s, to, time, most, dt) {
  if (dt <= 0) return s.x
  const w = 2 / time, x = w * dt, k = 1 / (1 + x + .48 * x * x + .235 * x * x * x), far = clamp(s.x - to, -most * time, most * time), goal = s.x - far, t = (s.v + w * far) * dt
  s.v = (s.v - w * t) * k; s.x = goal + (far + t) * k
  return s.x
}

export function createView(bvh) {
  const ray = new T.Ray(), dir = new V(), d = new V(), tmp = new V(), side = new V(), up = new V(0, 1, 0), want = new V()
  const s = {pos: new V(), look: new V(), focus: new V(), dir: new V(0, .3, 1), turn: {x: 0, v: 0}, tilt: {x: 0, v: 0}, arm: 0, rise: .01, place: 0, bad: 0, good: 0, block: 0, hidden: 0, rush: 0, cut: 0, fresh: true}
  const cast = (from, to, far) => { ray.origin.copy(from); ray.direction.copy(to); const h = bvh.raycastFirst(ray, T.DoubleSide); return h && h.distance < far ? h.distance : far }
  const point = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
  s.reset = () => { s.fresh = true; s.place = 0; s.turn.x = s.turn.v = s.tilt.x = s.tilt.v = s.bad = s.good = s.block = s.hidden = s.rush = s.cut = 0 }
  s.step = (dt, {pos, normal, yaw, pitch, dist, low = 0}) => {
    // The side the animal is on changes at once at an edge. The view takes its time over it.
    if (s.fresh) up.copy(normal); else up.lerp(normal, 1 - Math.exp(-dt * 4.5))
    side.copy(up).multiplyScalar(.6); side.y += .4; if (side.lengthSq() < .01) side.y += .2; side.normalize()
    const lift = Math.min((.011 + dist * .07) * (1 - low), Math.max(.001, cast(pos, side, .05) - .006)); s.rise += (lift - s.rise) * (1 - Math.exp(-dt * (lift < s.rise ? 9 : 3))); if (s.fresh) s.rise = lift
    want.copy(pos).addScaledVector(side, s.rise)
    if (s.fresh || s.focus.distanceTo(want) > .12) s.focus.copy(want); else s.focus.lerp(want, 1 - Math.exp(-dt * 11))
    tmp.subVectors(s.focus, pos); const off = tmp.length(); if (off > 1e-5) { tmp.divideScalar(off); const free = cast(pos, tmp, off + .003); if (free < off + .003) s.focus.copy(pos).addScaledVector(tmp, Math.max(0, free - .004)) }
    // On a wall or an underside the open side is where the surface faces.
    // Going down the far side of something, it looks over the top in good time.
    point(yaw, pitch, dir); const away = Math.max(0, -up.x * Math.sin(yaw) - up.z * Math.cos(yaw)); dir.y += away * 1.3; const lean = clamp(1.15 - up.y * 1.25, 0, 1.5); dir.addScaledVector(up, lean)
    const flat = Math.hypot(dir.x, dir.z), size = dir.length()
    let aside = wrap(yaw + s.turn.x), high = pitch + s.tilt.x
    if (size > .15) { high = clamp(Math.asin(clamp(dir.y / size, -1, 1)), -1.25, 1.3); if (flat / size > .22) aside = Math.atan2(dir.x, dir.z); else aside = yaw + s.turn.x - PLACES[s.place][0] }
    const reach = dist + HEAD, open = i => { const [y, p] = PLACES[i]; point(aside + y, clamp(high + p, -1.3, 1.35), d); return Math.min(cast(s.focus, d, reach), cast(pos, d, reach)) / reach }
    const now = open(s.place)
    s.bad = now < .6 ? s.bad + dt * (now < .35 ? 2.5 : 1) : 0
    if (s.place) { s.good = open(0) > .92 ? s.good + dt : 0; if (s.good > .9) { s.place = 0; s.good = s.bad = 0 } }
    if (s.bad > .25 || s.fresh) {
      let best = s.fresh ? now : Math.max(now * 1.3, .25), at = s.place
      PLACES.forEach(([y, p], i) => { const v = open(i) * (1 - .1 * Math.hypot(wrap(aside + y - yaw - s.turn.x), high + p - pitch - s.tilt.x)); if (v > best) { best = v; at = i } })
      s.place = at; s.bad = 0
    }
    // The short way round, from where the view is now.
    const [y, p] = PLACES[s.place], turn = s.turn.x + wrap(aside + y - yaw - s.turn.x), tilt = clamp(high + p, -1.3, 1.35) - pitch
    if (s.fresh) { s.turn.x = turn; s.tilt.x = tilt; s.turn.v = s.tilt.v = 0 } else { s.rush += ((s.hidden > 0 ? 1 : 0) - s.rush) * (1 - Math.exp(-dt * 6)); const k = 1 + (HURRY - 1) * s.rush; spring(s.turn, turn, .5 / k, TURN * k, dt); spring(s.tilt, tilt, .5 / k, TILT * k, dt) }
    if (Math.abs(s.turn.x) > Math.PI * 2) s.turn.x -= Math.sign(s.turn.x) * Math.PI * 2
    point(yaw + s.turn.x, clamp(pitch + s.tilt.x, -1.35, 1.4), s.dir)
    // Come closer only if something stays in the way.
    const free = cast(s.focus, s.dir, reach), room = free < reach ? Math.max(TIGHT, free - HEAD * .6) : dist
    s.block = room < s.arm - .002 ? s.block + dt : 0
    if (s.fresh) s.arm = room; else if (room > s.arm) s.arm += (room - s.arm) * (1 - Math.exp(-dt * 1.8)); else if (s.block > .18 || room > s.arm - .002) s.arm += (room - s.arm) * (1 - Math.exp(-dt * 5))
    s.pos.copy(s.focus).addScaledVector(s.dir, s.arm); s.look.copy(s.focus); s.look.y += .004
    // Something between the lens and the animal? Look through it.
    tmp.subVectors(s.pos, pos); const far = tmp.length(); tmp.divideScalar(far); const seen = cast(pos, tmp, far) >= far
    s.hidden = seen ? Math.max(0, s.hidden - dt) : .25; s.cut += ((s.hidden > 0 ? 1 : 0) - s.cut) * (1 - Math.exp(-dt * (s.hidden > 0 ? 22 : 6)))
    s.fresh = false
  }
  return s
}

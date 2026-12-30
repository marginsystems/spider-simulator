// Movement. On a surface the spider is a small ball held at ride height by the
// closest point of the collision mesh, so walls, undersides, cables and the rim
// of a teacup are all just "ground". Where two surfaces meet, a ball would rattle
// between them. There it finds the nearest place on the next surface with room for
// its whole body and climbs over in one move, or it stops. Metres, seconds, real gravity.
//
// The jump follows published measurements of this genus:
//   [N] Nabawy et al. 2018, Sci. Rep. 8:7142 (Phidippus regius). Take-off at up to
//       1 m/s after a push of about 1 cm, legs III and IV doing the work. Flight is
//       plain ballistics: drag is under 4.2 % of body weight.
//   [H] Hill 2006, Targeted jumps by salticid spiders (Phidippus princeps). Speed and
//       angle are both tuned to the target. The body pitches backward in flight and
//       the dragline brakes that pitch before contact.
import * as T from 'three'
import {RIDE} from './spider.js'
import {createWalkover} from './walkover.js'
import {REMIX} from './remix.config.js'
import {weavePath, sharedPath} from './line-path.js'
import {mount, climb as crawl, shove, leave, GRAB} from './silk-ride.js'
const V = T.Vector3, {clamp, lerp} = T.MathUtils, UP = new V(0, 1, 0), X = new V(1, 0, 0), Z = new V(0, 0, 1), NONE = new T.Quaternion()
export const CATCH = .95 // how long it hangs before it climbs, s
const R = RIDE * .001, WALK = REMIX.spider.walk, SPIN = 9, // m, m/s, how fast it can turn over an edge, rad/s
   AHEAD = new T.Vector2(0, 1), AHEAD_OF = [[0, .0115], [.005, .0125], [.0095, .013]] // height above the middle, how far to look, m
export const G = REMIX.spider.gravity, TOP_SPEED = REMIX.spider.leap, STROKE = .0098 // m/s2, m/s [N], push-off length m [N]
// At a fixed angle level range grows with launch speed squared.
const BIONIC_SPEED = TOP_SPEED * Math.sqrt(1.3)
export const EDGE = [.86, .48] // half the size of the table top, m
export const START = {at: new V(-.245, R, .335), facing: new V(-.42, 0, 1).normalize(), look: new V(.1, 0, -1).normalize()}  // it greets the camera, then turns to the window

// How a jumping spider picks its launch. Below the cheapest speed that can reach a
// target no angle works; it leaves about 18 % faster than that and takes the flatter
// of the two arcs. For a level 6 cm jump this gives 0.91 m/s at 23 degrees. Measured:
// 0.83 at 22 [H], 0.95 at 26.5 [N]. Returns null when the target is out of range.
export function ballistics(x, y, bionic = false) {
  const limit = bionic ? BIONIC_SPEED : TOP_SPEED
  const least = Math.sqrt(G * (y + Math.hypot(x, y)))
  if (least > limit) return null
  const speed = Math.min(limit, Math.max(.42, least * 1.18)), v2 = speed * speed, root = Math.sqrt(Math.max(0, v2 * v2 - G * (G * x * x + 2 * y * v2)))
  const angle = Math.atan2(v2 - root, G * x)
  return {speed, angle, time: x / (speed * Math.cos(angle))}
}

// The body has already moved this far when the feet let go, so the arc starts there.
const LIFT = STROKE * .55
// The straightest way to a point `x` metres off and `y` up, at one speed. Null if that is too slow.
export function straight(x, y, speed) {
  const k = speed * speed - y * G, root = k * k - G * G * (x * x + y * y); if (root < 0) return null
  const time = Math.sqrt(2 * (k - Math.sqrt(root))) / G; return {time, speed, angle: Math.atan2(y / time + G * time / 2, x / time)}
}
export function takeoff(x, y, bionic = false) {
  let shot = ballistics(x, y, bionic)
  for (let i = 0; shot && i < 4; i++) shot = ballistics(Math.max(.003, x - Math.cos(shot.angle) * LIFT), y - Math.sin(shot.angle) * LIFT, bionic)
  return shot
}
export function createPlayer(bvh, events) {
  const pos = START.at.clone(), vel = new V(), up = new V(0, 1, 0), forward = START.facing.clone(), smoothUp = up.clone()
  const target = {point: new V(), distance: 0}, a = new V(), b = new V(), c = new V(), wish = new V(), right = new V(), q = new T.Quaternion(), m = new T.Matrix4(), before = new V(), ray = new T.Ray()
  const s = {mode: 'ground', pos, vel, up: smoothUp, forward, rope: null, haul: 0, tie: START.at.clone(), airTime: 0, squash: 0, charging: false, held: false, fire: false, charge: 0, ready: 0, near: 0, prey: false, pushed: 0, speed: 0, angle: 0, flight: 0, pitch: 0, pitchRate: 0, leap: new V(), lift: new V(), aim: new V(), launch: START.at.clone(), safe: START.at.clone(), landing: 0, leaping: false, from: new V(), orientation: new T.Quaternion(), climb: null, loose: 9, rest: 0, push: 0,
    weave: false, riding: null, line: null, shared: [], tetherLine: null, grab: 0, tether: 0, bionic: false, crowd: [], touch: 0, thrown: false, down: false, roll: 0, spin: 0} // line: its own strand; grab: how much longer it reaches for that in the air, s; tether: how far along it the thread of this leap is tied to it, m; crowd: the other spiders around, {pos, forward}; touch: how hard it walks into one of them; the rest is for a fight, see knock
  let weaving = null, twisting = 0, twistTime = .1, approach = new WeakMap(), shy = false // shy: it has just leapt off its strand and does not want it back yet
  const NOWHERE = new T.Vector2(), perch = new T.Vector2(), twist = new T.Quaternion(), part = new T.Quaternion()
  // `most` is how far off it should be. Only where nothing is that near the whole kitchen is searched.
  const closest = (p, out, most = 0) => { if (!most || !bvh.closestPointToPoint(p, target, 0, most) || !(target.distance <= most)) bvh.closestPointToPoint(p, target); return out.copy(target.point) }
  const surface = (p, out) => closest(p, out)

  // On a continuous seam only the BVH under the feet changes.
  function useGround(ground) {
    bvh = ground
    up.copy(UP); smoothUp.copy(up); s.safe.copy(pos); s.launch.copy(pos)
    s.mode = 'ground'; s.climb = null; s.pitch = s.roll = twisting = 0
    face()
  }
  function relocate(ground, at, direction) {
    const legs = s.bionic
    bvh = ground
    reset()
    s.bionic = legs
    pos.copy(at); s.safe.copy(at); s.launch.copy(at)
    forward.copy(direction)
    face()
  }
  function reset() {
    crossing.clear()
    s.tower = s.towerBase = s.towerTop = s.departed = null; s.slot = 0
    s.riding?.line.free(); weaving = s.riding = s.tetherLine = null; s.shared.length = 0; s.weave = shy = false; perch.set(0, 0); s.grab = twisting = 0
    s.bionic = course.on = course.over = false
    pos.copy(START.at); vel.set(0, 0, 0); up.copy(UP); smoothUp.copy(UP); forward.copy(START.facing); s.mode = 'ground'; s.rope = null; s.haul = s.squash = s.landing = s.charge = s.ready = s.near = s.pitch = 0; s.charging = s.held = s.fire = s.leaping = false; s.safe.copy(pos); s.launch.copy(pos); s.root = null; s.airTime = 0; s.climb = null; s.loose = 9; s.thrown = s.down = false; s.roll = s.spin = s.touch = 0; settle(1)
  }
  // Which way is "away from the camera" on a surface with this normal?
  function steer(input, yaw, normal, out) {
    a.set(-Math.sin(yaw), 0, -Math.cos(yaw)); right.set(-a.z, 0, a.x)
    out.copy(a).multiplyScalar(input.y).addScaledVector(right, input.x)
    b.crossVectors(UP, normal)
    if (b.lengthSq() < 1e-6) b.copy(right)
    q.setFromAxisAngle(b.normalize(), Math.acos(clamp(normal.y, -1, 1)))
    return out.applyQuaternion(q)
  }
  // The same for the feet, who also walk upside down. Under something it is seen from below, and there `up` on the stick is up in
  // the picture, whichever edge it came over. Where the one rule gives way to the other the direction would jump: whoever goes on
  // holding the stick goes straight on, until the stick is let go or turned.
  const course = {way: new V(), normal: new V(), yaw: 0, stick: 0, on: false, held: false, from: 0, over: false}, kept = new V(), carry = new T.Quaternion()
  function pointed(input, yaw, normal, out) {
    steer(input, yaw, normal, out)
    if (normal.y < -.5) { b.copy(right).addScaledVector(normal, -right.dot(normal)).normalize(); out.copy(b).multiplyScalar(input.x).addScaledVector(b.cross(normal), -input.y) }
    out.addScaledVector(normal, -out.dot(normal)); const size = input.length(); if (size < .05) { course.on = false; return out }
    const stick = Math.atan2(input.x, input.y), turned = x => Math.atan2(Math.sin(x), Math.cos(x))
    if (course.on) {
      if (course.over) { course.over = false; course.yaw = yaw; course.stick = stick } // it has just climbed over an edge, and `way` is where that led
      kept.copy(course.way).applyAxisAngle(UP, turned(yaw - course.yaw)).applyQuaternion(carry.setFromUnitVectors(course.normal, normal)).applyAxisAngle(normal, -turned(stick - course.stick)); kept.addScaledVector(normal, -kept.dot(normal)).normalize()
      const apart = kept.lengthSq() > .5 && out.lengthSq() > 1e-6 ? kept.angleTo(out) : 0
      if (apart < .6) course.held = false
      else { if (!course.held) { course.held = true; course.from = stick } if (Math.abs(turned(stick - course.from)) > .6) course.held = false; else out.copy(kept).multiplyScalar(size) }
    } else course.held = false
    course.on = true; course.way.copy(out).normalize(); course.normal.copy(normal); course.yaw = yaw; course.stick = stick; return out
  }
  // Nothing may pass through a surface, however thin.
  function guard(from) {
    b.subVectors(pos, from); const d = b.length(); if (d < 1e-7) return
    ray.origin.copy(from); ray.direction.copy(b).multiplyScalar(1 / d); const hit = bvh.raycastFirst(ray, T.DoubleSide)
    if (hit && hit.distance < d + .0004) pos.copy(from).addScaledVector(ray.direction, Math.max(0, hit.distance - .0012))
  }
  function settle(rate, to = up) {
    smoothUp.lerp(to, rate).normalize(); face()
  }
  function face() {
    forward.addScaledVector(smoothUp, -forward.dot(smoothUp))
    if (forward.lengthSq() < 1e-6) forward.crossVectors(right.lengthSq() ? right : UP, smoothUp)
    forward.normalize(); c.crossVectors(smoothUp, forward)
    s.orientation.setFromRotationMatrix(m.makeBasis(c, smoothUp, forward)); if (s.pitch) s.orientation.multiply(q.setFromAxisAngle(X, -s.pitch)); if (s.roll) s.orientation.multiply(q.setFromAxisAngle(Z, s.roll))
    if (twisting) s.orientation.multiply(part.slerpQuaternions(NONE, twist, twisting * twisting * (3 - 2 * twisting)))
  }
  // From here on it is right side up. What it was turned until now it makes good in the next moment, all the way round.
  function upright(time) {
    part.copy(s.orientation); twisting = s.pitch = s.roll = 0; up.copy(UP); smoothUp.copy(UP); face(); twist.copy(s.orientation).invert().multiply(part); twisting = 1; twistTime = time; face()
  }
  // How far is it to the first surface in this direction? The surface's normal, turned to face us, goes into `n`.
  // What lies beyond `far` is not looked at: most of these looks are a few millimetres long, in a kitchen of metres.
  const probe = new V(), n1 = new V()
  function sight(from, dir, far, n) {
    ray.origin.copy(from); ray.direction.copy(dir); const hit = bvh.raycastFirst(ray, T.DoubleSide, 0, far + 1e-6)
    if (!hit || hit.distance > far) return far
    if (n) { n.copy(hit.face.normal); if (n.dot(dir) > 0) n.negate() }
    return hit.distance
  }
  // The lie of the land under the whole body, not just under its middle: this is what the body lines up with.
  // A step begins where the one before it ended, and nobody moves the furniture: with the body turned by less than a degree that look still holds.
  const land1 = new V(), spoke = new V(), broad = new V(), last = {bvh: null, pos: new V(), up: new V(), forward: new V(), body: new V(), out: new V()}
  function lie(out) {
    if (last.bvh === bvh && last.pos.distanceToSquared(pos) < 1e-14 && last.up.dot(up) > .99999 && last.forward.dot(forward) > .9999 && last.body.dot(smoothUp) > .9999) return out.copy(last.out)
    last.bvh = bvh; last.pos.copy(pos); last.up.copy(up); last.forward.copy(forward); last.body.copy(smoothUp); return last.out.copy(look(out))
  }
  function look(out) {
    c.crossVectors(smoothUp, forward); out.copy(up).multiplyScalar(1.2)
    for (const [f, r] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      spoke.copy(forward).multiplyScalar(f).addScaledVector(c, r); const d = sight(pos, spoke, .007); probe.copy(pos).addScaledVector(spoke, d < .007 ? Math.max(0, d - .0015) : .006)
      closest(probe, land1, .014); probe.sub(land1); const l = probe.length(); if (l > 1e-5 && l < .014) out.addScaledVector(probe, 1 / l)
    }
    return out.lengthSq() > .2 ? out.normalize() : out.copy(up)
  }
  // Is there room for the head, the abdomen and the back at this spot?
  const free = (p, dir, d, r) => sight(p, dir, d + r) > d + r - 1e-6 && closest(probe.copy(p).addScaledVector(dir, d), land1).distanceTo(probe) > r
  const back = new V()
  const fits = (p, n, f) => free(p, f, .0055, .0034) && free(p, back.copy(f).negate(), .0085, .0034) && free(p, n, .004, .0042)
  // Something stands in the way. Follow its surface, over a rim if need be, until the whole animal fits,
  // then climb there in one move. A leap over the edge of a plate goes up its side: nose up, then level again.
  const at = new V(), n2 = new V(), along = new V(), sideways = new V(), foot = new V(), first = new V()
  const clear = (p, q) => { b.subVectors(q, p); const l = b.length(); return l < 1e-6 || sight(p, b.divideScalar(l), l + .001) > l }
  const frame = (up, along) => { const f = along.clone().addScaledVector(up, -along.dot(up)).normalize(); return new T.Quaternion().setFromRotationMatrix(m.makeBasis(new V().crossVectors(up, f), up, f)) }
  function climb(dir, d, normal, from = pos) {
    at.copy(from).addScaledVector(dir, d).addScaledVector(normal, R); n2.copy(normal); first.copy(normal).addScaledVector(up, -normal.dot(up)); if (first.lengthSq() < 1e-3) first.copy(dir).negate(); first.normalize()
    along.copy(up).addScaledVector(n2, -up.dot(n2)); if (along.lengthSq() < 1e-4) along.copy(dir).negate(); along.normalize(); sideways.copy(dir).addScaledVector(first, -dir.dot(first)).addScaledVector(up, -dir.dot(up)); along.addScaledVector(sideways, .8).normalize()
    const trail = []; let spare = null, over = 0
    for (let i = 0; i < 48; i++) {
      at.addScaledVector(along, .0012); closest(at, foot); probe.subVectors(at, foot); const l = probe.length(); if (l < 1e-6) return false
      probe.divideScalar(l); if (probe.dot(n2) < .2) continue // still nearer to where it came from
      if (spare && ++over > 20) break
      n2.copy(probe); at.copy(foot).addScaledVector(n2, R); along.addScaledVector(n2, -along.dot(n2)); if (along.lengthSq() < .01) return false; along.normalize(); trail.push(at.clone())
      if (!fits(at, n2, along)) continue
      // Under an overhang there is room too, but the top of it is a better place to end up.
      if (n2.y < -.15 && up.y > .5) { spare ||= {n: trail.length, at: at.clone(), n2: n2.clone(), along: along.clone()}; continue }
      if (go()) return true; if (!spare) return false; break
    }
    if (!spare) return false
    trail.length = spare.n; n2.copy(spare.n2); along.copy(spare.along); return go()
    function go() {
      // The straightest way there that touches nothing.
      const way = [pos.clone()]; let k = -1
      while (k < trail.length - 1) {
        let j = trail.length - 1; while (j > k && !clear(way.at(-1), trail[j])) j--
        if (j > k) { way.push(trail[j]); k = j } else if (way.length === 1) { const out = pos.clone().addScaledVector(first, .007); if (!clear(pos, out)) return false; way.push(out) } else return false
      }
      const size = [0]; for (let j = 1; j < way.length; j++) size.push(size[j - 1] + way[j].distanceTo(way[j - 1]))
      const poses = [s.orientation.clone()]; if (up.dot(n2) > .5) poses.push(frame(first, up)); poses.push(frame(n2, along))
      let turn = 0; for (let j = 1; j < poses.length; j++) turn += poses[j].angleTo(poses[j - 1])
      s.climb = {t: 0, time: Math.max(size.at(-1) / (WALK * .85), turn / SPIN), way, size, poses, normal: n2.clone(), along: along.clone()}
      return true
    }
  }
  // At an edge that curls under, such as the rim of a plate, it does not walk on round to the underside. It reaches
  // down for what lies below and steps off, or hops off if that is further than its legs reach.
  const DROP = .095, STEP = .016, below = new V(), DOWN = new V(0, -1, 0), brink = new V()
  function descend(dir) {
    if (dir.y > .3) return false
    brink.set(up.x, 0, up.z); if (brink.length() < .35) brink.set(dir.x, 0, dir.z); if (brink.lengthSq() < .01) return false; brink.normalize(); if (up.y > .3 && brink.dot(dir) < -.1) return false
    a.copy(pos).addScaledVector(brink, R + .005); if (!clear(pos, a)) return false
    const drop = sight(a, DOWN, DROP + R, n1) - R; if (drop < .003 || drop > DROP - 1e-6 || n1.y < .7) return false
    // Straight sides are for climbing down. Only what is hollow underneath counts.
    foot.copy(pos).addScaledVector(up, -R).addScaledVector(brink, -.002); foot.y -= Math.min(.0045, drop * .6); probe.copy(a); probe.y = foot.y; if (!clear(a, probe) || !clear(probe, foot)) return false
    const hop = drop > STEP, fall = Math.sqrt(2 * drop / G)
    for (let i = 0; i < 9; i++) {
      const push = .16 + i * .04, far = hop ? push * fall : R + .005 + i * .0025, out = pos.clone().addScaledVector(brink, hop ? Math.max(far * .6, R + .003) : far); if (!clear(pos, out)) return false
      const land = pos.clone().addScaledVector(brink, far); land.y = out.y; if (!clear(out, land)) return false
      const d = sight(land, DOWN, DROP + R * 2, n1); if (d >= DROP + R * 2 || n1.y < .7) continue
      below.copy(land).addScaledVector(DOWN, d).addScaledVector(n1, R); along.copy(brink).addScaledVector(n1, -brink.dot(n1)).normalize(); n2.copy(n1); if (!clear(out, below) || !fits(below, n2, along)) continue
      if (hop) { root(); vel.copy(brink).multiplyScalar(push); s.mode = 'air'; s.airTime = 0; s.flight = fall; s.pitchRate = 0; s.leaping = s.prey = false; return true }
      const way = [pos.clone(), out, below.clone()], size = [0]; for (let j = 1; j < 3; j++) size.push(size[j - 1] + way[j].distanceTo(way[j - 1]))
      const dip = Math.min(1.1, (pos.y - below.y) * 55), nose = brink.clone().multiplyScalar(Math.cos(dip)).addScaledVector(UP, -Math.sin(dip)), poses = [s.orientation.clone(), frame(brink.clone().multiplyScalar(Math.sin(dip)).addScaledVector(UP, Math.cos(dip)), nose), frame(n2, along)]
      s.climb = {t: 0, time: Math.max(size[2] / (WALK * .85), (poses[1].angleTo(poses[0]) + poses[2].angleTo(poses[1])) / SPIN), way, size, poses, normal: n2.clone(), along: along.clone()}
      return true
    }
    return false
  }
  const onWay = (k, x, out) => { x = clamp(x, 0, k.size.at(-1)); let j = 1; while (j < k.way.length - 1 && k.size[j] < x) j++; return out.lerpVectors(k.way[j - 1], k.way[j], (x - k.size[j - 1]) / Math.max(1e-6, k.size[j] - k.size[j - 1])) }
  function climbing(dt) {
    const k = s.climb; k.t = Math.min(1, k.t + dt / k.time); const t = k.t * k.t * (3 - 2 * k.t) * .4 + k.t * .6, x = t * k.size.at(-1), soft = Math.min(.004, x, k.size.at(-1) - x)
    // Corners in the way are rounded off by averaging a little stretch of it.
    before.copy(pos); pos.set(0, 0, 0); for (const o of [-1, -.5, 0, .5, 1]) pos.addScaledVector(onWay(k, x + o * soft, a), .2)
    vel.subVectors(pos, before).divideScalar(Math.max(dt, 1e-4)).clampLength(0, WALK)
    const p = t * (k.poses.length - 1), i = Math.min(k.poses.length - 2, Math.floor(p)), f = p - i; q.slerpQuaternions(k.poses[i], k.poses[i + 1], k.poses.length > 2 ? f : f * f * (3 - 2 * f))
    smoothUp.set(0, 1, 0).applyQuaternion(q); forward.set(0, 0, 1).applyQuaternion(q); face(); up.copy(smoothUp)
    if (k.t >= 1) { up.copy(k.normal); vel.copy(k.along).multiplyScalar(WALK * .8); course.way.copy(k.along); course.normal.copy(k.normal); course.over = true; s.climb = null; s.loose = 3 }
  }
  // Where can a foot stand near `want`? Only where the leg can get to from the body: never on the far side of a plate.
  // Returns false if there is nothing to stand on, and leaves the foot hanging there.
  const hip = new V(), way = new V()
  function foothold(want, out) {
    hip.copy(want).addScaledVector(smoothUp, R); way.subVectors(hip, pos); const far = way.length(); way.divideScalar(far)
    let d = sight(pos, way, far); if (d < far) { out.copy(pos).addScaledVector(way, d); return true }
    way.copy(smoothUp).negate(); d = sight(hip, way, R + .0062); if (d < R + .0062) { out.copy(hip).addScaledVector(way, d); return true }
    // Over an edge or a gap: feel back under the body.
    for (const deep of [.002, .0045]) {
      out.copy(want).addScaledVector(smoothUp, -deep); way.copy(pos).addScaledVector(smoothUp, -R - deep).sub(out); const l = way.length(); way.divideScalar(l)
      d = sight(out, way, l); if (d < l) { out.addScaledVector(way, d); probe.subVectors(out, hip); const reach = probe.length(); if (sight(hip, probe.divideScalar(reach), reach) > reach - .0003) return true }
    }
    probe.lerpVectors(hip, pos, .4); closest(probe, out); way.subVectors(out, probe); const l = way.length(); if (l < .009 && l > 1e-6 && sight(probe, way.divideScalar(l), l) > l - .0003) return true
    out.copy(want); return false
  }
  const free_line = (p, q) => { b.subVectors(q, p); const l = b.length(); return l < 1e-5 || sight(p, b.divideScalar(l), l) > l - .0004 }
  const crossing = createWalkover(s, up, free_line, sight)
  // How far the ground around `at` is from flat, for a body lying there with its back along `n`, m.
  const tip = new T.Quaternion()
  // The abdomen reaches much further back than the head reaches forward, so the ground is felt further out behind.
  const UNDER = [[0, .007], [.0055, .0045], [-.0055, .0045], [.007, -.002], [-.007, -.002], [.0055, -.009], [-.0055, -.009], [0, -.0135]]
  function bumps(at, n) {
    let most = 0; tip.setFromUnitVectors(UP, n); const yaw = Math.atan2(s.forward.x, s.forward.z), c = Math.cos(yaw), k = Math.sin(yaw)
    for (const [x, z] of UNDER) { probe.set(x * c + z * k, .002, z * c - x * k).applyQuaternion(tip).add(at); most = Math.max(most, Math.abs(closest(probe, way).distanceTo(probe) - .002)) }
    return most
  }
  // Struck: whatever it was doing, it is now lying on the nearest surface. On a rim or an edge, where a flat body cannot
  // lie, that is the nearest place beside it where one can.
  function pin() {
    interrupt()
    closest(pos, a); b.subVectors(pos, a); if (b.lengthSq() > 1e-12) up.copy(b.normalize())
    if (up.y < .8 || bumps(a, up) > .0012) {
      let least = Infinity; const from = a.clone(), place = a.clone(), back = up.clone(), at = new V(), n = new V()
      for (const r of [0, .004, .008, .012, .016, .02, .024]) for (let i = 0; i < (r ? 12 : 1); i++) { probe.set(Math.cos(i * .5236) * r, .009, Math.sin(i * .5236) * r).add(from); n.subVectors(probe, closest(probe, at)); if (n.lengthSq() < 1e-12) continue; n.normalize(); if (n.y < .8) continue; const cost = bumps(at, n) + r * .06; if (cost < least) { least = cost; place.copy(at); back.copy(n) } }
      a.copy(place); up.copy(back)
    }
    pos.copy(a).addScaledVector(up, R); smoothUp.copy(up); s.pitch = s.roll = 0; face()
    vel.set(0, 0, 0); s.mode = 'ground'; s.rope = null; s.haul = 0; s.leaping = s.thrown = false; s.climb = null
  }
  // Where would this launch come down?
  function follow(v, out) {
    const h = .006, powered = s.bionic && !s.prey
    a.copy(pos).add(s.lift); c.copy(v); s.flight = 0
    // On a long free jump, tracing the body centre overshoots by a centimetre.
    // Start at the feet and use the midpoint velocity for each arc segment.
    if (powered) { a.addScaledVector(up, -R); c.y -= G * h / 2 }
    for (let n = 0; n < 60; n++) {
      const d = c.length() * h; ray.origin.copy(a); ray.direction.copy(c).normalize(); const hit = bvh.raycastFirst(ray, T.DoubleSide)
      if (hit && hit.distance < d && n > 1) {
        s.flight += powered ? h * hit.distance / d : h
        return out.copy(hit.point)
      }
      s.flight += h
      a.addScaledVector(c, h); c.y -= G * h
    }
    return out.copy(a)
  }
  // Is there room for the whole body along the arc, not just for a thin line?
  function roomy(v, prey) {
    a.copy(pos).add(s.lift); c.copy(v)
    for (let t = 0; t < s.flight; t += .004) {
      a.addScaledVector(c, .004); c.y -= G * .004; if (a.distanceTo(prey) < .02) return true
      if (t > .01 && closest(a, b).distanceTo(a) < R && b.sub(a).dot(c) > 0) return false
    }
    return true
  }
  // Straight onto a fly in range, or by feel: the longer the crouch, the further the leap.
  function plan(input, yaw, prey, tilt = .2) {
    const v = s.leap; let shot = null
    if (prey) { b.subVectors(prey, pos); const x = Math.hypot(b.x, b.z); shot = s.riding && straight(Math.max(x, .004), b.y, lerp(.7, TOP_SPEED, s.charge)) || takeoff(Math.max(x, .004), b.y, s.bionic); if (shot) { const k = shot.speed * Math.cos(shot.angle) / Math.max(x, .004); v.set(b.x * k, shot.speed * Math.sin(shot.angle), b.z * k) } }
    if (!shot) {
      steer(input.lengthSq() < .02 ? AHEAD : input, yaw, UP, wish); wish.y = 0; wish.normalize()
      // Keep tap jumps precise and bring the extra power in as the spider crouches.
      const extra = s.bionic ? (BIONIC_SPEED - TOP_SPEED) * T.MathUtils.smoothstep(s.charge, .25, 1) : 0
      // Hanging in the open it may leap any way it looks, also straight down.
      const speed = lerp(.56, TOP_SPEED, s.charge) + extra, free = s.riding?.path.hangs ? 1.35 : .3, angle = lerp(.4, .7, s.charge) + (s.riding ? clamp(-1.7 * (tilt - .2), -free - .4, free * .4) : 0)
      v.copy(wish).multiplyScalar(speed * Math.cos(angle)); v.y = speed * Math.sin(angle)
    }
    // Off a wall or a ceiling it has to push away from the surface first [H].
    // On its strand it swings its back to the open side while it takes aim, see silk-ride.js.
    const off = v.dot(up); s.prey = !!shot; if (off < .16 && !s.riding) { v.addScaledVector(up, .16 - off); s.prey = false }
    // Locked on only if nothing is in the way of the arc itself.
    s.lift.copy(v).setLength(LIFT); follow(v, s.aim); if (s.prey && (s.aim.distanceTo(prey) > .024 || !roomy(v, prey))) s.prey = false
    if (s.prey) { s.aim.copy(prey); s.flight = shot.time }
    return v
  }
  const settled = () => s.riding && s.riding.at > .002 && s.riding.at < s.riding.line.length - .002 // on the silk, not half on the ground
  function press() { s.held = true; if ((s.mode === 'ground' && !s.climb || s.mode === 'silk' && !s.leaping && settled()) && !s.fire && !s.charging) { s.charging = true; s.charge = s.ready = 0 } }
  function let_go() { s.held = false; if (s.charging) s.fire = true }
  function calm() { s.held = s.charging = s.fire = false } // stand down without leaping
  // The dragline is always tied somewhere upright, on top of the table.
  function keep() { if (pos.y > -.02 && up.y > .5) s.safe.copy(pos) }
  // Where it lets go, and where the thread is glued on.
  const root = (tie = closest(pos, new V()).addScaledVector(up, .0004)) => { s.root = {at: pos.clone(), up: up.clone(), forward: forward.clone(), tie: tie.clone()} }
  function spring() {
    s.tetherLine = null; s.tether = 0; if (s.grab < Infinity) s.grab = 0; approach = new WeakMap(); shy = false
    s.charging = s.fire = false; s.leaping = true; s.near = s.pushed = 0; s.mode = 'push'; s.speed = s.leap.length(); vel.set(0, 0, 0)
    s.launch.copy(pos).addScaledVector(up, -R); if (!s.backStep) keep(); s.from.copy(pos)
    s.departed = s.tower?.map(member => member.id) || null
    crossing.clear()
    // In the crouch the tip of the abdomen touches down behind the feet. That is where the thread is glued on [H].
    a.copy(s.launch).addScaledVector(forward, -.0125).addScaledVector(up, .001); closest(a, s.tie); if (a.distanceTo(s.tie) > .005) s.tie.copy(s.launch); if (s.weave) { weaving = {points: [pos.clone()], up: up.clone(), knot: s.tie.clone()}; s.weave = false } s.tie.addScaledVector(up, .0004); root(s.tie)
    s.angle = Math.asin(clamp(s.leap.y / s.speed, -1, 1)); s.pitchRate = Math.min(1.5, .74 + 7.2 * s.launch.distanceTo(s.aim)) * 1000 * Math.PI / 180 // backward pitch in flight [H, fig. 9C]
    events.jump()
  }
  function land() {
    s.departed = null
    const fell = -vel.dot(up), leapt = s.leaping
    s.mode = 'ground'; s.root = null; s.leaping = false; s.climb = null; s.loose = 4; s.landing = clamp(fell * 1.1, .15, 1); keep()
    c.copy(vel).addScaledVector(up, -vel.dot(up)); if (c.lengthSq() > .003 && !s.thrown) forward.copy(c).normalize()
    if (weaving) {
      // The spinnerets fasten the silk where they touch down, behind the feet at either end.
      const {points, up: first, knot} = weaving, end = new V(); weaving = null; points.push(pos.clone())
      a.copy(pos).addScaledVector(up, -R); b.copy(a).addScaledVector(forward, -.0125).addScaledVector(up, .001); closest(b, end); if (b.distanceTo(end) > .005) end.copy(a)
      events.woven?.(weavePath(bvh, points, [facing(knot, first), facing(end, up)], R, [knot, end]))
    }
    vel.copy(c).clampLength(0, s.thrown ? .3 : WALK * .5); if (s.roll && !s.down) s.roll -= Math.sign(s.roll) * 2 * Math.PI * Math.round(Math.abs(s.roll) / (2 * Math.PI)); s.thrown = false; events.land(fell, leapt); if (s.held) press()
  }
  // Which way a surface faces at one point of it.
  function facing(at, n) { probe.copy(at).addScaledVector(n, .003); const out = probe.clone().sub(closest(probe, land1)); return out.lengthSq() > 1e-8 ? out.normalize() : out.copy(n) }
  function interrupt() {
    crossing.clear()
    // An interrupted jump never reached the point of trying a route.
    // Leave the knockback or rescue feedback on screen.
    weaving = null
    if (s.riding) { leave(s, .3); s.mode = 'air'; s.charging = s.fire = false; upright(.16) }
  }
  // Onto its strand from the ground, wherever that is in reach.
  function ride(path) {
    if (s.mode !== 'ground' || s.climb || s.charging || s.fire || s.down) return false
    if (!s.backStep) keep()
    const r = mount(bvh, s, path, R); if (!r) return false
    board(r); return true
  }
  function board(r) {
    crossing.clear()
    s.departed = null
    calm(); weaving = s.root = s.tetherLine = null; s.riding = r; s.mode = 'silk'; s.weave = s.leaping = s.thrown = s.prey = shy = false; s.grab = twisting = 0
    s.roll = s.pitch = s.pitchRate = s.near = s.airTime = s.spin = 0; s.climb = null
  }
  // In the air it feels for the strand with its front legs. It takes hold where it comes closest, tested along the whole
  // way of the step, so no fall is too fast for it.
  function snatch(from) {
    if (s.down || shy && s.airTime < .05 || s.thrown && s.airTime < .1) return false
    const candidates = []
    // Track the approach to each strand separately. Crossing a second
    // line cannot count as turning back towards the first.
    function consider(path) {
      if (!path?.at) return
      const {d} = path.sway.reach(from, pos)
      const last = approach.get(path) || {d: Infinity, nearing: false}
      if (s.airTime > .08 || d < last.d - 1e-7 && last.d < 9) last.nearing = true
      if (d <= GRAB && (last.nearing && (d < .0105 || d >= last.d - 1e-7) ||
          s.airTime > .012 && closest(pos, a).distanceTo(pos) < R + .001)) candidates.push({path, d})
      last.d = d; approach.set(path, last)
    }
    if (!s.lineClosing) consider(s.line)
    for (const route of s.shared) consider(route)
    for (const {path} of candidates.sort((a, b) => a.d - b.d)) {
      const speed = vel.length(), held = s.held, r = mount(bvh, s, path, R, true)
      if (!r) continue
      board(r); events.caught?.(speed); if (held) press(); return true
    }
    return false
  }
  function reach(on) { s.grab = on ? Infinity : s.grab && s.mode === 'air' ? .18 : 0; approach = new WeakMap() }
  function riding(dt, input, yaw) {
    if (s.charging) {
      s.ready += dt; s.charge = Math.min(1, s.ready / REMIX.spider.crouchSeconds)
      if (s.fire && s.ready > .1 && !s.riding.push) {
        s.departed = null
        s.charging = s.fire = false; s.leaping = true; s.near = s.airTime = 0; s.speed = s.leap.length(); s.angle = Math.asin(clamp(s.leap.y / s.speed, -1, 1)); s.pitchRate = 0; s.from.copy(pos)
        s.tetherLine = s.riding.line; s.tie.copy(s.riding.grip); s.tether = Math.max(1e-4, s.riding.distance); s.launch.copy(s.tie); s.root = null; events.jump()
      }
    }
    if (s.riding.push || s.leaping) {
      if (!shove(s, dt, STROKE, guard, R, closest)) return
      // Its thread is tied to the strand now.
      vel.copy(s.leap); leave(s, .22); s.mode = 'air'; s.airTime = .02; s.grab = 0; shy = true; approach = new WeakMap()
      forward.set(0, 0, 1).applyQuaternion(s.orientation); b.set(vel.x, 0, vel.z); if (b.lengthSq() > .004) forward.copy(b); else forward.setY(0); if (forward.lengthSq() < 1e-6) forward.copy(Z); forward.normalize(); upright(.1); return
    }
    const end = crawl(s, dt, input, yaw, R, closest)
    smoothUp.copy(UP).applyQuaternion(s.orientation); forward.copy(Z).applyQuaternion(s.orientation); up.copy(smoothUp)
    if (end) {
      const {n, off, room} = s.riding.path.ends[end - 1], v = room > .01 ? Math.abs(s.riding.v) : 0; // on a narrow perch it stops where it stands
      leave(s); s.mode = 'ground'; up.subVectors(pos, closest(pos, a)); if (up.length() < R * 1.5) up.normalize(); else up.copy(n); vel.copy(off).multiplyScalar(Math.min(v, WALK)); s.loose = 4; s.rest = 0; s.landing = .12; s.charging = s.fire = false; keep(); if (s.held) press(); if (room <= .01) perch.copy(input)
    } else if (s.held && !s.charging && !s.fire) press()
  }
  // The strand is gone, or it does not want it any more.
  function drop() { if (!s.riding) return false; interrupt(); vel.clampLength(0, .4); s.airTime = .02; s.flight = .12; s.leaping = false; s.grab = 0; shy = true; return true }
  // Hit by another spider: the feet let go and it flies off with the speed `v`, turning over on the way. It comes down on its feet, or
  // on its back if it is `down` for good.
  function knock(v, down = false) {
    if (s.mode === 'reel') return false
    interrupt()
    if (s.mode === 'ground') root(); const off = v.dot(up); vel.copy(v); if (off < .25) vel.addScaledVector(up, .25 - off)
    s.charging = s.held = s.fire = s.leaping = s.prey = false; s.climb = null; s.mode = 'air'; s.airTime = s.pitch = s.pitchRate = s.near = s.roll = 0; s.flight = Math.max(.06, 2 * vel.y / G); s.thrown = true; s.down = s.down || down
    s.spin = vel.dot(c.crossVectors(smoothUp, forward)) > 0 ? -1 : 1; return true
  }
  // Its own pounce found another spider: it springs back off it and keeps facing it. `n` points away from the other one.
  function bounce(n) {
    if (s.mode !== 'air') return; vel.copy(n).setY(0); if (vel.lengthSq() < 1e-6) vel.copy(forward).negate().setY(0); vel.setLength(.26); vel.y = .45
    interrupt()
    s.leaping = s.prey = false; s.airTime = s.spin = 0; s.flight = 2 * vel.y / G; s.thrown = true
  }
  // An ellipse on the surface the spider is walking on. Keep a little room for the knees.
  const LONG = .011, WIDE = .0075, half = (f, n) => { const x = f.dot(n); return Math.sqrt(LONG * LONG * x * x + WIDE * WIDE * Math.max(0, 1 - x * x)) }
  const stride = new V(), recent = new V()
  function jostle(dt, input) {
    stride.copy(vel)
    crossing.carry(stride, dt, input.lengthSq() > .05 ** 2)
    for (const o of s.crowd) {
      n1.subVectors(pos, o.pos); const high = n1.dot(up); if (Math.abs(high) > .011) continue
      n1.addScaledVector(up, -high); const d = n1.length()
      if (d > 1e-6) n1.divideScalar(d)
      // Two at exactly the same spot may even face the same way. Their seat numbers break the tie.
      else n1.copy(Math.abs(up.x) < .9 ? X : Z).projectOnPlane(up).normalize().multiplyScalar(o.side || 1)
      const width = half(forward, n1) + half(o.forward, n1)
      let gap = d - width
      if (crossing.pass(o, n1, gap, width, -vel.dot(n1), dt)) continue
      // The other player is drawn a little behind their latest position. A fresh approach can stop
      // our next step early, but only the visible body can push us. Ignore jumps and opposite sides.
      if (gap > 0 && o.fresh && o.latest && stride.dot(n1) < 0) {
        recent.fromArray(o.latest)
        if (recent.distanceToSquared(o.pos) < .04 ** 2 && free_line(pos, recent)) {
          recent.subVectors(pos, recent)
          if (Math.abs(recent.dot(up)) <= .011 && recent.dot(n1) > 0) gap = Math.min(gap, Math.max(0, recent.projectOnPlane(up).length() - width))
        }
      }
      const advance = -stride.dot(n1)
      if (advance * dt <= gap || !free_line(pos, o.pos)) continue
      // Stop at contact. Resolve prior overlap through the normal surface steps, without imparting
      // a launch velocity or cancelling tangential movement. Limit how fast late arrivals move us.
      stride.addScaledVector(n1, Math.min(advance - gap / dt, Math.max(0, advance) + .3))
      const into = -vel.dot(n1)
      if (into > 0) { s.touch = Math.max(s.touch, into / WALK); vel.addScaledVector(n1, into) }
    }
    return stride
  }
  // Where the thread bends over the edge of the table, if it does. Below the table top there is no straight way back,
  // unless the thread is glued on down there.
  const lip = new V(), ways = [new V(1, 0, 0), new V(-1, 0, 0), new V(0, 0, 1), new V(0, 0, -1)]
  function over(end) {
    if (end.y > 0 || s.tie.y < -.001 || Math.abs(end.x) < EDGE[0] && Math.abs(end.z) < EDGE[1]) return null
    const dx = end.x - s.tie.x, dz = end.z - s.tie.z; let t = 1
    if (Math.abs(end.x) > EDGE[0]) t = Math.min(t, (Math.sign(end.x) * EDGE[0] - s.tie.x) / dx); if (Math.abs(end.z) > EDGE[1]) t = Math.min(t, (Math.sign(end.z) * EDGE[1] - s.tie.z) / dz)
    return lip.set(s.tie.x + dx * t, .0002, s.tie.z + dz * t)
  }
  // It fell. The thread was glued down before the leap, so it comes to a stop on it, hangs there for a moment, turns
  // round, and climbs the thread hand over hand, front legs first [H]. A real one hangs 5 to 15 seconds.
  const FLIP = .28, HAUL = .42 // s, m/s
  function dragline() {
    interrupt()
    const root = s.mode === 'air' && s.root && s.root.up.y < .5 && s.root.tie.y < -.001 ? s.root : null, w = new V()
    const [way, turns, poses, gap] = root ? homeward(root, w) : ashore(w), hang = way[0], size = [0]
    for (let i = 1; i < way.length; i++) size.push(size[i - 1] + way[i].distanceTo(way[i - 1]))
    s.rope = {t: 0, way, size, w, x: 0, turns: turns.map(([i, more]) => size[i] + more), poses, off: pos.clone().sub(hang), speed: vel.clone(), turn: s.orientation.clone(), normal: root ? root.up : UP, gap}
    s.rope.slack = Math.max(0, -s.rope.off.dot(w) - gap) // it swings out from behind there, then the wall is in the way
    s.haul = s.near = s.roll = 0; s.mode = 'reel'; s.leaping = s.charging = s.fire = s.thrown = false; s.pitch = 0; events.rescue()
  }
  // It let go somewhere below the table top: it hangs under that very place and goes back there.
  function homeward({at, up: n, forward: f, tie}, w) {
    s.tie.copy(tie); w.set(n.x, 0, n.z); const hung = w.length() < .5; if (hung) w.set(-f.x, 0, -f.z); if (w.lengthSq() < 1e-4) w.set(0, 0, 1); w.normalize()
    const out = at.clone().addScaledVector(n, .014), deep = Math.max(.06, out.y + .16), hang = out.clone(); hang.y -= Math.max(.02, sight(out, DOWN, deep + .015) - .015)
    return [[hang, out, at], [[1, -.024]], [frame(w, DOWN), frame(w, UP), frame(n, f)], hung ? Infinity : .008]
  }
  // It fell off the table: up over the edge, and on to where it last stood if that is close by and nothing is in the way.
  function ashore(w) {
    if (!s.leaping) s.tie.copy(s.safe).addScaledVector(UP, .0004 - R); const [x, z] = EDGE; s.tie.x = clamp(s.tie.x, .01 - x, x - .01); s.tie.z = clamp(s.tie.z, .01 - z, z - .01)
    const home = s.safe.clone(); home.x = clamp(home.x, .03 - x, x - .03); home.z = clamp(home.z, .03 - z, z - .03); home.y = Math.max(home.y, R)
    const edge = new V(); if (over(pos)) edge.copy(lip); else { edge.set(clamp(pos.x, -x, x), 0, clamp(pos.z, -z, z)); if (x - Math.abs(pos.x) < z - Math.abs(pos.z)) edge.x = x * (Math.sign(pos.x) || 1); else edge.z = z * (Math.sign(pos.z) || 1) }
    let least = Infinity; for (const o of ways) { const d = Math.abs(o.x ? edge.x * o.x - x : edge.z * o.z - z); if (d < least) { least = d; w.copy(o) } }
    // A cloth may hang down over the edge and lie on the table there. The way goes round the outside of it and on top.
    let hem = 0; for (const y of [-.004, -.04, -.08, -.12]) { a.copy(edge).addScaledVector(w, .06).setY(y); brink.copy(w).negate(); hem = Math.max(hem, .06 - sight(a, brink, .06)) } if (hem < .002) hem = 0
    const laid = p => { probe.copy(p).setY(.05); const high = .05 - sight(probe, DOWN, .06); if (high > .0005 && high < .012) p.y = Math.max(p.y, R + high + (p === home ? 0 : .003)); return p }
    const off = (d, y) => edge.clone().addScaledVector(w, d).setY(y), top = laid(off(-.012, R + .003)); if (home.distanceTo(top) > .2 || !clear(top, home)) home.copy(off(-.03, R)); laid(home); b.subVectors(home, edge).setY(0); if (b.lengthSq() < 1e-5) b.copy(w).negate(); b.normalize()
    return [[off(.013 + hem, -.12), off(.011 + hem, -.004), laid(off(.004 + hem * .5, R + .004)), top, home], [[1, -.003], [3, .004]], [frame(w, DOWN), frame(w, UP), frame(UP, w.clone().negate()), frame(UP, b.clone())], .008]
  }
  function reeling(dt) {
    s.departed = null
    const k = s.rope, end = k.size.at(-1); k.t += dt; before.copy(pos)
    // The thread gives a little and swings: a spring, softer sideways than along its length.
    for (const [axis, w] of [['x', 9], ['y', 24], ['z', 9]]) { k.speed[axis] += (-w * w * k.off[axis] - 2 * (axis === 'y' ? .42 : .3) * w * k.speed[axis]) * dt; k.off[axis] += k.speed[axis] * dt }
    k.slack *= Math.exp(-dt * 9); const inward = -k.off.dot(k.w) - k.gap - k.slack; if (inward > 0) { k.off.addScaledVector(k.w, inward); if (k.speed.dot(k.w) < 0) k.speed.addScaledVector(k.w, -k.speed.dot(k.w)) }
    const late = k.t - CATCH - FLIP; s.haul = T.MathUtils.smoothstep(k.t, CATCH, CATCH + FLIP); s.near = T.MathUtils.smoothstep(k.t, 0, .2)
    if (late > 0) { k.x = Math.min(end, k.x + HAUL * Math.min(1, late / .12, .35 + (end - k.x) / .02) * dt); k.off.multiplyScalar(Math.exp(-dt * 12)); k.speed.multiplyScalar(Math.exp(-dt * 12)) }
    const soft = Math.min(.005, k.x, end - k.x); pos.set(0, 0, 0); for (const o of [-1, -.5, 0, .5, 1]) pos.addScaledVector(onWay(k, k.x + o * soft, a), .2); pos.add(k.off)
    const to = k.poses[k.t < CATCH ? 0 : 1 + k.turns.filter(x => k.x >= x).length]
    k.turn.slerp(to, 1 - Math.exp(-dt * (k.t < CATCH ? 13 : 17))); smoothUp.set(0, 1, 0).applyQuaternion(k.turn); forward.set(0, 0, 1).applyQuaternion(k.turn); face()
    vel.subVectors(pos, before).divideScalar(Math.max(dt, 1e-4)).clampLength(0, 1)
    if (k.x >= end) { up.copy(k.normal); vel.set(0, 0, 0); s.rope = s.root = null; s.mode = 'ground'; s.loose = 4; s.haul = s.near = s.airTime = 0; s.landing = .3; events.back() }
  }
  function step(dt, input, yaw, fraction) {
    if (s.mode === 'silk') return riding(dt, input, yaw)
    // The key that brought it up onto a narrow perch does not carry it off again on the other side.
    if (perch.lengthSq()) { if (s.mode !== 'ground' || input.dot(perch) < .5 * perch.length()) perch.set(0, 0); else input = NOWHERE }
    if (s.mode !== 'air') s.pitch *= Math.exp(-dt * 26)
    if (s.mode !== 'ground') course.on = course.over = false
    if (s.mode === 'ground') {
      if (s.climb) { climbing(dt); if (!s.climb && s.held) press(); return }
      if (s.charging) { s.ready += dt; s.charge = Math.min(1, s.ready / REMIX.spider.crouchSeconds); if (s.fire && s.ready > .1) return spring() }
      crossing.lower(fraction)
      pointed(s.charging ? AHEAD : input, yaw, smoothUp, wish); if (s.charging) { wish.copy(s.leap); course.on = false } wish.addScaledVector(up, -wish.dot(up))
      const k = wish.length()
      if (k > .05) {
        c.copy(wish).divideScalar(k)
        // What is ahead of the face, and of the top of the head? Walking slowly it slips under a rim that it would otherwise climb.
        const slow = k < .6 && s.push < .35 // pushing on without getting anywhere means up
        for (const [high, far] of AHEAD_OF) {
          if (s.charging) break
          a.copy(pos).addScaledVector(up, high); if (high && sight(pos, up, high + .001) <= high) break
          const d = sight(a, c, far, n1); if (d >= far || up.dot(n1) > .8) continue
          if (-c.dot(n1) > .3 && k > .2 && !(slow && up.dot(n1) < -.5) || !slow && up.dot(n1) < -.5) { foot.copy(c); if (climb(foot.clone(), d, n1.clone(), a.clone())) return climbing(dt); c.copy(wish).divideScalar(k); sight(a, c, far, n1) }
          if (high > .006) continue
          n1.addScaledVector(up, -n1.dot(up)); const into = n1.lengthSq() > 1e-4 ? -wish.dot(n1.normalize()) : 0; if (into > 0) wish.addScaledVector(n1, into * clamp((far - d) / .002, 0, 1))
        }
        if (!s.charging && k >= .6 && up.y > -.6 && descend(c.clone())) return s.climb ? climbing(dt) : undefined
        probe.copy(pos).addScaledVector(up, .0042).addScaledVector(c, .0055); a.copy(probe); closest(a, foot, .012); n1.subVectors(a, foot); const room = n1.length()
        if (room < .0052 && n1.dot(up) < 0) { n1.addScaledVector(up, -n1.dot(up)); const into = n1.lengthSq() > 1e-9 ? -wish.dot(n1.normalize()) : 0; if (into > 0) wish.addScaledVector(n1, into) }
      }
      // It slows down where the ground turns faster than it can.
      lie(broad); const lag = smoothUp.angleTo(broad)
      if (s.down) wish.set(0, 0, 0)
      // Leave Shift and light stick pressure quiet enough to stalk a fly.
      const pace = s.bionic ? WALK * (1 + .25 * T.MathUtils.smoothstep(k, .6, 1)) : WALK
      a.copy(wish).multiplyScalar(s.charging ? 0 : pace * clamp(1.5 - lag * 1.5, .16, 1))
      vel.lerp(a, 1 - Math.exp(-dt * (k > .05 ? 13 : 18)))
      if (k > .05 && !s.down) { c.copy(wish).normalize(); const turn = forward.angleTo(c); if (turn > 3) forward.addScaledVector(right.crossVectors(smoothUp, forward), .1); forward.lerp(c, 1 - Math.exp(-dt * 13)) }
      // Standing still means standing still.
      if (k <= .05 && vel.length() < .006) vel.set(0, 0, 0)
      const motion = s.crowd.length && !s.down && dt > 0 ? jostle(dt, input) : vel
      const travel = motion.length() * dt
      if (travel > 0 || s.loose > 0) {
        const n = Math.max(1, Math.ceil(travel / .0007)); s.loose = Math.max(0, s.loose - 1)
        for (let i = 0; i < n; i++) {
          before.copy(pos); pos.addScaledVector(motion, dt / n)
          // Each step is far shorter than the ride height, so the centre never
          // crosses a surface and the closest point always lies underfoot.
          for (let k = 0; k < 3; k++) {
            closest(pos, a, R * 2); b.subVectors(pos, a); const d = b.length()
            if (d < 1e-6) { pos.copy(before); break }
            b.multiplyScalar(1 / d)
            // Caught between two surfaces: keep hold of this one and go no further.
            if (up.dot(b) < -.2 && s.loose === 0) { pos.copy(before); vel.set(0, 0, 0); break }
            if (k === 0) up.copy(b)
            const off = R - d; if (off < 0 && k) break
            pos.addScaledVector(b, Math.max(off, -.0026)); if (Math.abs(off) < 2e-5) break
          }
          guard(before)
        }
      }
      s.rest = travel > 0 || s.loose > 0 ? 0 : s.rest + dt
      s.push = k > .15 && vel.length() < WALK * k * .3 ? s.push + dt : 0
      vel.addScaledVector(up, -vel.dot(up)); lie(broad); const gap = smoothUp.angleTo(broad)
      if (s.rest > .3) face(); else if (gap > .002) settle(Math.min(1 - Math.exp(-travel / .005 - dt * 7), SPIN * dt / gap), broad); else face()
      s.airTime = 0
      keep()
      if (!s.outside && pos.y < -.17) dragline()
      return
    }
    if (s.mode === 'reel') return reeling(dt)
    if (s.mode === 'push') {
      // Feet planted, back legs straightening: constant acceleration over the stroke, a = v2 / 2s [N].
      const acc = s.speed * s.speed / (2 * STROKE); s.pushed += dt; const gone = Math.min(STROKE, acc * s.pushed * s.pushed / 2)
      before.copy(pos); a.copy(s.leap).normalize(); pos.copy(s.from).addScaledVector(a, gone * .55); guard(before)
      vel.copy(a).multiplyScalar(acc * s.pushed); b.copy(s.leap).addScaledVector(up, -s.leap.dot(up)); if (b.lengthSq() > 1e-4) forward.lerp(b.normalize(), .5)
      settle(.2); if (gone >= STROKE) { vel.copy(s.leap); s.mode = 'air'; s.airTime = 0; }
      return
    }
    // Free flight. No steering: once the feet have left, the arc is set.
    s.airTime += dt; s.grab = Math.max(0, s.grab - dt)
    const n = Math.max(1, Math.ceil(vel.length() * dt / .003)), h = dt / n
    for (let i = 0; i < n; i++) {
      before.copy(pos); vel.y -= G * h; vel.clampLength(0, 2.4); pos.addScaledVector(vel, h); guard(before)
      // A pounce can graze another spider and land in the same frame. A rebound replaces that landing.
      if (s.leaping && !s.thrown && 'flight' in events) { events.flight?.(before, pos); if (s.thrown) continue }
      if (s.grab > 0 && snatch(before)) return
      closest(pos, a); b.subVectors(pos, a); const d = b.length()
      if (d < R && s.airTime > .012) {
        b.multiplyScalar(1 / Math.max(d, 1e-6)); pos.copy(a).addScaledVector(b, R); if (b.dot(vel) > 0 && d > 1e-4) continue
        up.copy(b); land(); break
      }
      if (weaving && weaving.points.at(-1).distanceToSquared(pos) > .002 ** 2) weaving.points.push(pos.clone())
    }
    if (s.mode !== 'ground') {
      // Belly toward the target through the middle of the flight, then the dragline
      // brakes the pitch and all eight legs come forward to meet the landing [H].
      const k = clamp(s.airTime / Math.max(.02, s.flight), 0, 1.2); s.near = T.MathUtils.smoothstep(k, .58, .95); if (s.thrown) s.roll = s.spin * Math.PI * (s.down ? 1 : 2) * T.MathUtils.smoothstep(k, 0, .92)
      const most = s.prey ? .72 : .45; s.pitch += s.thrown ? -s.pitch * (1 - Math.exp(-dt * 40)) : k < .6 ? Math.min(s.pitchRate * dt, Math.max(0, most - s.pitch)) : -s.pitch * (1 - Math.exp(-dt * (s.prey ? 30 : 75)))
      c.set(vel.x, 0, vel.z); if (c.lengthSq() > .002 && !s.thrown) forward.lerp(c.normalize(), 1 - Math.exp(-dt * 60)).normalize()
      up.lerp(UP, 1 - Math.exp(-dt * 34)).normalize(); settle(1 - Math.exp(-dt * 60))
    }
    // The dragline: a spider that misses the table climbs back up its thread.
    if (!s.outside && (pos.y < -.22 || Math.abs(pos.x) > 1.6 || pos.z > 1.2)) dragline()
  }
  function update(dt, input, yaw) {
    if (dt > 0) s.touch = 0; if (twisting) twisting = Math.max(0, twisting - dt / twistTime)
    if (dt > 0) crossing.frame(dt)
    const n = Math.max(1, Math.ceil(dt / (s.mode === 'ground' || s.mode === 'reel' ? .0085 : .003)))
    for (let i = 0; i < n; i++) {
      step(dt / n, input, yaw, (i + 1) / n)
      if (s.mode !== 'ground' || s.climb || s.down) crossing.clear()
      else crossing.raise(dt / n)
    }
    s.landing *= Math.exp(-dt * 11); if (!s.charging) s.charge *= Math.exp(-dt * 30)
    if (s.roll && s.mode === 'ground') { const to = s.down ? Math.sign(s.roll) * Math.PI : 0; s.roll += (to - s.roll) * (1 - Math.exp(-dt * 24)); if (Math.abs(s.roll - to) < 1e-3) s.roll = to; face() } // what is left of the turn
  }
  return Object.assign(s, {useGround, relocate, update, plan, press, release: let_go, calm, reset, ride, route: line => sharedPath(bvh, line, R), reach, drop, pin, knock, bounce, surface, closest, foothold, over, open: free_line})
}

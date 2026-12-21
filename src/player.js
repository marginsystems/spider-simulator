// Movement. On a surface the spider is a small ball held at ride height by the
// closest point of the collision mesh, so walls, undersides, cables and the rim
// of a teacup are all just "ground". Metres, seconds and real gravity.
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
const V = T.Vector3, {clamp, lerp} = T.MathUtils, UP = new V(0, 1, 0), X = new V(1, 0, 0)
const R = RIDE * .001, WALK = .2, AHEAD = new T.Vector2(0, 1)
export const G = 9.81, TOP_SPEED = 1, STROKE = .0098 // m/s2, m/s [N], push-off length m [N]
export const START = {at: new V(-.245, R, .335), facing: new V(-.42, 0, 1).normalize(), look: new V(.1, 0, -1).normalize()}  // it greets the camera, then turns to the window

// How a jumping spider picks its launch. Below the cheapest speed that can reach a
// target no angle works; it leaves about 18 % faster than that and takes the flatter
// of the two arcs. For a level 6 cm jump this gives 0.91 m/s at 23 degrees. Measured:
// 0.83 at 22 [H], 0.95 at 26.5 [N]. Returns null when the target is out of range.
export function ballistics(x, y) {
  const least = Math.sqrt(G * (y + Math.hypot(x, y)))
  if (least > TOP_SPEED) return null
  const speed = Math.min(TOP_SPEED, Math.max(.42, least * 1.18)), v2 = speed * speed, root = Math.sqrt(Math.max(0, v2 * v2 - G * (G * x * x + 2 * y * v2)))
  const angle = Math.atan2(v2 - root, G * x)
  return {speed, angle, time: x / (speed * Math.cos(angle))}
}

// The body has already moved this far when the feet let go, so the arc starts there.
const LIFT = STROKE * .55
export function takeoff(x, y) {
  let shot = ballistics(x, y)
  for (let i = 0; shot && i < 4; i++) shot = ballistics(Math.max(.003, x - Math.cos(shot.angle) * LIFT), y - Math.sin(shot.angle) * LIFT)
  return shot
}
export function createPlayer(bvh, events) {
  const pos = START.at.clone(), vel = new V(), up = new V(0, 1, 0), forward = START.facing.clone(), smoothUp = up.clone()
  const target = {point: new V(), distance: 0}, a = new V(), b = new V(), c = new V(), wish = new V(), right = new V(), q = new T.Quaternion(), m = new T.Matrix4(), before = new V(), ray = new T.Ray()
  const s = {mode: 'ground', pos, vel, up: smoothUp, forward, anchor: null, airTime: 0, squash: 0, charging: false, held: false, fire: false, charge: 0, ready: 0, near: 0, prey: false, pushed: 0, speed: 0, angle: 0, flight: 0, pitch: 0, pitchRate: 0, leap: new V(), lift: new V(), aim: new V(), launch: START.at.clone(), safe: START.at.clone(), landing: 0, leaping: false, from: new V(), reel: 0, side: new T.Vector2(), orientation: new T.Quaternion()}
  const closest = (p, out) => { bvh.closestPointToPoint(p, target); return out.copy(target.point) }
  const surface = (p, out) => closest(p, out)

  function reset() {
    pos.copy(START.at); vel.set(0, 0, 0); up.copy(UP); smoothUp.copy(UP); forward.copy(START.facing); s.mode = 'ground'; s.anchor = null; s.squash = s.landing = s.charge = s.ready = s.near = s.pitch = 0; s.charging = s.held = s.fire = s.leaping = false; s.safe.copy(pos); s.launch.copy(pos); s.airTime = 0; settle(1)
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
  // Nothing may pass through a surface, however thin.
  function guard(from) {
    b.subVectors(pos, from); const d = b.length(); if (d < 1e-7) return
    ray.origin.copy(from); ray.direction.copy(b).multiplyScalar(1 / d); const hit = bvh.raycastFirst(ray, T.DoubleSide)
    if (hit && hit.distance < d + .0004) pos.copy(from).addScaledVector(ray.direction, Math.max(0, hit.distance - .0012))
  }
  function settle(rate) {
    smoothUp.lerp(up, rate).normalize()
    forward.addScaledVector(smoothUp, -forward.dot(smoothUp))
    if (forward.lengthSq() < 1e-6) forward.crossVectors(right.lengthSq() ? right : UP, smoothUp)
    forward.normalize(); c.crossVectors(smoothUp, forward)
    s.orientation.setFromRotationMatrix(m.makeBasis(c, smoothUp, forward)); if (s.pitch) s.orientation.multiply(q.setFromAxisAngle(X, -s.pitch))
  }
  // Where would this launch come down?
  function follow(v, out) {
    a.copy(pos).add(s.lift); c.copy(v); s.flight = 0
    for (let n = 0; n < 60; n++) {
      const h = .006, d = c.length() * h; ray.origin.copy(a); ray.direction.copy(c).normalize(); const hit = bvh.raycastFirst(ray, T.DoubleSide)
      s.flight += h; if (hit && hit.distance < d && n > 1) return out.copy(hit.point)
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
  function plan(input, yaw, prey) {
    const v = s.leap; let shot = null
    if (prey) { b.subVectors(prey, pos); const x = Math.hypot(b.x, b.z); shot = takeoff(Math.max(x, .004), b.y); if (shot) { const k = shot.speed * Math.cos(shot.angle) / Math.max(x, .004); v.set(b.x * k, shot.speed * Math.sin(shot.angle), b.z * k) } }
    if (!shot) { steer(input.lengthSq() < .02 ? AHEAD : input, yaw, UP, wish); wish.y = 0; wish.normalize(); const speed = lerp(.56, TOP_SPEED, s.charge), angle = lerp(.4, .7, s.charge); v.copy(wish).multiplyScalar(speed * Math.cos(angle)); v.y = speed * Math.sin(angle) }
    // Off a wall or a ceiling it has to push away from the surface first [H].
    const off = v.dot(up); s.prey = !!shot; if (off < .16) { v.addScaledVector(up, .16 - off); s.prey = false }
    // Locked on only if nothing is in the way of the arc itself.
    s.lift.copy(v).setLength(LIFT); follow(v, s.aim); if (s.prey && (s.aim.distanceTo(prey) > .024 || !roomy(v, prey))) s.prey = false
    if (s.prey) { s.aim.copy(prey); s.flight = shot.time }
    return v
  }
  function press() { s.held = true; if (s.mode === 'ground' && !s.fire) { s.charging = true; s.charge = s.ready = 0 } }
  function let_go() { s.held = false; if (s.charging) s.fire = true }
  function calm() { s.held = s.charging = s.fire = false } // stand down without leaping
  // The dragline is always tied somewhere upright, on top of the table.
  function keep() { if (pos.y > -.02 && up.y > .5) s.safe.copy(pos) }
  function spring() {
    s.charging = s.fire = false; s.leaping = true; s.near = s.pushed = 0; s.mode = 'push'; s.speed = s.leap.length(); vel.set(0, 0, 0)
    s.launch.copy(pos).addScaledVector(up, -R); keep(); s.from.copy(pos)
    s.angle = Math.asin(clamp(s.leap.y / s.speed, -1, 1)); s.pitchRate = Math.min(1.5, .74 + 7.2 * s.launch.distanceTo(s.aim)) * 1000 * Math.PI / 180 // backward pitch in flight [H, fig. 9C]
    events.jump()
  }
  function land() {
    const fell = -vel.dot(up), leapt = s.leaping
    s.mode = 'ground'; s.anchor = null; s.leaping = false; s.landing = clamp(fell * 1.1, .15, 1); keep()
    c.copy(vel).addScaledVector(up, -vel.dot(up)); if (c.lengthSq() > .003) forward.copy(c).normalize()
    vel.copy(c).clampLength(0, WALK * .5); events.land(fell, leapt); if (s.held) press()
  }
  function dragline() {
    s.side.set(Math.abs(s.from.copy(pos).x) > .85 ? 1 : 0, Math.abs(pos.z) > .5 ? 1 : 0)
    s.reel = 0; s.anchor = s.safe.clone(); s.anchor.x = clamp(s.anchor.x, -.84, .84); s.anchor.z = clamp(s.anchor.z, -.48, .48); s.anchor.y = Math.max(s.anchor.y, R) + .014; s.mode = 'reel'; s.leaping = s.charging = s.fire = false; events.rescue()
  }
  function step(dt, input, yaw) {
    if (s.mode !== 'air') s.pitch *= Math.exp(-dt * 26)
    if (s.mode === 'ground') {
      if (s.charging) { s.ready += dt; s.charge = Math.min(1, s.ready / .6); if (s.fire && s.ready > .1) return spring() }
      steer(s.charging ? AHEAD : input, yaw, smoothUp, wish); if (s.charging) wish.copy(s.leap); wish.addScaledVector(up, -wish.dot(up))
      const k = wish.length(); a.copy(wish).multiplyScalar(s.charging ? 0 : WALK)
      vel.lerp(a, 1 - Math.exp(-dt * (k > .05 ? 13 : 18)))
      if (k > .05) { c.copy(wish).normalize(); const turn = forward.angleTo(c); if (turn > 3) forward.addScaledVector(right.crossVectors(smoothUp, forward), .1); forward.lerp(c, 1 - Math.exp(-dt * 13)) }
      const travel = vel.length() * dt, n = Math.max(1, Math.ceil(travel / .0014))
      for (let i = 0; i < n; i++) {
        before.copy(pos); pos.addScaledVector(vel, dt / n)
        // Each step is far shorter than the ride height, so the centre never
        // crosses a surface and the closest point always lies underfoot.
        for (let k = 0; k < 3; k++) {
          closest(pos, a); b.subVectors(pos, a); const d = b.length()
          if (d < 1e-6) { pos.copy(before); break }
          b.multiplyScalar(1 / d); if (k === 0) up.copy(b)
          const off = R - d; if (off < 0 && k) break
          pos.addScaledVector(b, Math.max(off, -.0026)); if (Math.abs(off) < 2e-5) break
        }
        guard(before)
      }
      vel.addScaledVector(up, -vel.dot(up))
      settle(1 - Math.exp(-dt * 15)); s.airTime = 0
      keep()
      if (pos.y < -.17) dragline()
      return
    }
    if (s.mode === 'reel') {
      s.reel = Math.min(1, s.reel + dt / .75); const k = s.reel * s.reel * (3 - 2 * s.reel)
      before.copy(pos); pos.lerpVectors(s.from, s.anchor, k); pos.y += Math.sin(Math.PI * k) * .05
      // Swing wide of the table edge on the way up.
      const wide = Math.sin(Math.PI * k) * .1; pos.x += Math.sign(s.from.x) * wide * s.side.x; pos.z += Math.sign(s.from.z) * wide * s.side.y
      vel.subVectors(pos, before).divideScalar(Math.max(dt, 1e-4)).clampLength(0, 1); up.lerp(UP, .1).normalize(); settle(1 - Math.exp(-dt * 9))
      if (s.reel >= 1) { vel.set(0, 0, 0); s.anchor = null; s.mode = 'air'; s.airTime = s.pitchRate = s.pitch = 0; s.flight = .05 }
      return
    }
    if (s.mode === 'push') {
      // Feet planted, back legs straightening: constant acceleration over the stroke, a = v2 / 2s [N].
      const acc = s.speed * s.speed / (2 * STROKE); s.pushed += dt; const gone = Math.min(STROKE, acc * s.pushed * s.pushed / 2)
      before.copy(pos); a.copy(s.leap).normalize(); pos.copy(s.from).addScaledVector(a, gone * .55); guard(before)
      vel.copy(a).multiplyScalar(acc * s.pushed); b.copy(s.leap).addScaledVector(up, -s.leap.dot(up)); if (b.lengthSq() > 1e-4) forward.lerp(b.normalize(), .5)
      settle(.2); if (gone >= STROKE) { vel.copy(s.leap); s.mode = 'air'; s.airTime = 0; }
      return
    }
    // Free flight. No steering: once the feet have left, the arc is set.
    s.airTime += dt
    const n = Math.max(1, Math.ceil(vel.length() * dt / .003)), h = dt / n
    for (let i = 0; i < n; i++) {
      before.copy(pos); vel.y -= G * h; vel.clampLength(0, 2.4); pos.addScaledVector(vel, h); guard(before)
      closest(pos, a); b.subVectors(pos, a); const d = b.length()
      if (d < R && s.airTime > .012) {
        b.multiplyScalar(1 / Math.max(d, 1e-6)); pos.copy(a).addScaledVector(b, R); if (b.dot(vel) > 0 && d > 1e-4) continue
        up.copy(b); land(); break
      }
    }
    if (s.mode !== 'ground') {
      // Belly toward the target through the middle of the flight, then the dragline
      // brakes the pitch and all eight legs come forward to meet the landing [H].
      const k = clamp(s.airTime / Math.max(.02, s.flight), 0, 1.2); s.near = T.MathUtils.smoothstep(k, .58, .95)
      const most = s.prey ? .72 : .45; s.pitch += k < .6 ? Math.min(s.pitchRate * dt, Math.max(0, most - s.pitch)) : -s.pitch * (1 - Math.exp(-dt * (s.prey ? 30 : 75)))
      c.set(vel.x, 0, vel.z); if (c.lengthSq() > .002) forward.lerp(c.normalize(), 1 - Math.exp(-dt * 60)).normalize()
      up.lerp(UP, 1 - Math.exp(-dt * 34)).normalize(); settle(1 - Math.exp(-dt * 60))
    }
    // The dragline: a spider that misses the table climbs back up its thread.
    if (pos.y < -.22 || Math.abs(pos.x) > 1.6 || pos.z > 1.2) dragline()
  }
  function update(dt, input, yaw) {
    const n = Math.max(1, Math.ceil(dt / (s.mode === 'ground' || s.mode === 'reel' ? .0085 : .003))); for (let i = 0; i < n; i++) step(dt / n, input, yaw)
    s.landing *= Math.exp(-dt * 11); if (!s.charging) s.charge *= Math.exp(-dt * 30)
  }
  return Object.assign(s, {update, plan, press, release: let_go, calm, reset, surface, closest})
}

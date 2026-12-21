// Movement. On a surface the spider is a small ball held at ride height by the
// closest point of the collision mesh, so walls, undersides, cables and the rim
// of a teacup are all just "ground". Metres and seconds.
import * as T from 'three'
import {RIDE} from './spider.js'
const V = T.Vector3, {clamp} = T.MathUtils, UP = new V(0, 1, 0)
const R = RIDE * .001, WALK = .19, GRAVITY = 1.9, SWING = 3.1
export const START = {at: new V(-.245, R, .335), facing: new V(-.42, 0, 1).normalize(), look: new V(.1, 0, -1).normalize()}  // it greets the camera, then turns to the window

export function createPlayer(bvh, anchors, events) {
  const pos = START.at.clone(), vel = new V(), up = new V(0, 1, 0), forward = START.facing.clone(), smoothUp = up.clone()
  const target = {point: new V(), distance: 0}, a = new V(), b = new V(), c = new V(), wish = new V(), right = new V(), q = new T.Quaternion(), m = new T.Matrix4(), before = new V(), ray = new T.Ray()
  const s = {mode: 'ground', pos, vel, up: smoothUp, forward, anchor: null, rope: 0, airTime: 0, squash: 0, crouch: 0, launch: START.at.clone(), safe: START.at.clone(), landing: 0, swingFrom: new V(), swingTime: 0, swung: 0, reel: 0, side: new T.Vector2(), best: null, orientation: new T.Quaternion()}
  const closest = (p, out) => { bvh.closestPointToPoint(p, target); return out.copy(target.point) }
  const surface = (p, out) => closest(p, out)

  function reset() {
    pos.copy(START.at); vel.set(0, 0, 0); up.copy(UP); smoothUp.copy(UP); forward.copy(START.facing); s.mode = 'ground'; s.anchor = null; s.squash = s.crouch = s.landing = 0; s.safe.copy(pos); s.launch.copy(pos); s.airTime = 0; settle(1)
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
    s.orientation.setFromRotationMatrix(m.makeBasis(c, smoothUp, forward))
  }
  function pick(yaw) {
    // The best bulb is ahead, above and within reach.
    a.set(-Math.sin(yaw), 0, -Math.cos(yaw)); let best = null, score = Infinity
    for (const p of anchors) {
      b.subVectors(p, pos); const d = b.length()
      if (d > .68 || b.y < .07) continue
      const flat = Math.hypot(b.x, b.z), ahead = flat > .001 ? (b.x * a.x + b.z * a.z) / flat : 0
      if (ahead < .1 && flat > .06) continue
      const k = Math.abs(flat - .2) * 1.5 + (1 - ahead) * .32 + d * .22
      if (k < score) { score = k; best = p }
    }
    return s.best = best
  }
  function jump(input, yaw) {
    if (s.mode !== 'ground') return false
    steer(input, yaw, UP, wish)
    const wall = 1 - Math.max(0, up.y)
    vel.multiplyScalar(.7).addScaledVector(up, .5 - .1 * wall).addScaledVector(input.lengthSq() < .02 ? forward : wish, input.lengthSq() < .02 ? .2 : .4)
    vel.y += .12 + wall * .28
    pos.addScaledVector(up, .0015); s.mode = 'air'; s.airTime = 0; s.launch.copy(pos).addScaledVector(up, -R); s.safe.copy(pos)
    events.jump(); return true
  }
  function attach(yaw) {
    const p = pick(yaw)
    if (!p || s.mode === 'ground') return false
    s.mode = 'swing'; s.anchor = p; s.rope = pos.distanceTo(p); s.swingTime = 0; s.swingFrom.copy(pos)
    a.set(-Math.sin(yaw), 0, -Math.cos(yaw)); vel.addScaledVector(a, .22)
    events.attach(p); return true
  }
  function release() {
    if (s.mode !== 'swing') return
    const p = s.anchor; s.mode = 'air'; s.anchor = null; s.airTime = .12
    vel.multiplyScalar(1.12); vel.y += .2; vel.clampLength(0, 1.75)
    events.release(p, s.swingFrom.distanceTo(pos))
  }
  function land(hard) {
    const fell = -vel.dot(up)
    s.mode = 'ground'; s.anchor = null; s.landing = clamp(fell * .9, .15, 1); s.safe.copy(pos)
    c.copy(vel).addScaledVector(up, -vel.dot(up)); if (c.lengthSq() > .003) forward.copy(c).normalize()
    vel.copy(c).clampLength(0, WALK); events.land(hard, fell)
  }
  function dragline() {
    s.side.set(Math.abs(s.swingFrom.copy(pos).x) > .85 ? 1 : 0, Math.abs(pos.z) > .5 ? 1 : 0)
    s.reel = 0; s.anchor = s.safe.clone(); s.anchor.x = clamp(s.anchor.x, -.84, .84); s.anchor.z = clamp(s.anchor.z, -.48, .48); s.anchor.y = Math.max(s.anchor.y, R) + .014; s.mode = 'reel'; events.rescue()
  }
  function step(dt, input, yaw) {
    if (s.mode === 'ground') {
      steer(input, yaw, smoothUp, wish); wish.addScaledVector(up, -wish.dot(up))
      const k = wish.length(); a.copy(wish).multiplyScalar(WALK)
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
      if (pos.y > -.02 && up.y > .5) s.safe.copy(pos)
      if (pos.y < -.17) dragline()
      return
    }
    if (s.mode === 'reel') {
      s.reel = Math.min(1, s.reel + dt / .75); const k = s.reel * s.reel * (3 - 2 * s.reel)
      before.copy(pos); pos.lerpVectors(s.swingFrom, s.anchor, k); pos.y += Math.sin(Math.PI * k) * .05
      // Swing wide of the table edge on the way up.
      const wide = Math.sin(Math.PI * k) * .1; pos.x += Math.sign(s.swingFrom.x) * wide * s.side.x; pos.z += Math.sign(s.swingFrom.z) * wide * s.side.y
      vel.subVectors(pos, before).divideScalar(Math.max(dt, 1e-4)).clampLength(0, 1); up.lerp(UP, .1).normalize(); settle(1 - Math.exp(-dt * 9))
      if (s.reel >= 1) { vel.set(0, 0, 0); s.anchor = null; s.mode = 'air'; s.airTime = 0 }
      return
    }
    s.airTime += dt
    const swing = s.mode === 'swing', n = Math.max(1, Math.ceil(vel.length() * dt / .003)), h = dt / n
    steer(input, yaw, UP, wish)
    for (let i = 0; i < n; i++) {
      before.copy(pos)
      vel.y -= (swing ? SWING : GRAVITY) * h
      vel.addScaledVector(wish, (swing ? .85 : .55) * h)
      if (!swing) vel.multiplyScalar(Math.exp(-h * .12))
      pos.addScaledVector(vel, h)
      if (swing) {
        s.swingTime += h
        // Reel in while clearing the crockery.
        const want = Math.max(.13, Math.min(s.rope, s.anchor.y - .15)); s.rope += clamp(want - s.rope, -.42 * h, .3 * h)
        a.subVectors(pos, s.anchor); const d = a.length()
        if (d > s.rope) { a.multiplyScalar(1 / d); pos.copy(s.anchor).addScaledVector(a, s.rope); const out = vel.dot(a); if (out > 0) vel.addScaledVector(a, -out) }
      }
      vel.clampLength(0, 1.75); guard(before)
      closest(pos, a); b.subVectors(pos, a); const d = b.length()
      if (d < R && s.airTime > .05) {
        b.multiplyScalar(1 / Math.max(d, 1e-6)); if (b.dot(vel) > 0 && d > 1e-4) { pos.copy(a).addScaledVector(b, R); continue }
        pos.copy(a).addScaledVector(b, R)
        if (swing && s.swingTime < .3) { vel.addScaledVector(b, -vel.dot(b)); continue }
        up.copy(b); if (swing) events.release(s.anchor, s.swingFrom.distanceTo(pos)); land(false); break
      }
    }
    if (s.mode !== 'ground') {
      // In the air the body lines up with the thread, or with its own arc.
      if (s.mode === 'swing') up.subVectors(s.anchor, pos).normalize(); else up.lerp(UP, 1 - Math.exp(-dt * 4)).normalize()
      c.copy(vel); if (s.mode === 'air') c.y *= .55
      if (c.lengthSq() > .01) forward.lerp(c.normalize(), 1 - Math.exp(-dt * 7))
      settle(1 - Math.exp(-dt * 9))
    }
    // The dragline: a spider that misses the table climbs back up its thread.
    if (pos.y < -.22 || Math.abs(pos.x) > 1.6 || pos.z > 1.2) dragline()
  }
  function update(dt, input, yaw) {
    const n = Math.max(1, Math.ceil(dt / .0085)); for (let i = 0; i < n; i++) step(dt / n, input, yaw)
    s.landing *= Math.exp(-dt * 11); pick(yaw)
  }
  return Object.assign(s, {update, jump, attach, release, reset, surface, closest})
}

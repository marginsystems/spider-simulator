// A recorded rival that was hit stops playing back its recording and fights. This drives a real player object,
// with the same movement as everybody else's spider, toward the nearest one it may hit. It walks in bursts, circles
// between attacks, crouches where everyone can see it, and leaps at half speed. Metres and seconds.
import * as T from 'three'
import {createPlayer, EDGE} from '../player.js'
import {posture} from './track.js'
import {NEAR} from './fight.js'
const V = T.Vector3, {clamp, lerp} = T.MathUtils, {abs, hypot, atan2, sin, cos, max, min, PI} = Math, UP = new V(0, 1, 0)
export const REACH = NEAR, RANGE = [.04, .09] // same contact distance as players, and from how far it leaps, m
const RIM = .05, SLOW = .5, LIP = .022, DAZE = .5, STUCK = 2, FAR = .105 // m from the edge of the table; how fast its leaps play; how far from the edge it still aims, or the leap would go over it; s; s; m, the longest leap
const mute = new Proxy({}, {get: () => () => {}}), sound = v => Number.isFinite(v.x + v.y + v.z)

export function createBrawler({bvh, pose, skill = .5, random = Math.random}) {
  skill = clamp(skill, 0, 1); const p = createPlayer(bvh, mute), {pos} = p, input = new T.Vector2(), d = new V(), to = new V(), spot = new V(), was = new V(), good = new V(), a = new V(), b = new V(), c = new V(), m = new T.Matrix4(), want = new T.Quaternion(), shown = new T.Quaternion(), speed = new V()
  const some = (from, to) => from + (to - from) * random(), sharp = (dull, keen) => lerp(dull, keen, skill), aimed = (dull, keen) => lerp(dull, keen, skill ** .6)
  let state = 'stalk', foe = null, rest = some(.3, .7), side = random() < .5 ? -1 : 1, burst = some(.4, .9), pause = 0, stay = 0, daze = 0, knocked = false, gone = false
  let crouch = 0, lock = 0, error = new V(), lead = 1, again = 0, blind = false, struck = false, best = 9, stale = 0, detour = 0, bend = 0, tries = 0, range = .07, ring = .08, yaw = 0, glance = false, blocked = 0, still = 0

  // It starts where the recording was. The first steps find the surface under it.
  pos.fromArray(pose.at); shown.fromArray(pose.q).normalize(); p.up.set(0, 1, 0).applyQuaternion(shown); p.forward.set(0, 0, 1).applyQuaternion(shown); p.orientation.copy(shown); p.launch.copy(pos); p.loose = 9; good.copy(pos)
  if (pos.y > -.02 && p.up.y > .5) p.safe.copy(pos)
  if (p.closest(pos, a).distanceTo(pos) > .0085) { p.mode = 'air'; p.flight = .2; if (pose.vel) p.vel.fromArray(pose.vel).clampLength(0, 1) }

  const inside = (v, rim) => { v.x = clamp(v.x, rim - EDGE[0], EDGE[0] - rim); v.z = clamp(v.z, rim - EDGE[1], EDGE[1] - rim); return v }
  // Walks along the flat direction x, z. Near the edge of the table only the part that leads back in is left.
  function walk(x, z, pace) {
    const l = hypot(x, z) || 1; x /= l; z /= l
    if (pos.y < -.003) { const wide = EDGE[0] - abs(pos.x) < EDGE[1] - abs(pos.z); x = wide ? -Math.sign(pos.x) : 0; z = wide ? 0 : -Math.sign(pos.z) || 1; pace = 1 } // over the edge: on its side and below, this leads back up
    else {
      const ox = abs(pos.x) - EDGE[0] + RIM, oz = abs(pos.z) - EDGE[1] + RIM, sx = Math.sign(pos.x), sz = Math.sign(pos.z)
      if (ox > 0 && x * sx > -.3) { x = -sx * min(.6, .2 + ox * 20); side = random() < .1 ? -side : side } if (oz > 0 && z * sz > -.3) { z = -sz * min(.6, .2 + oz * 20); side = random() < .1 ? -side : side }
    }
    yaw = atan2(-x, -z); input.set(0, pace)
  }
  const ready = () => { rest = max(.05, some(1.2, sharp(2.5, 1.7))); ring = some(.065, .1); range = some(.055, RANGE[1]); best = 9; stale = 0 }
  // Where it will be when the leap arrives, as well as this one can guess.
  function guess(left) {
    if (foe.leaping) return
    spot.copy(foe.vel).clampLength(0, .3).multiplyScalar(lead * (left + .05 + clamp(p.flight || .1, .06, .16) / SLOW)).add(foe.pos).add(error)
    a.subVectors(spot, pos); const l = hypot(a.x, a.z), k = l > FAR ? FAR / l : 1; spot.x = pos.x + a.x * k; spot.z = pos.z + a.z * k; inside(spot, LIP)
  }
  function begin(feel) {
    p.press(); if (!p.charging) return
    if (!feel) spot.copy(foe.pos) // if that one leaps before the first guess, this is where it was
    state = 'crouch'; crouch = some(sharp(.5, .35), sharp(.7, .5)); lock = aimed(.2, .06); blind = feel; again = 0; lead = some(aimed(.1, .9), aimed(1.05, 1.1))
    const turn = random() * 2 * PI, off = random() * aimed(.015, .003); error.set(cos(turn) * off, 0, sin(turn) * off)
  }
  // Plans the leap to this place. If something is in the way there, it stays with the last one that was clear.
  const kept = {leap: new V(), lift: new V(), aim: new V(), flight: 0}
  function take(at) {
    p.plan(input, atan2(pos.x - at.x, pos.z - at.z), at)
    if (p.prey) { for (const k of ['leap', 'lift', 'aim']) kept[k].copy(p[k]); kept.flight = p.flight } else if (state === 'crouch') { for (const k of ['leap', 'lift', 'aim']) p[k].copy(kept[k]); p.flight = kept.flight; p.prey = true }
    return p.prey
  }
  const drop = wait => { p.calm(); state = 'stalk'; rest = max(rest, wait) }

  function decide(dt) {
    input.set(0, 0); glance = false; rest -= dt
    if (p.leaping || p.mode !== 'ground' || p.climb) { if (p.climb) { input.set(0, 1); if (rest < 0 && detour <= 0) stale += dt } return }
    if (state === 'leap') { state = 'stalk'; ready(); stay = some(.12, .3) }
    if (daze > 0) { daze -= dt; return }
    if (stay > 0) { stay -= dt; return }
    if (!foe) { if (state === 'crouch') drop(.3); if (pos.y < -.003 || p.up.y < .5) walk(sin(bend), cos(bend), 1); return }
    d.subVectors(foe.pos, pos); const far = hypot(d.x, d.z), apart = d.length()
    if (state === 'crouch') {
      crouch -= dt; again -= dt
      if (!blind && (apart > .16 || apart < .02)) return drop(.25)
      if (again <= 0 && (crouch > lock || p.ready < .02)) { again = .05; if (!blind) { guess(crouch); take(spot) } }
      if (crouch <= 0) { if (blind || p.prey) { struck = false; state = 'leap'; p.release() } else { drop(.2); stale += .5 } }
      return
    }
    if (pos.y < -.003) return walk(0, 0, 1)
    if (detour > 0) { detour -= dt; const s = sin(bend), k = cos(bend); return walk(d.x * k + d.z * s, d.z * k - d.x * s, 1) }
    if (rest > 0) {
      // Between attacks it goes round the other one, with its face toward it, and gives way when it comes close.
      glance = apart < .25; burst -= dt; if (burst < -pause) { burst = some(.3, .9); pause = some(.15, .5); if (random() < .3) side = -side }
      const off = clamp((far - ring) / .03, -1.4, 1.4); if (p.push > .25) { side = -side; p.push = 0 }
      if (burst > 0 || far < .045) { const x = d.x / (far || 1), z = d.z / (far || 1); walk(x * off - z * side, z * off + x * side, far > .2 ? .9 : far < .045 ? .75 : .42) }
      return
    }
    // Two seconds without getting closer: another way, and every third time a leap in that direction.
    stale += dt; if (apart < best - .012) { best = apart; stale = 0 }
    if (stale > STUCK) {
      stale = 0; best = 9; tries++; side = -side; bend = side * some(.8, 2.2); detour = some(.7, 1.4) * (1 + .4 * min(tries, 4))
      if (tries % 3 === 0 && p.up.y > .5) { const s = sin(bend), k = cos(bend); input.set(0, 1); yaw = atan2(-(d.x * k + d.z * s), -(d.z * k - d.x * s)); p.charge = .4; p.plan(input, yaw, null); input.set(0, 0); if (abs(p.aim.x) < EDGE[0] - RIM && abs(p.aim.z) < EDGE[1] - RIM && p.aim.y > -.001) begin(true) }
      return
    }
    again -= dt
    if (apart < range && apart > RANGE[0] && !foe.leaping) {
      glance = true
      if (again <= 0) { again = .12; if (take(inside(spot.copy(foe.pos), LIP))) { tries = 0; return begin(false) } blocked = .5 }
      blocked -= dt; if (blocked > 0) { if (p.push > .25) { side = -side; p.push = 0 } return walk(d.x * .35 - d.z * side, d.z * .35 + d.x * side, .62) } // something is between them: it looks for a place from where the way is clear
    }
    if (apart < RANGE[0] + .004) { glance = true; return walk(-d.x, -d.z, .7) }
    // It runs, stops for a look, and runs again, as they do.
    burst -= dt; if (burst < -pause) { burst = some(.4, 1); pause = some(sharp(.15, .04), sharp(.35, .14)) }
    if (burst < 0) { glance = apart < .25; return }
    inside(to.copy(foe.pos), RIM); walk(to.x - pos.x, to.z - pos.z, apart < .12 ? .62 : 1)
  }
  // Sideways steps show it with its face to the other one. Everything else shows the body as it moves.
  function look(dt) {
    if (p.thrown || p.roll) return shown.copy(p.orientation)
    want.copy(p.orientation); const calm = p.mode === 'ground' && !p.climb && p.up.y > .5
    if (glance && foe && calm && state !== 'crouch') { b.copy(p.up); a.subVectors(foe.pos, pos).addScaledVector(b, -a.dot(b)); if (a.lengthSq() > 1e-6) { a.normalize(); c.crossVectors(b, a); want.setFromRotationMatrix(m.makeBasis(c, b, a)); if (p.vel.lengthSq() < 1e-6) p.forward.lerp(a, 1 - Math.exp(-dt * 9)).normalize() } }
    shown.slerp(want, 1 - Math.exp(-dt * (p.mode !== 'ground' ? 40 : p.climb ? 25 : 11))).normalize()
  }
  // Did this step of the leap touch somebody?
  function touch(foes) {
    a.subVectors(pos, was); const l = a.lengthSq(); let hit = null, near = REACH
    for (const f of foes) if (!f.safe && sound(f.pos)) {
      const k = l ? clamp(b.subVectors(f.pos, was).dot(a) / l, 0, 1) : 0, x = b.copy(was).addScaledVector(a, k).distanceTo(f.pos)
      if (k > 0 && x < near && p.open(was, f.pos)) { near = x; hit = f }
    }
    return hit
  }
  function step(dt, foes) {
    if (!(dt > 0)) return null
    dt = min(dt, .05)
    if (gone) { // whoever is beaten in the air still comes down
      speed.set(0, 0, 0); if (still > .6) return null
      still = p.mode === 'ground' ? still + dt : 0; input.set(0, 0); was.copy(pos); p.update(dt, input, yaw); if (sound(pos)) good.copy(pos); else { pos.copy(good); still = 1 }
      speed.subVectors(pos, was).divideScalar(dt); shown.copy(p.orientation); return null
    }
    let near = Infinity; const old = foe?.id; foe = null
    for (const f of foes) if (!f.safe && sound(f.pos) && sound(f.vel)) { const x = f.pos.distanceTo(pos) * (f.id === old ? .8 : 1); if (x < near) { near = x; foe = f } }
    if (foe && foe.id !== old) { best = 9; stale = 0 }
    decide(dt); was.copy(pos); const leaping = p.leaping, slow = state === 'leap' && !knocked
    p.update(dt * (slow ? SLOW : 1), input, yaw)
    if (!sound(pos) || !sound(p.vel)) { pos.copy(good); p.vel.set(0, 0, 0); p.mode = 'ground'; p.climb = p.rope = null; p.leaping = p.thrown = false; p.pitch = p.roll = 0; p.up.copy(UP); p.forward.set(0, 0, 1); p.orientation.identity(); p.loose = 9; p.calm(); state = 'stalk' } else good.copy(pos)
    if (knocked && p.mode === 'ground') { knocked = false; daze = DAZE; ready(); rest = min(rest, 1) }
    speed.subVectors(pos, was).divideScalar(dt); look(dt)
    if (!(leaping || p.leaping) || struck || knocked) return null
    const hit = touch(foes); if (!hit) return null
    // It bounces off the one it hit, and does not come down inside it.
    struck = true; if (p.mode === 'air') { state = 'leap'; a.subVectors(pos, hit.pos).setY(0); if (a.lengthSq() < 1e-6) a.copy(p.vel).negate().setY(0); if (p.bounce) p.bounce(a.clone()); else p.vel.copy(a.normalize().multiplyScalar(.18)).setY(.3) }
    return hit
  }
  function knock(v) {
    if (gone || !sound(v)) return
    if (p.knock) { if (p.knock(v) === false) return } // it hangs on its thread and cannot be hit there
    else { p.mode = 'air'; p.climb = p.rope = p.root = null; p.haul = p.pitchRate = p.airTime = 0; p.flight = .25; p.prey = false; p.vel.copy(v); const off = p.vel.dot(p.up); if (off < .2) p.vel.addScaledVector(p.up, .2 - off) }
    p.calm(); p.leaping = false; state = 'stalk'; detour = stay = daze = blocked = 0; knocked = struck = true
  }
  function beaten() { if (gone) return; gone = true; p.calm(); p.leaping = false; p.down = true; foe = null; state = 'stalk'; if (p.mode === 'ground') { p.climb = null; p.vel.set(0, 0, 0); p.roll ||= .05 } }
  const at = () => ({here: true, at: pos.toArray(), q: shown.toArray(), ...posture(p), vel: speed.toArray(), speed: speed.length(), cut: false, flat: false})
  return {step, at, knock, beaten, pos, player: p, get state() { return gone ? 'out' : daze > 0 || knocked ? 'dazed' : state }}
}

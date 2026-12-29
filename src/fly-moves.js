// How a fly stands, walks, lands, drinks and cleans itself, copied from close-up footage of living flies.
// What it does next follows from the clock and its number alone, so in the shared kitchen everybody sees the same.
// `pose` works out where every part is. It runs just before a fly is drawn, so one that nobody sees costs nothing.
import * as T from 'three'
import {JOINTS, HEAD, ROSTRUM, HAUSTELLUM, ABDOMEN, LEGS, WINGS, BEAT, BODY, UNIT, FLOOR} from './bottle.js'

const V = T.Vector3, {smoothstep, clamp, lerp} = T.MathUtils, TAU = Math.PI * 2, ease = x => x * x * (3 - 2 * x)
export const STAND = 0, FRONT = 1, HIND = 2, FEED = 3, WALK = 4, SPELL = 2.7 // the last is how many seconds it does one thing
// Always the same number from 0 to 1 for the same fly, spell and question.
export const dice = (f, n, k = 0) => { const s = Math.sin((f.index + 1) * 127.1 + n * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s) }
export function doing(f, time) {
  const u = time / SPELL + f.phase * .7, n = Math.floor(u), x = dice(f, n)
  return {n, t: (u - n) * SPELL, act: x < .4 ? FRONT : x < .57 ? HIND : x < .73 ? FEED : x < .9 ? WALK : STAND}
}

// Feet, for the right side: where they stand, how they reach for the ground, and how they are drawn up in flight or in the jaws.
// Each is the tip of the foot and the ankle.
const STANCE = [[1.32, 2.7], [2.9, .22], [2.15, -3.5]]
const REACH = [[1.55, -2.5, 3], [3.05, -2.55, .35], [2.25, -2.75, -2.9]], REACHED = [[1.05, -1.95, 2.15], [1.85, -1.95, .28], [1.6, -1.95, -2.05]]
const TUCK = [[.4, -2.05, .95], [1.05, -2.05, -1.75], [.85, -2.1, -3.9]], TUCKED = [[.55, -1.55, 1.95], [1.1, -1.6, -.5], [.95, -1.65, -2.6]]
const CURL = [[.12, -1.75, 1.35], [.1, -1.95, .2], [.12, -1.8, -1.1]], CURLED = [[.8, -1.55, 1.95], [1.15, -1.75, .1], [.85, -1.6, -1.9]]
const TRIPOD = [0, 1, 1, 0, 0, 1] // a fly walks on three legs at a time: front and back of one side with the middle one of the other
const SWING = .05, LIFT = .42, AWRY = .34 // seconds a step takes, how high the foot goes, and how far out of place it may get before it steps

export const start = () => ({feet: Array.from({length: 6}, () => ({at: new V(), old: new V(), up: new V(0, 1, 0), t: 1, down: 0, held: false, rest: new V(), was: new V()})), front: 0, wipe: 0, side: 1, hind: 0, combR: 0, combL: 0, feed: 0, sip: 0, wary: 0, dead: 0, fly: 0, reach: 0, lift: 0, sink: 0, sinking: 0, nod: 0, nodding: 0, yaw: 0, pitch: 0, roll: 0, fresh: true})

// `ground(p, up)` moves p along `up` on to whatever is there.
export function createMoves(ground) {
  const B = new T.Matrix4(), M = new T.Matrix4(), N = new T.Matrix4(), q = new T.Quaternion(), back = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), one = new V(1, 1, 1), at = new V()
  const hip = new V(), toe = new V(), knee = new V(), pole = new V(), other = new V(), way = new V(), ankle = new V(), joint = new V(), mid = new V(), u = new V(), v = new V(), x = new V(), y = new V(), z = new V(), up = new V(), plan = new V()
  // Part `n` begins at `from` and points to `to`, with its back towards `over`.
  function put(out, n, from, to, over) {
    z.subVectors(to, from).normalize(); x.crossVectors(over, z); if (x.lengthSq() < 1e-8) x.set(1, 0, 0); x.normalize(); y.crossVectors(z, x)
    out.set([x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, from.x, from.y, from.z, 1], n * 16)
  }
  // The joint between two parts of the lengths a and b that go from p to q. It bends towards `side`.
  function bend(p, q, a, b, side, to) {
    u.subVectors(q, p); const d = clamp(u.length(), Math.abs(a - b) + .02, a + b - .002); u.normalize(); v.copy(side).addScaledVector(u, -side.dot(u)).normalize()
    const along = (a * a - b * b + d * d) / (2 * d); return to.copy(p).addScaledVector(u, along).addScaledVector(v, Math.sqrt(Math.max(0, a * a - along * along)))
  }
  const DOWN = new V(0, -1, 0)
  // A whole leg: hip, ankle, tip of the foot, and where the knee goes.
  function leg(out, k, over) {
    const [a, b, c, d] = JOINTS.legs[k >> 1].bone, n = LEGS + k * 4, foot = c + d, far = a + b - .01
    u.subVectors(ankle, hip); const long = u.length(); if (long > far) ankle.copy(hip).addScaledVector(u, far / long)
    u.subVectors(toe, ankle); const left = u.length(); if (left > foot * .998) toe.copy(ankle).addScaledVector(u, foot * .998 / left)
    bend(hip, ankle, a, b, knee, joint); bend(ankle, toe, c, d, over, mid)
    put(out, n, hip, joint, knee); put(out, n + 1, joint, ankle, knee); put(out, n + 2, ankle, mid, knee); put(out, n + 3, mid, toe, v.set(0, 1, 0).addScaledVector(knee, .2))
  }
  // Moves the foot this far towards a place, with the ankle `foot` behind it.
  const mix = (k, goal, foot, w) => { const {bone} = JOINTS.legs[k >> 1]; toe.lerp(goal, w); ankle.lerp(goal.addScaledVector(foot, -(bone[2] + bone[3]) * .97), w) }

  // `open` is how far a wing gets round its beat while the picture is taken.
  function pose(f, dt, time, model, out, open) {
    const s = f.moves, {g} = f, flying = f.alive && f.trip < 1, unit = UNIT * f.pop || UNIT, go = (k, to, rate) => { s[k] += (to - s[k]) * (1 - Math.exp(-dt * rate)) }
    const {act, n, t} = doing(f, time), left = flying ? (1 - f.trip) * f.time : 0, calm = f.alive && !flying && f.alarm < .15 && f.sat > .5, on = a => calm && act === a ? 1 : 0, rub = TAU * 6.5 * time + f.phase, comb = TAU * 4.2 * time
    const fresh = s.fresh || dt > .3; s.fresh = false
    // Rub the front feet, wipe the head, rub again. At the back: rub, then one leg strokes that side and then the other.
    go('front', on(FRONT), 13); go('wipe', on(FRONT) && t > .85 && t < 1.8 ? 1 : 0, 19); if (s.wipe < .03) s.side = dice(f, n, 5) < .5 ? -1 : 1
    go('hind', on(HIND), 9); go('combR', on(HIND) && t > .8 && t < 1.45 ? 1 : 0, 15); go('combL', on(HIND) && t > 1.45 && t < 2.1 ? 1 : 0, 15)
    go('feed', on(FEED), 10); go('sip', on(FEED) && t > .25 && (t < 1.35 || t > 1.62) && t < SPELL - .2 ? 1 : 0, 15)
    go('wary', f.alive && !flying ? smoothstep(f.alarm, .12, .8) : 0, 16); go('fly', flying ? 1 : 0, 18); go('reach', flying && left < .15 ? 1 : 0, 24); go('dead', f.alive ? 0 : 1, 22)
    go('lift', calm && act === STAND && t < .2 ? .4 : 0, 30)
    // The body gives when it comes down, and swings back up on its legs.
    for (let i = 0, k = Math.max(1, Math.ceil(dt * 240)), h = dt / k; i < k && k < 90; i++) { s.sinking += (-2100 * s.sink - 40 * s.sinking) * h; s.sink += s.sinking * h; s.nodding += (-1500 * s.nod - 34 * s.nodding) * h; s.nod += s.nodding * h }
    if (fresh) s.sink = s.sinking = s.nod = s.nodding = 0
    const {front, wipe, hind, feed, sip, wary, dead} = s, sit = (1 - s.fly) * (1 - dead)

    // A borrowed shape of one piece stays level: its legs do not bend.
    if (model.jointed) { at.set(0, sit * (s.sink - .24 - .26 * feed - .3 * wary + .1 * hind + .012 * Math.sin(time * 5.1 + f.phase)), sit * (-.16 * front + .2 * hind + .1 * feed)); e.set(sit * (s.nod + .2 * feed + .37 * hind - .05 * front + .05 * wary + .012 * front * Math.sin(rub)), 0, sit * .03 * (s.combR - s.combL)) } else { at.set(0, sit * s.sink, 0); e.set(0, 0, 0) }
    B.compose(at, q.setFromEuler(e), one); B.toArray(out, BODY * 16)

    // Head: quick small looks while it stands, down to eat, and on its side to be wiped.
    const look = Math.floor(time / .42 + f.phase * 5), idle = k => dice(f, look, k + 20) - .5, still = calm && act !== FEED ? 1 - front : 0
    go('yaw', still * idle(0) * .5 + front * (1 - wipe) * .05 * Math.sin(comb * .5), 34); go('pitch', still * idle(1) * .2 + front * .14 + wipe * .2 + feed * .34 + s.fly * .2 + dead * .35 - hind * .22 - wary * .1, 28); go('roll', still * idle(2) * .28 + wipe * s.side * 1.2, 30)
    N.compose(at.copy(JOINTS.neck), q.setFromEuler(e.set(s.pitch, s.yaw, s.roll)), one); N.premultiply(B)
    if (model.jointed) {
      N.toArray(out, HEAD * 16)
      // The mouth unfolds like a Z until its lips are on the ground, dabs, drinks and folds up again.
      const pump = sip * Math.sin(TAU * 5 * time), k = ease(clamp(sip, 0, 1)); back.setFromRotationMatrix(N).invert(); hip.copy(JOINTS.mouth).applyMatrix4(N)
      const drop = clamp(hip.y - FLOOR - .03, .3, 1.18), a = JOINTS.snout, b = .71, inner = Math.acos(clamp((a * a + drop * drop - b * b) / (2 * a * drop), -1, 1)), outer = Math.acos(clamp((b * b + drop * drop - a * a) / (2 * b * drop), -1, 1))
      other.copy(DOWN).applyQuaternion(back); const down = Math.atan2(-other.y, other.z), first = lerp(2.86, down + inner, k), second = lerp(.06, down - outer, k) + .03 * pump
      M.compose(JOINTS.mouth, q.setFromAxisAngle(x.set(1, 0, 0), first), one); M.premultiply(N).toArray(out, ROSTRUM * 16)
      at.set(0, -Math.sin(first), Math.cos(first)).multiplyScalar(a).add(JOINTS.mouth); M.compose(at, q.setFromAxisAngle(x.set(1, 0, 0), second), y.set(1 + .22 * k + .1 * pump, 1 + .22 * k + .1 * pump, 1)); M.premultiply(N).toArray(out, HAUSTELLUM * 16)
      const breath = 1 + .012 * Math.sin(time * 7 + f.phase) + .022 * sip * Math.sin(TAU * 2.2 * time); M.compose(JOINTS.waist, q.setFromEuler(e.set(-.05 + .07 * s.fly - .16 * hind - .3 * dead + s.nod * .8, 0, 0)), y.set(1, 1 + (breath - 1) * 1.5, breath)); M.premultiply(B).toArray(out, ABDOMEN * 16)
      legs(f, s, dt, time, out, {flying, fresh, unit, rub, comb, left, front, wipe, hind, dead})
    } else [0, 1].forEach(k => { const m = k ? -1 : 1, h = model.hips[k]; if (!h) return; M.compose(at.set(h.x, h.y, h.z), q.setFromEuler(e.set(-front * (.42 + .13 * Math.sin(rub + k * Math.PI)) + .5 * s.fly, -m * front * .33, 0)), one); M.premultiply(B).toArray(out, (LEGS + k * 4) * 16) })

    // Wings: folded over the back, lifted to be cleaned, or beating. The left one mirrors the right.
    const wide = clamp((f.spread - .3) / .7, 0, 1), rest = 1 - f.spread, turn = time * 1257 + f.phase
    for (let k = 0; k < 2; k++) {
      const m = k ? -1 : 1, own = k ? s.combL : s.combR, raise = s.lift + hind * .2 + own * (.16 + .07 * Math.sin(comb)) + wary * .12
      e.set(-.12 * rest + wide * Math.cos(turn) * .5, m * (1.12 * rest + .12 * f.spread - raise * .55), m * (.1 * rest + raise * .5 + f.spread * .25 + wide * Math.sin(turn) * .95)); M.compose(at.copy(JOINTS.wing).setX(JOINTS.wing.x * m), q.setFromEuler(e), one); M.premultiply(B).toArray(out, (WINGS + k) * 16)
    }
    out.set([wide * smoothstep(open, .25, 1.5), turn, Math.min(open, TAU), wide], BEAT * 16)
  }

  function legs(f, s, dt, time, out, {flying, fresh, unit, rub, comb, left, front, wipe, hind, dead}) {
    const {g} = f, {feet} = s; back.copy(g.quaternion).invert(); up.set(0, 1, 0).applyQuaternion(g.quaternion)
    const local = (p, to) => to.copy(p).sub(g.position).applyQuaternion(back).divideScalar(unit), world = (p, to) => to.copy(p).multiplyScalar(unit).applyQuaternion(g.quaternion).add(g.position)
    // Which feet are out of place, and is the other three-legged half still in the air?
    let step = -1, worst = AWRY; const busy = [false, false]; let landed = 0
    feet.forEach((o, k) => { const m = k & 1 ? -1 : 1, [sx, sz] = STANCE[k >> 1]; o.rest.set(sx * m, FLOOR + .03, sz); world(o.rest, plan); if (o.held && !fresh) o.lead = clamp(.06 / Math.max(dt, .004), 0, 6); else o.lead = 0; other.subVectors(plan, o.was).multiplyScalar(o.lead).clampLength(0, unit * .75); o.was.copy(plan); o.rest.copy(plan).add(other); o.out = plan.distanceTo(o.at) / unit; if (o.t < 1) busy[TRIPOD[k]] = true })
    if (!flying && !dead) feet.forEach((o, k) => { if (o.held && o.t >= 1 && o.out > worst && !busy[0] && !busy[1]) { worst = o.out; step = TRIPOD[k] } })
    const surface = p => { p.addScaledVector(up, -unit * .03); ground(p, up, unit); return p.addScaledVector(up, unit * .03) }
    feet.forEach((o, k) => {
      const pair = k >> 1, m = k & 1 ? -1 : 1, cleans = pair === 0 ? front : pair === 2 ? hind : 0; hip.copy(JOINTS.legs[pair].hip); hip.x *= m; hip.applyMatrix4(B)
      // In the air: drawn up, or stretched out for the ground, or limp in the jaws and kicking a little at first.
      const kick = dead * Math.exp(-3 * Math.max(0, 1.7 - f.held)) * Math.sin(time * 58 + k * 2.4) * .4, r = ease(clamp(s.reach, 0, 1))
      toe.fromArray(TUCK[pair]).lerp(way.fromArray(REACH[pair]), r).lerp(way.fromArray(CURL[pair]), dead); toe.x *= m; toe.y += kick; toe.z += kick * .6; toe.applyMatrix4(B)
      ankle.fromArray(TUCKED[pair]).lerp(way.fromArray(REACHED[pair]), r).lerp(way.fromArray(CURLED[pair]), dead); ankle.x *= m; ankle.y += kick * .6; ankle.applyMatrix4(B)
      // Letting go and taking hold. A foot only holds on to ground from this flight: nobody may have watched it leave the last.
      if (o.held) { const far = local(o.at, plan).distanceTo(hip), [a, b, c, d] = JOINTS.legs[pair].bone; if (!f.alive || flying && o.flight !== f.flight && (f.trip * f.time > .06 || far > (a + b + c + d) * .9)) { o.held = false; o.old.copy(plan) } }
      else if (f.alive && (!flying || f.trip > .7 && left < .2 && s.reach > .5)) {
        // The plane it is about to stand on, `FLOOR` below where the body comes to rest.
        world(toe, plan); const high = other.copy(plan).sub(f.home).sub(f.step).dot(f.up) / unit - FLOOR
        if (!flying || high < .06) { if (!flying) plan.copy(o.rest); o.old.copy(toe); o.at.copy(surface(plan)); o.held = true; o.flight = f.flight; o.t = 1; if (!landed++ && !feet.some(p => p !== o && p.held)) { s.sinking = -15; s.nodding = 3.2 } }
      }
      o.down = clamp(o.down + (o.held ? dt / .045 : -dt / .075), 0, 1)
      if (fresh || o.held && o.out > 4.5) { if (o.held) { o.at.copy(surface(plan.copy(o.rest))); o.t = 1; o.down = 1 } else o.down = 0 }
      // A step. A foot that is up to be cleaned comes down where it belongs by then.
      else if (o.held && cleans > .96) { o.at.copy(surface(plan.copy(o.rest))); o.t = 1 }
      else if (o.held && step === TRIPOD[k] && o.out > .1) { o.from ||= new V(); o.from.copy(o.at); o.at.copy(surface(plan.copy(o.rest))); o.t = 0 }
      if (o.t < 1) o.t = Math.min(1, o.t + dt / SWING)
      if (o.down > 0) {
        if (o.held) { plan.copy(o.at); if (o.t < 1) { const w = ease(o.t); plan.lerpVectors(o.from, o.at, w).addScaledVector(up, Math.sin(Math.PI * w) * LIFT * unit) } local(plan, way) } else way.copy(o.old)
        // On the ground the foot lies almost flat and points away from the hip.
        other.set(way.x - hip.x, 0, way.z - hip.z).normalize().multiplyScalar(.91).setY(-.41); mix(k, way, other, ease(o.down))
      }
      knee.set(m * .75, .6, pair === 0 ? .35 : 0).lerp(pole.set(m * .4, 1, pair === 0 ? .15 : pair === 2 ? -.12 : 0), ease(o.down)); if (pair === 0) knee.lerp(pole.set(m, .55, -.1), Math.max(front, 0) * .8).normalize()
      let bow = DOWN
      if (cleans > .004) {
        const c = ease(clamp(cleans, 0, 1)), turn = rub + (m < 0 ? Math.PI : 0)
        if (pair === 0) {
          // In front of the face the feet cross and slide over each other, first one on top and then the other.
          way.set(-.1 * m, -1.12 + .1 * Math.cos(turn), 3.42 + .27 * Math.sin(turn)).applyMatrix4(B); other.set(-.38 * m, .1 + .1 * Math.cos(turn), .92).normalize().transformDirection(B); mix(k, way, other, c)
          if (wipe > .004) {
            // Then they go up over the head, that is held on its side, and pull down over eyes and face.
            const p = comb + (m < 0 ? .5 : 0), down = .5 - .5 * Math.cos(p), away = .16 * Math.max(0, -Math.sin(p)), a = lerp(1.35, -.25, down), w = ease(clamp(wipe, 0, 1))
            way.set((.36 - .1 * down) * m, Math.sin(a) * (.98 + away), .42 + Math.cos(a) * (.72 + away)).add(JOINTS.neck).applyMatrix4(B); other.set(-.28 * m, lerp(.62, .86, down), lerp(-.62, -.42, down)).normalize().transformDirection(B); mix(k, way, other, w)
          }
        } else {
          const own = m > 0 ? s.combR : s.combL
          way.set(-.08 * m, -1.62 + .1 * Math.cos(turn), -4.25 + .3 * Math.sin(turn)).applyMatrix4(B); other.set(-.36 * m, .08 + .1 * Math.cos(turn), -.92).normalize().transformDirection(B); mix(k, way, other, c)
          // One leg strokes the wing and the side of the abdomen, from front to back.
          if (own > .004) { const p = comb, back = .5 - .5 * Math.cos(p), off = .2 * Math.max(0, -Math.sin(p)); way.set((.3 - .1 * back) * m, .8 + off - .48 * back, -1.75 - 1.9 * back).applyMatrix4(B); other.set(-.84 * m, .04 - .12 * back, -.42).normalize().transformDirection(B); mix(k, way, other, ease(clamp(own, 0, 1))) }
        }
      }
      leg(out, k, bow)
    })
  }
  return pose
}

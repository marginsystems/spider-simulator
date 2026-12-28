// Eight claws on one strand. A claw that holds stays on its spot of the silk, whatever the body and the strand do, until
// its turn comes: it lets go, swings out and past the others, and takes hold further on. Beyond a knot it stands on the
// ground instead, so the first feet stand before the last ones let go of the silk. Only the place of the body on the
// strand goes in, so the spiders of others climb the same way.
//   In a real spider the legs of a pair take turns, and along one side they follow each other in a wave, with more than half of
//   them holding on at any moment (Weihmann 2013, PLoS ONE 8:e65788). On its thread the front two pairs do the hauling
//   and the last one trails (Hill 2006).
// Lengths of the animal are in mm, places on the strand in m.
import * as T from 'three'

const V = T.Vector3, {clamp, lerp, smootherstep, damp} = T.MathUtils, {abs, min, max, sign, sin, ceil, PI} = Math
const REST = [12.6, 5.4, -2.6, -9.8], MOVE = [10, 4.4, -.6, -5.2], TRAIL = [11, 6, -6, -11.4], WIDE = [2.4, 4.4, 4.4, 2.6] // how far ahead of the middle each pair holds: hanging still, climbing and sliding down; and how far to the side
const TURNS = [0, .22, .44, .66] // of a round, by which each pair is ahead of the one in front of it
const SWING = .052, LAZY = .13 // s a leg is off the silk, climbing and when it only shifts its weight
const GROUND = 0, SILK = 1

export function createGait(legs) {
  const feet = legs.map((leg, i) => ({leg, on: GROUND, a: 0, p: new V(), k: 1, time: SWING, wait: 0, from: new V(), done: false, hook: 0, fid: 0, over: false, far: 99, base: new V(), drift: new V(), goal: 0, rate: 0, reach: leg.bone[0] + leg.bone[1] + leg.bone[2], turn: (TURNS[leg.row] + (leg.side < 0 ? .5 : 0)) % 1}))
  const u = new V(), x = new V(), z = new V(), spot = new V(), p = new V(), hip = new V()
  let live = false, was = 0, round = 0, speed = 0, calm = 0, lazy = 1, dice = 7, holds = 8, tilt = 0
  const random = () => (dice = dice * 16807 % 2147483647) / 2147483647
  const other = f => feet[legs.indexOf(f.leg) ^ 1]

  // `matrix` is the body in the world, `inverse` the way back, `touch` finds the ground nearest to a place.
  function step(dt, r, matrix, inverse, touch, offset) {
    const {line} = r, {length} = line, now = r.at
    line.along(clamp(now, 0, length), u); x.setFromMatrixColumn(matrix, 0).normalize(); z.setFromMatrixColumn(matrix, 2).normalize(); const cx = x.dot(u), cz = z.dot(u)
    const fresh = !live; if (fresh) { live = true; was = now; speed = 0; calm = 0; round = now / .024; feet.forEach(begin) }
    else if (abs(now - was) > .03) { was = now; feet.forEach(f => { f.k = .999; f.from.copy(f.leg.foot) }) } // it was somewhere else for a while
    const way = now - was, n = clamp(ceil(max(dt / .008, abs(way) / .0015)), 1, 14), h = dt / n
    if (dt > 0) speed = damp(speed, way / dt, 40, dt)
    const fast = min(1, abs(speed) / .13), zip = r.zip || 0, m = sign(speed), charge = r.charge || 0
    calm = abs(speed) < .005 ? calm + dt : 0
    // How each resting place moves in the world: a body that turns or rears up takes its feet along, and a step lands where the foot will be needed.
    for (const f of feet) { p.copy(f.leg.rest).applyMatrix4(matrix); if (fresh || !dt) f.drift.set(0, 0, 0); else f.drift.lerp(spot.subVectors(p, f.base).divideScalar(dt).clampLength(0, .5), 1 - Math.exp(-40 * dt)); f.base.copy(p) }
    const stride = lerp(.007, lerp(.0142, .0165, zip), fast), loop = stride + abs(speed) * SWING, bears = stride / loop, spread = 1 - .12 * charge

    // Where this claw belongs when the body is at `b`, along the strand.
    const place = (f, b) => { const {row, side} = f.leg, far = lerp(lerp(REST[row], MOVE[row], fast), TRAIL[row], zip) * spread; return b + (far * cz + side * WIDE[row] * cx + side * (row % 2 ? 1 : -1) * .7) * .001 + f.fid }
    for (const f of feet) { const goal = place(f, now); f.rate = fresh || !dt ? 0 : damp(f.rate, clamp((goal - f.goal) / dt, -.6, .6), 50, dt); f.goal = goal }
    // The next hold: on the silk, or on the ground beyond the knot if a leg gets there.
    function aim(f, b, left) {
      let a = place(f, b) + m * fast * stride / 2 + f.rate * left
      // Never further than the leg gets, also while the body is still turning round.
      hip.copy(f.leg.root).add(offset).applyMatrix4(matrix); const mid = clamp(b, 0, length); spot.copy(hip).sub(line.at(mid, p)); const along = spot.dot(u), wide = Math.sqrt(max(0, (f.reach * .00093) ** 2 - max(0, spot.lengthSq() - along * along))); a = clamp(a, mid + along - wide, mid + along + wide)
      if (a < -.0006 || a > length + .0006) {
        p.copy(f.leg.rest); p.x *= .94; p.applyMatrix4(matrix).addScaledVector(f.drift, left + .022); touch(p, spot)
        if (spot.distanceTo(hip) * 1000 < f.reach * .98) { f.next = GROUND; f.to = 0; return spot }
      }
      f.next = SILK; f.to = clamp(a, min(.0012, length / 2), length - min(.0012, length / 2)); return line.at(f.to, spot)
    }
    function lift(f, time) { f.from.copy(where(f)); f.k = 0; f.time = time; f.wait = 0; f.fid = 0; f.over = false }
    const where = f => p.copy(f.on === SILK ? line.at(f.a, spot) : f.p).applyMatrix4(inverse)

    // The body may already be too far on for a claw in this very frame.
    if (dt) for (const f of feet) if (f.k >= 1 && hip.copy(f.leg.root).add(offset).distanceTo(where(f)) > f.reach * .985) f.over = true
    for (let i = 1; i <= n; i++) {
      const b = was + way * i / n; round += way / n / loop; let up = 0, late = null, most = .001; for (const f of feet) if (f.k < 1) up++
      // After a turn or a stop the claws are no longer where their turn would have them. Then the one that trails most goes first, before all have to at once.
      if (m && up < 3) for (const f of feet) if (f.k >= 1 && !f.slides && other(f).k >= 1) { const need = f.on === SILK ? (place(f, b) - f.a) * m - stride / 2 : f.base.distanceTo(f.p) - (f.leg.row > 2 ? .0005 : .002); if (need > most) { most = need; late = f } }
      for (const f of feet) {
        if (f.wait > 0) { f.wait -= h; continue }
        if (f.k < 1) { f.k += h / f.time; if (f.k >= 1) { const at = aim(f, b, 0); f.k = 1; f.on = f.next; f.a = f.to; f.p.copy(at); up--; f.new = true } continue }
        const turn = ((round + f.turn) % 1 + 1) % 1, due = turn >= bears, {row} = f.leg
        if (f.on === SILK && zip > .5 && row > 1) { const to = place(f, b); f.a += way / n; f.a = clamp(f.a + clamp(to - f.a, -.09 * h, .09 * h), .001, length - .001); f.slides = true; f.done = due; continue } // the last two pairs let the silk run through
        f.slides = false
        // Straight behind the knot every claw keeps to its side of the ground until the silk is under it.
        const goal = place(f, b), off = f.on === SILK ? goal - f.a : 0, wrong = f.on === GROUND ? goal > .0015 && goal < length - .0015 : goal < -.004 || goal > length + .004
        const far = f.on === GROUND ? f.base.distanceTo(f.p) * 1000 : 0
        const free = other(f).k >= 1 && up < (fast > .3 || far ? 4 : 2), must = f.over || abs(off) > stride / 2 + .0042 || far > (row > 2 ? 1.4 : 3.6) // the last pair is stretched first
        if (f === late || must && (free || f.over || abs(off) > .0125 || far > 8.5) || wrong && free && up < 3 || abs(speed) > .006 && due && !f.done && f.on === SILK && free) { lift(f, abs(speed) > .02 ? SWING : .085); up++; f.done = true } else if (!due) f.done = false
      }
      // Hanging still: whichever claw sits worst is set right, and now and then one just feels for a better hold.
      if (calm > .1 && !up && !charge) {
        let worst = null, most = .0026; for (const f of feet) if (f.on === SILK && f.k >= 1) { const d = abs(place(f, b) - f.a); if (d > most) { most = d; worst = f } }
        if (!worst && (lazy -= h) < 0) { lazy = 1.2 + random() * 2.6; const f = feet[Math.floor(random() * 8)]; if (f.on === SILK) { worst = f; lift(f, LAZY + .05); f.fid = (random() - .5) * .0042; worst = null } }
        if (worst) lift(worst, LAZY)
      }
    }
    was = now; holds = 0; let side = 0
    for (const f of feet) {
      const {leg} = f; let silk
      if (f.k >= 1) { leg.foot.copy(where(f)); silk = f.on; holds++; side += leg.side } else {
        const at = aim(f, now, (1 - f.k) * f.time), k = f.wait > 0 ? 0 : clamp(f.k, 0, 1), e = smootherstep(k, 0, 1), lift = sin(PI * k); silk = f.next
        leg.foot.copy(f.from).lerp(p.copy(at).applyMatrix4(inverse), e)
        // Out to its own side, clear of the silk and of the legs that hold it.
        leg.foot.x += leg.side * lift * (silk ? leg.row ? 5.6 : 4.4 : 1); leg.foot.y += lift * (silk ? leg.row ? 2.2 : -1.2 : 2.2); if (!leg.row) leg.foot.z += lift * 1.4 * (silk ? 1 : 0)
      }
      f.hook = damp(f.hook, silk, 34, dt); leg.hook = f.hook; leg.grips = f.k >= 1
      hip.copy(leg.root).add(offset); const far = hip.distanceTo(leg.foot), away = dt && f.k >= 1 ? max(0, far - f.far) / dt : 0; f.far = far; f.over = f.k >= 1 && far + min(away, 260) * .005 > f.reach * .985
      leg.planted.copy(leg.foot).applyMatrix4(matrix); leg.step = 1; leg.lift = 0
    }
    tilt = damp(tilt, clamp(side / 4, -1, 1), 16, dt)
  }
  function begin(f) {
    const {leg} = f; f.done = false; f.fid = 0; f.over = false; f.hook = leg.hook; f.from.copy(leg.foot); f.p.copy(leg.planted); f.on = GROUND; f.k = 1; f.wait = 0
  }
  // Out of the air: the front legs find the silk first, the last pair closes up.
  function grab() { for (const f of feet) { f.k = 0; f.on = SILK; f.from.copy(f.leg.foot); f.time = [.05, .07, .085, .1][f.leg.row]; f.wait = [0, .012, .035, .05][f.leg.row] + (f.leg.side < 0 ? .012 : 0) } }
  // How many claws took hold since this was last asked.
  function taken() { let n = 0; for (const f of feet) if (f.new) { n++; f.new = false } return n }
  return {step, grab, taken, stop() { live = false }, feet, get live() { return live }, get holds() { return holds }, get tilt() { return tilt }, get pull() { return sin(4 * PI * round) * min(1, abs(speed) / .1) }}
}

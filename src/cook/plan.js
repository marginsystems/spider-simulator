// Where the cook stands and what the hand is doing, worked out from the swatter alone. Nothing here has a clock of its own
// for the attack: the same phase, time, place and turn always give the same answer, so a strike can begin in the middle,
// be moved by the room or be called off, and the cook is simply where that asks them to be.
import {MathUtils as M} from 'three'
import {heights, CELL, WIDE, DEEP} from './table.js'
export const FLOOR = -.76, EDGE = .48, SIDE = .86
export const ease = (x, a = 0, b = 1) => M.smoothstep(x, a, b)

// The handle, in the swatter's own space. The game's rod is straight and ends flat on the table, so in two out of five strikes
// no fist fits round it. The rod drawn here leaves the net as it is and rises on its way to the hand, like the bent wire of a real one.
export const GRIP = .585, FROM = .085, FULL = .42, RISE = .068, ROOM = .062 // m along the rod: the fist, where the bend begins and ends; how far it rises; what a fist needs below the handle
export const bend = z => ease(z, FROM, FULL)

export const tall = (x, z) => { const i = Math.round((x + SIDE) / CELL), j = Math.round((z + EDGE) / CELL); return i < 0 || j < 0 || i >= WIDE || j >= DEEP ? 0 : heights[j * WIDE + i] }
// How much the handle has to rise so that fist and rod clear the breakfast when the net lies at `at`, `top` up.
export function clearance(at, yaw, top = 0, high = tall) {
  const s = Math.sin(yaw), c = Math.cos(yaw); let need = RISE
  for (let z = .30; z < .69; z += .03) for (const x of [-.045, 0, .045]) {
    const h = high(at.x + x * c + z * s, at.z - x * s + z * c) - Math.max(0, top); if (h <= 0) continue
    need = Math.max(need, (h + (z > .49 ? ROOM : .006)) / Math.max(.35, bend(z)))
  }
  return Math.min(need, .20)
}

// The game leans its swatter by up to 53 degrees while it aims, with the hand end up. No wrist can hold that and then the flat
// blow as well: between the two the hand would have to turn right over. The drawn one keeps the net's middle, height and turn, and
// leans a little the other way, as people do when they take aim. The closer the blow the less of either is left, and it lands as one.
export const TILT = -.3

// How far the hand has the real swatter: 0 at the cook's side, 1 exactly on the game's.
export const HOVER = 1.35
export function hold(phase, t, speed = 1.6) {
  if (phase === 'hover') return ease(t, .10, .10 + Math.min(.62, HOVER / speed * .62))
  if (phase === 'lock' || phase === 'slam' || phase === 'stay') return 1
  return phase === 'leave' ? 1 - ease(t, .12, .6) : 0
}
// How closely they watch the spot.
export function heed(phase, t) { return phase === 'hover' ? ease(t, .02, .26) : phase === 'lock' || phase === 'slam' || phase === 'stay' ? 1 : phase === 'leave' ? 1 - .5 * ease(t, .2, .6) : 0 }

// Where to stand for a strike: the right shoulder comes behind the hand, the hips stay clear of the table.
const HIP = .165, SHOULDER = .21
export function stance(at, yaw, out) {
  const gx = at.x + GRIP * Math.sin(yaw), gz = at.z + GRIP * Math.cos(yaw), far = M.clamp((.62 - gz) / .5, 0, 1)
  out.yaw = .12 + .30 * far + .25 * yaw
  out.z = Math.max(EDGE + HIP, gz + .36); out.x = M.clamp(gx - SHOULDER * Math.cos(out.yaw), -1.08, 1.15)
  return out
}
export function home(last, out) { out.x = M.clamp(last.x * .7, -.62, .72); out.z = .93; out.yaw = .10; return out }

// What each slipper and the leg above it take up on the floor, measured in the ankle's frame: how far ahead and outwards the middle is, how far it
// turns out, half the width, half the length, how high. m, with ends as round as `halfWidth`.
export const SOLID = [[.068, .006, .28, .049, .163, .09], [.008, .006, .16, .073, .097, .62]], LIFTED = .012
// One on its way through the air is in nobody's way.
export function solid(feet, out = []) {
  let n = 0
  for (const f of feet) if (f.lift < LIFTED) for (const [ahead, side, turn, halfWidth, halfLength, height] of SOLID) {
    const yaw = f.yaw - f.side * turn, c = Math.cos(yaw), s = Math.sin(yaw)
    Object.assign(out[n++] ??= {}, {x: f.x - s * ahead + c * side * f.side, z: f.z - c * ahead - s * side * f.side, yaw, halfWidth, halfLength, height})
  }
  out.length = n; return out
}

// Two feet that stay where they are until the body has gone too far from them, and then take turns.
const APART = .112, STEP = .25, OFF = .085
export function createFeet() {
  const make = side => ({side, x: 0, z: 0, yaw: 0, lift: 0, k: 1, from: [0, 0, 0], to: [0, 0, 0], long: 0, moved: 0})
  const feet = [make(-1), make(1)], body = {x: 1.15, z: 1.75, yaw: .3, vx: 0, vz: 0, dip: 0}, ideal = [0, 0, 0]
  let last = 1
  function want(f, b) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), ahead = f.side > 0 ? .02 : -.03; ideal[0] = b.x + f.side * APART * c - ahead * -s; ideal[1] = b.z - f.side * APART * s + ahead * c; ideal[2] = b.yaw - f.side * .05; return ideal }
  function put(b) { Object.assign(body, {x: b.x, z: b.z, yaw: b.yaw, vx: 0, vz: 0, dip: 0}); for (const f of feet) { [f.x, f.z, f.yaw] = want(f, b); f.k = 1; f.lift = 0 } }
  // `still`: both feet stay down. A step already begun is finished.
  function update(dt, goal, still, hurry) {
    for (let left = Math.min(dt, .25); left > 1e-6; left -= 1 / 90) {
      const h = Math.min(left, 1 / 90), w = hurry ? 9.5 : 4.2, top = hurry ? 2.1 : .75
      for (const [p, v] of [['x', 'vx'], ['z', 'vz']]) { body[v] += ((goal[p] - body[p]) * w * w - 2 * w * body[v]) * h; body[v] = M.clamp(body[v], -top, top); body[p] += body[v] * h }
      body.yaw += (goal.yaw - body.yaw) * (1 - Math.exp(-h * (hurry ? 9 : 4)))
      const free = feet.every(f => f.k >= 1)
      if (free && !still) {
        let worst = null, most = OFF
        for (const f of feet) { want(f, body); const off = Math.hypot(ideal[0] - f.x, ideal[1] - f.z) + Math.abs(ideal[2] - f.yaw) * .16 + (f.side === last ? 0 : .015); if (off > most) { most = off; worst = f } }
        if (worst) { worst.k = 0; worst.from = [worst.x, worst.z, worst.yaw]; last = worst.side }
      }
      for (const f of feet) if (f.k < 1) {
        const fast = hurry ? .19 : .34, lead = f.k < .7 ? (1 - f.k) * fast + .07 : 0
        if (f.k < .75) { want(f, body); f.to = [ideal[0] + body.vx * lead, ideal[1] + body.vz * lead, ideal[2]]; f.long = Math.hypot(f.to[0] - f.from[0], f.to[1] - f.from[1]) }
        f.k = Math.min(1, f.k + h / fast); const e = ease(f.k); f.x = M.lerp(f.from[0], f.to[0], e); f.z = M.lerp(f.from[1], f.to[1], e); f.yaw = M.lerp(f.from[2], f.to[2], e); f.lift = Math.sin(Math.PI * f.k) * Math.min(.055, .018 + f.long * .10)
        if (f.k === 1) f.lift = 0
      }
      body.dip += ((feet.some(f => f.k < 1) ? .014 : 0) - body.dip) * (1 - Math.exp(-h * 14))
    }
  }
  return {feet, body, put, update}
}

// Where the bionic parts sit on the spider. The metal is made from these outlines and the coat parts along the same ones:
// what lies under a plate lies flat, and what grows beside it leans over its rim. Lengths are millimetres.
import * as T from 'three'

const {abs, atan2, exp, max, min} = Math, {clamp, smootherstep} = T.MathUtils

// ---------- the shell ----------
// Seen as a ball, before spider.js gives it its shape, the abdomen is measured by `w`, from the waist at 1 to the
// spinnerets at -1, and by the angle from the middle of the back. Six plates lie over each other like those of an
// armadillo: from one of these lines to the next, and this far down the sides.
export const LINES = [.79, .47, .17, -.12, -.4, -.66, -.88], REACH = [1.3, 1.62, 1.75, 1.73, 1.56, 1.2]
export const PLATES = REACH.length, LAP = .055 // so far a plate reaches back over the next one
const LONG = 6.1, ROUND = 4.05 // mm for a whole w, and for one radian around
// Every line comes to a small point on the back and runs forward down the sides.
export const sweep = angle => .045 * (angle / 1.6) ** 2 - .03 * exp(-((angle / .2) ** 2))
// How far down plate `i` reaches at `v`, from 0 at its front line to 1 at the next. Its corners are round.
export const side = (i, v) => REACH[i] * (1 - .13 * min(1, abs(2 * v - 1)) ** 3)

// Both parts come out in about a second. Here it says when each piece begins and how long it takes, as a share of that.
export const unfolds = i => [.1 * i, .5], extends_ = (row, bone) => [row * .107 + bone * .151, .37]
export const eased = (progress, [from, long]) => smootherstep(progress, from, from + long)
// The other way round: when a piece has come this far.
function reached(k, [from, long]) { let a = 0, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (smootherstep(m, 0, 1) < k) a = m; else b = m } return from + long * a }
const LEAD = .08 // the hair makes way a moment before the metal is there
const whenever = p => clamp(p, LEAD + .005, .995)

// What becomes of a hair: `out` is when it makes way (below zero for the legs, 0 for never), how much of its length can
// still be seen then, and how much of the light between the plates falls on it.
export function underShell(d, length, out) {
  const angle = atan2(abs(d.x), d.y), w = d.z - sweep(angle), front = (LINES[0] - w) * LONG, rear = (w - LINES[PLATES]) * LONG
  let i = 0; while (i < PLATES - 1 && w < LINES[i + 1]) i++
  const v = clamp((LINES[i] - w) / (LINES[i] - LINES[i + 1]), 0, 1), edge = (side(i, v) - angle) * ROUND, long = length * .95
  const when = whenever(reached(clamp(angle / side(i, v), 0, 1), unfolds(i)))
  out.set(0, 1, 0)
  if (edge < -.9 || rear < -.6) return out
  // Hair ahead of the shell is combed back over its front rim, but not far.
  if (front < 0) { const over = long + front; return over > .3 ? out.set(when, max(.2, (.3 - front) / long), 0) : out }
  if (edge < 0) return out.set(when, 1, .3 * exp(edge * 6))
  // At the back it comes out from under the last plate.
  if (rear < .4 && edge > .2) return out.set(when, rear < 0 ? 1 : .85, rear < 0 ? .8 * exp(rear * 4) : 0)
  return out.set(when, 0, 0)
}

// ---------- the legs ----------
// Thigh, shin and foot: where the sleeve of each begins and ends, as a share of its length. No hair is left on them, and
// the foot ends in two claws at the very tip, where the foot of the spider stands.
export const SLEEVES = [[.13, .885], [.115, .9], [.11, .66]], THICK = [[.8, .6], [.6, .36], [.34, .15]]
// `t` is the place along the piece, and below zero for the hair over its joint.
export function underLeg(row, bone, t, out) {
  const k = clamp(t, 0, 1), when = -whenever(reached(k, extends_(row, bone)))
  return out.set(when, 0, 0)
}
export const LAMPS = {shell: [.1, .95, .78], legs: [.5, .3, 1.5]} // the light between the plates, and in the joints

// What the one with the swatter does about a spider that is out of sight. After a while they strike blind: once on top of
// whatever it went under, then on the open places beside it, where it would run out. Under its cover it stays safe. The round
// of one player and whoever hosts the open kitchen both ask this. Nothing here knows about the page or the wire.
import {HIT} from './swatter.js'
import {tall} from './cook/plan.js'
const {PI, abs, atan2, cos, hypot, max, min, sin} = Math
export const BLOWS = 3, BLIND = 1.5 // in one search, and how fast each of them comes: a good second to get out from under it
const WAIT = [4, 9, 7, 5, 4] // s out of sight before the first search, then from the end of one to the next: a while to slip away in, and shorter every time for whoever stays
const GLIMPSE = .3, FORGET = 6 // s in the open until they have seen it, and until they start from the beginning

export const blank = () => ({hid: 0, out: 0, tries: 0, left: [], seen: false})
// One look, dt s after the last. `ready`: the swatter is free. Gives the next blind blow, or nothing. `seen` is true for the one
// look that finds the spider running out in the middle of a search.
export function look(s, dt, covered, ready, places) {
  s.seen = false
  if (!covered) {
    if ((s.out += dt) > GLIMPSE) { s.seen = s.left.length > 0; s.left = []; s.hid = 0; if (s.out > FORGET) s.tries = 0 }
    return null
  }
  s.out = 0; s.hid += dt
  if (!ready || !s.left.length && s.hid < WAIT[min(s.tries, WAIT.length - 1)]) return null
  if (!s.left.length) { s.left = places(); s.tries++; s.hid = 0 }
  const next = s.left.shift(); if (!s.left.length) s.hid = 0
  return next || null
}

// How far the net would lie from flat at a place, and how high that is, in m: from the heights of what stands on the table.
function flat(x, z, yaw) {
  const c = cos(yaw), s = sin(yaw), middle = tall(x, z); let off = 0
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const a = i / 3 * HIT[0], b = j / 3 * HIT[1]; off = max(off, abs(tall(x + a * c + b * s, z - a * s + b * c) - middle)) }
  return [off, middle]
}
const turned = (a, b) => abs(atan2(sin(a - b), cos(a - b))), SIDE = [.84, .46]
// Where they strike for a spider at `at` that they saw last at `seen`, both [x, y, z]. `free(x, z)` can rule a place out.
export function places(at, seen = at, {random = Math.random, free = () => true} = {}) {
  const swing = () => (random() - .5) * .9, dx = seen[0] - at[0], dz = seen[2] - at[2], d = hypot(dx, dz), k = d > 1e-3 ? min(.02, d / 2) / d : 0
  const out = [{x: at[0] + dx * k, z: at[2] + dz * k, yaw: swing()}], found = [], first = random() * PI / 4, back = d > .01 ? atan2(dx, dz) : null
  for (let n = 0; n < 16; n++) {
    const a = first + n * PI / 8, yaw = swing(); let best = null
    for (let r = .07; r < .26; r += .012) {
      const x = at[0] + sin(a) * r, z = at[2] + cos(a) * r; if (abs(x) > SIDE[0] || abs(z) > SIDE[1]) break
      const [off, high] = flat(x, z, yaw); if (!free(x, z)) continue
      // The nearest open places first, and the side it went in from a little more often. Where so much stands about that the net
      // finds no open place, it bangs on something else near by.
      const open = off <= .012 && high <= at[1] + .012, k = r + random() * .05 + (back === null ? 0 : turned(a, back) * .012) + (open ? 0 : 1 + off * 4)
      if (open || r > .08 && r < .17 && k < (best?.k ?? 9)) best = {x, z, yaw, a, k}
      if (open) break
    }
    if (best) found.push(best)
  }
  found.sort((a, b) => a.k - b.k)
  const one = found[0], two = one && found.find(p => turned(p.a, one.a) > PI / 3)
  for (const p of [one, two]) if (p) out.push({x: p.x, z: p.z, yaw: p.yaw})
  while (out.length < BLOWS) out.push({...out[0], yaw: swing()})
  return out
}

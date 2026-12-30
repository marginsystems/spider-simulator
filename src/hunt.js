// What the spider is looking at: in range, near the middle of the view, nothing in the way. `extra` is for whatever should only be
// picked if nothing better is there: another spider, next to a fly.
import * as T from 'three'
import {ballistics, EDGE} from './player.js'

const ray = new T.Ray(), to = new T.Vector3(), turned = a => Math.atan2(Math.sin(a), Math.cos(a))
// Hanging on a strand it may also leap straight down. Then the whole view counts, not only the way it faces.
export function sighted(flies, {pos, up, bionic, riding}, yaw, bvh, tilt = 0) {
  let best = null, score = 1
  for (const f of flies) if (f.alive && f.trip >= 1) {
    to.subVectors(f.pos, pos); const d = to.length(); if (d < .02 || !ballistics(Math.hypot(to.x, to.z), to.y, bionic)) continue
    const off = riding ? Math.acos(T.MathUtils.clamp((-to.x * Math.sin(yaw) * Math.cos(tilt) - to.y * Math.sin(tilt) - to.z * Math.cos(yaw) * Math.cos(tilt)) / d, -1, 1)) : Math.abs(turned(Math.atan2(-to.x, -to.z) - yaw)), k = off / .6 + d * 2 + (f.extra || 0)
    if (k > score || off > .6) continue
    ray.origin.copy(pos).addScaledVector(up, .004); ray.direction.subVectors(f.pos, ray.origin).normalize(); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h && h.distance < d - .012) continue
    score = k; best = f
  }
  return best
}
// There is nothing to hunt under the table, and the flies on top cannot be reached through the wood. From there the way leads over
// the nearest edge, which goes into `out`. `was` is what this said last: near a corner it does not jump from one edge to the other.
export const hanging = ({pos, up, mode}) => mode === 'ground' && up.y < -.3 && pos.y < -.01 && pos.y > -.2 && Math.abs(pos.x) < EDGE[0] + .02 && Math.abs(pos.z) < EDGE[1] + .02
export function edge(pos, was, out) {
  const x = EDGE[0] - Math.abs(pos.x), z = EDGE[1] - Math.abs(pos.z), side = x < z + (was === 'x' ? .04 : was === 'z' ? -.04 : 0)
  out.set(side ? Math.sign(pos.x) * EDGE[0] : pos.x, -.015, side ? pos.z : Math.sign(pos.z) * EDGE[1]); return side ? 'x' : 'z'
}

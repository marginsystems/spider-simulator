// What the spider is looking at: in range, near the middle of the view, nothing in the way. `extra` is for whatever should only be
// picked if nothing better is there: another spider, next to a fly.
import * as T from 'three'
import {ballistics} from './player.js'

const ray = new T.Ray(), to = new T.Vector3(), turned = a => Math.atan2(Math.sin(a), Math.cos(a))
export function sighted(flies, {pos, up, bionic}, yaw, bvh) {
  let best = null, score = 1
  for (const f of flies) if (f.alive && f.trip >= 1) {
    to.subVectors(f.pos, pos); const d = to.length(); if (d < .02 || !ballistics(Math.hypot(to.x, to.z), to.y, bionic)) continue
    const off = Math.abs(turned(Math.atan2(-to.x, -to.z) - yaw)), k = off / .6 + d * 2 + (f.extra || 0)
    if (k > score || off > .6) continue
    ray.origin.copy(pos).addScaledVector(up, .004); ray.direction.subVectors(f.pos, ray.origin).normalize(); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h && h.distance < d - .012) continue
    score = k; best = f
  }
  return best
}

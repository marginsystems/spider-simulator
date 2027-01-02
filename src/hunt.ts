import * as T from 'three'
import {ballistics, EDGE} from './player.ts'
import type {MeshBVH} from 'three-mesh-bvh'
import type {Ride} from './silk-ride.ts'

export interface Prey {
  pos: T.Vector3
  alive: boolean
  trip: number
  extra?: number
  foe?: number
}
interface Hunter {
  pos: T.Vector3
  up: T.Vector3
  bionic?: boolean
  riding?: Partial<Ride> | null
}
export type Side = 'x' | 'z'

const ray = new T.Ray(),
  to = new T.Vector3(),
  turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export function sighted(
  flies: readonly Prey[],
  {pos, up, bionic, riding}: Hunter,
  yaw: number,
  bvh: Pick<MeshBVH, 'raycastFirst'>,
  tilt = 0,
  extra?: readonly Prey[] | null,
): Prey | null {
  let best: Prey | null = null,
    score = 1
  const scan = (list: readonly Prey[]) => {
    for (let i = 0; i < list.length; i++) {
      const f = list[i]
      if (!f.alive || f.trip < 1) continue
      to.subVectors(f.pos, pos)
      const d = to.length()
      if (d < 0.02 || !ballistics(Math.hypot(to.x, to.z), to.y, bionic)) continue
      const off = riding
          ? Math.acos(
              T.MathUtils.clamp(
                (-to.x * Math.sin(yaw) * Math.cos(tilt) -
                  to.y * Math.sin(tilt) -
                  to.z * Math.cos(yaw) * Math.cos(tilt)) /
                  d,
                -1,
                1,
              ),
            )
          : Math.abs(turned(Math.atan2(-to.x, -to.z) - yaw)),
        k = off / 0.6 + d * 2 + (f.extra || 0)
      if (k > score || off > 0.6) continue
      ray.origin.copy(pos).addScaledVector(up, 0.004)
      ray.direction.subVectors(f.pos, ray.origin).normalize()
      const h = bvh.raycastFirst(ray, T.DoubleSide, 0, d)
      if (h && h.distance < d - 0.012) continue
      score = k
      best = f
    }
  }
  scan(flies)
  if (extra?.length) scan(extra)
  return best
}
export const hanging = ({pos, up, mode}: {pos: T.Vector3; up: T.Vector3; mode: string}) =>
  mode === 'ground' &&
  up.y < -0.3 &&
  pos.y < -0.01 &&
  pos.y > -0.2 &&
  Math.abs(pos.x) < EDGE[0] + 0.02 &&
  Math.abs(pos.z) < EDGE[1] + 0.02
export function edge(pos: T.Vector3, was: Side | null, out: T.Vector3): Side {
  const x = EDGE[0] - Math.abs(pos.x),
    z = EDGE[1] - Math.abs(pos.z),
    side = x < z + (was === 'x' ? 0.04 : was === 'z' ? -0.04 : 0)
  out.set(side ? Math.sign(pos.x) * EDGE[0] : pos.x, -0.015, side ? pos.z : Math.sign(pos.z) * EDGE[1])
  return side ? 'x' : 'z'
}

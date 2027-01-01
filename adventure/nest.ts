import {Vector3} from 'three'
import type {Vector3Like} from 'three'
import type {Point} from './pipes.ts'

export const NEST = new Vector3(0.145, 0.004, -1.835)
export const spacing = 0.021,
  lip = -1.862,
  depth = 0.041
export const DEN = new Vector3(NEST.x - spacing, NEST.y, lip - 0.015)

function rounded(p: Point, left: number, right: number, back: number, front: number, r: number) {
  const x = Math.min(right, Math.max(left, p.x)),
    z = Math.min(front, Math.max(back, p.z))
  const dx = p.x - x,
    dz = p.z - z,
    sq = dx * dx + dz * dz
  if (sq >= r * r) return
  if (sq > 1e-15) {
    const k = r / Math.sqrt(sq)
    p.x = x + dx * k
    p.z = z + dz * k
  } else {
    const dist = Math.min(x - left, right - x, z - back, front - z)
    if (dist === front - z) p.z = front + r
    else if (dist === z - back) p.z = back - r
    else if (dist === x - left) p.x = left - r
    else p.x = right + r
  }
}

export function resolveNest(p: Point, companion: Vector3Like | null, camera = false) {
  const radius = camera ? 0.0035 : 0.012
  const near = p.z < -1.81 && p.z > -1.97 && p.x > 0.042 && p.x < 0.24
  if (near && p.y < 0.046 + radius) {
    rounded(p, 0.099, 0.191, -1.906, -1.874, radius + 0.016)
    if (p.y > 0.018) rounded(p, 0.122, 0.168, -1.903, -1.868, radius + 0.019)
  }
  if (!companion || Math.abs(p.y - companion.y) > (camera ? 0.011 : 0.014)) return
  const dx = p.x - companion.x,
    dz = p.z - companion.z
  const r = radius + 0.0105,
    sq = dx * dx + dz * dz
  if (sq >= r * r) return
  if (sq < 1e-15) {
    p.z = companion.z + r
    return
  }
  const k = r / Math.sqrt(sq)
  const target = companion.z + dz * k
  if (near && dz < 0 && target < lip + 0.004 + radius && p.z > lip) {
    p.x = companion.x + (dx < 0 ? -1 : 1) * Math.sqrt(Math.max(0, r * r - dz * dz))
  } else {
    p.x = companion.x + dx * k
    p.z = target
  }
}

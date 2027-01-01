import type {Vector3, Vector3Like, Vector3Tuple} from 'three'

export type Point = {x: number; y: number; z: number}
export type Push = (p: Point, x: number, z: number, halfWidth: number, halfDepth: number, radius: number) => void
type Pipe = [x: number, y: number, radius: number]
type Seam = [z: number, rise: number]

const pipes: Pipe[] = [
  [-0.116, 0.072, 0.016],
  [-0.167, 0.116, 0.025],
  [-0.185, 0.039, 0.012],
]
const brackets = [0.65, 0.978, 1.355, 1.573]
const start = 0.455,
  end = 1.658
const profile: Seam[] = [[start, 0]]
for (const z of brackets) {
  for (const [offset, rise] of [
    [-0.03, 0],
    [-0.021, 0.004],
    [-0.012, 0.003],
    [-0.005, 0.005],
    [0.005, 0.005],
    [0.012, 0.003],
    [0.021, 0.004],
    [0.03, 0],
  ])
    profile.push([z + offset, rise])
}
profile.push([end, 0])

export function pipeSurfaces(pts: number[]) {
  function quad(a: Vector3Tuple, b: Vector3Tuple, c: Vector3Tuple, d: Vector3Tuple) {
    pts.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  for (const [x, y, r] of pipes) {
    const steps = 48
    let prev: Vector3Tuple[] | undefined
    for (let i = 0; i <= steps; i++) {
      const angle = (i * 2 * Math.PI) / steps
      const row = profile.map(([z, h]): Vector3Tuple => [
        x + (r + h) * Math.cos(angle),
        y + (r + h) * Math.sin(angle),
        z,
      ])
      if (prev) {
        for (let j = 1; j < row.length; j++) quad(prev[j - 1], row[j - 1], row[j], prev[j])
        pts.push(x, y, start, ...row[0], ...prev[0], x, y, end, ...prev.at(-1)!, ...row.at(-1)!)
      }
      prev = row
    }
    for (const z of brackets) {
      const ring = (h: number, w: number, d: number): Vector3Tuple[] => [
        [x + w, h, z - d],
        [x + w, h, z + d],
        [x - w, h, z + d],
        [x - w, h, z - d],
      ]
      const low = ring(-0.003, 0.006, 0.0045),
        high = ring(y, 0.006, 0.0045)
      for (let j = 0; j < 4; j++) quad(low[j], high[j], high[(j + 1) % 4], low[(j + 1) % 4])
    }
  }
}

export function avoidPipes(p: Point, clearance: number, box: Push) {
  const {abs, hypot} = Math
  if (p.z > 0.51 && p.z < 1.65) p.y = Math.min(0.198 - clearance, p.y)
  if (p.z < start - clearance || p.z > end + clearance || p.x > -0.083) return
  let collar = 0
  for (const z of brackets) {
    const d = abs(p.z - z)
    if (d <= 0.026 + clearance) collar = d < 0.006 + clearance ? 0.005 : 0.004
    if (d <= 0.0045 + clearance) for (const [x, y] of pipes) if (p.y < y) box(p, x, z, 0.006, 0.0045, clearance)
  }
  for (const [x, y, r] of pipes) {
    const dx = p.x - x,
      dy = p.y - y,
      d = hypot(dx, dy),
      limit = r + collar + clearance
    if (d >= limit) continue
    p.x = x + (d ? dx / d : 1) * limit
    p.y = y + (d ? dy / d : 0) * limit
  }
}

function obstructed(p: Vector3Like, dx: number, dy: number, dz: number) {
  for (let i = 1; i <= 28; i++) {
    const t = i / 28,
      x = p.x + dx * t,
      y = p.y + dy * t,
      z = p.z + dz * t
    if (z < start - 0.001 || z > end + 0.001 || x > -0.09) continue
    let collar = 0
    for (const at of brackets) {
      const d = Math.abs(z - at)
      if (d < 0.027) collar = d < 0.007 ? 0.005 : 0.004
      if (d < 0.0055) for (const [cx, cy] of pipes) if (y < cy && Math.abs(x - cx) < 0.007) return true
    }
    for (const [cx, cy, r] of pipes) if ((x - cx) ** 2 + (y - cy) ** 2 < (r + collar + 0.001) ** 2) return true
  }
  return false
}
function clearView(p: Vector3Like, eye: Vector3, origin: Vector3Like) {
  const dx = eye.x - origin.x - p.x,
    dy = eye.y - origin.y - p.y,
    dz = eye.z - origin.z - p.z
  const overhead = p.x < -0.08 && p.z > 0.521 && dx * dx + dz * dz < 0.024 ** 2
  if (!overhead && !obstructed(p, dx, dy, dz)) return
  const along = dz < 0 ? -0.064 : 0.064
  const z = p.z + along < 0.526 || p.z + along > 1.64 ? -along : along
  for (const rise of [0.032, 0.009, 0, -0.019]) {
    const y = Math.min(0.193, Math.max(0.008, p.y + rise))
    for (const side of [0.048, -0.048, 0.016, -0.016, 0]) {
      const x = Math.max(-0.218, p.x + side)
      if (obstructed(p, x - p.x, y - p.y, z)) continue
      eye.set(x, y, p.z + z).add(origin)
      return
    }
  }
}

const lastEye = new WeakMap<Vector3, Vector3>()
export function pipeView(p: Vector3Like, eye: Vector3, origin: Vector3Like, dt = 1 / 60) {
  if (p.z < 0.49 || p.z > 1.655 || p.x > -0.01) {
    lastEye.delete(eye)
    return
  }
  clearView(p, eye, origin)
  const last = lastEye.get(eye)
  if (!last) {
    lastEye.set(eye, eye.clone())
    return
  }
  const distance = last.distanceTo(eye)
  for (let t = (Math.max(0, dt) * 0.75) / distance; t < 1; t += 0.06) {
    const x = last.x + (eye.x - last.x) * t,
      y = last.y + (eye.y - last.y) * t,
      z = last.z + (eye.z - last.z) * t
    if (obstructed(p, x - origin.x - p.x, y - origin.y - p.y, z - origin.z - p.z)) continue
    eye.set(x, y, z)
    break
  }
  last.copy(eye)
}

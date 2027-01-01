import {BufferAttribute, BufferGeometry, Matrix4, Vector3} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {pipeSurfaces} from './pipes.ts'
import type {Vector3Tuple} from 'three'
import type {SerializedBVH} from 'three-mesh-bvh'

export type Part = [corners: ArrayLike<number>, matrix: number[]]
type Placed = [corners: ArrayLike<number>, matrix: Matrix4]
type Shaped = (x: number, z: number) => number
export type Terrain = {spoon: Part; stones: Part[]; crumbs?: Part | null; offset?: Vector3Tuple}
export type Floor = {corners: Float32Array<ArrayBuffer>; index: SerializedBVH['index']; roots: ArrayBuffer[]}
export type Ids = Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>
export type Foliage = {data: Int16Array; stride: number; offset: number; ids: Ids; divisions: number}
type Box = {start: number; count: number; low: Vector3Tuple; high: Vector3Tuple}
export type Crown = {sorted: Ids; boxes: Box[]}
export type Asks = {ground: Terrain; crown: Foliage}
export type Gives = {ground: Floor; crown: Crown}
export type Job = keyof Asks
type Jobs = {[J in Job]: (parts: Asks[J]) => [done: Gives[J], give: ArrayBuffer[]]}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

function lay({spoon, stones, crumbs, offset}: Terrain) {
  const v = new Vector3(),
    pts: number[] = []
  const left = -2.24,
    right = 1.68
  function flat(l: number, r: number, a: number, b: number) {
    pts.push(l, 0, a, l, 0, b, r, 0, b, l, 0, a, r, 0, b, r, 0, a)
  }
  const placed = ([corners, elements]: Part): Placed => [corners, new Matrix4().fromArray(elements)]
  const rocks = stones.map(placed)
  function region(l: number, r: number, a: number, b: number, d: number, parts: Placed[], base?: Shaped) {
    const w = Math.round((r - l) / d) + 1,
      h = Math.round((b - a) / d) + 1
    const dx = (r - l) / (w - 1),
      dz = (b - a) / (h - 1)
    const heights = new Float32Array(w * h)
    if (base) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) heights[i + j * w] = base(l + i * dx, a + j * dz)
    for (const [corners, m] of parts) {
      const z = m.elements[14]
      if (z && (z < a - 0.2 || z > b + 0.2)) continue
      for (let i = 0; i < corners.length; i += 3) {
        v.fromArray(corners, i).applyMatrix4(m)
        if (v.x <= l || v.x >= r || v.z <= a || v.z >= b) continue
        const k = Math.round((v.x - l) / dx) + w * Math.round((v.z - a) / dz)
        if (v.y > heights[k]) heights[k] = v.y
      }
    }
    for (const dir of [1, -1]) {
      for (let k = dir === 1 ? 0 : w * h - 1; k >= 0 && k < w * h; k += dir) {
        const x = k % w,
          prev = k - dir * w
        const side = x - dir >= 0 && x - dir < w
        let y = heights[k]
        if (side) y = Math.max(y, heights[k - dir] - dx * 0.63)
        if (prev >= 0 && prev < heights.length) {
          y = Math.max(y, heights[prev] - dz * 0.63)
          if (x > 0) y = Math.max(y, heights[prev - 1] - d * 0.9)
          if (x < w - 1) y = Math.max(y, heights[prev + 1] - d * 0.9)
        }
        heights[k] = y
      }
    }
    flat(left, l, a, b)
    flat(r, right, a, b)
    for (let j = 1; j < h; j++) {
      const z = a + j * dz
      let start = l
      for (let i = 1; i < w; i++) {
        const x = l + i * dx,
          k = i + j * w
        const y0 = heights[k - w - 1],
          y1 = heights[k - 1],
          y2 = heights[k],
          y3 = heights[k - w]
        if (!y0 && !y1 && !y2 && !y3) continue
        if (start < x - dx - 0.000001) flat(start, x - dx, z - dz, z)
        pts.push(x - dx, y0, z - dz, x - dx, y1, z, x, y2, z, x - dx, y0, z - dz, x, y2, z, x, y3, z - dz)
        start = x
      }
      if (start < r - 0.000001) flat(start, r, z - dz, z)
    }
  }
  const parts = [placed(spoon)]
  if (crumbs) parts.push(placed(crumbs))
  flat(left, right, -2.21, -2.09)
  region(-0.09, 0.44, -2.09, -1.795, 0.003, rocks)
  flat(left, right, -1.795, 0.09)
  region(
    -1.65,
    1.65,
    0.09,
    0.54,
    0.005,
    rocks,
    (x, z) =>
      -0.005 * clamp01((Math.abs(x) - 0.154) / 0.009) * clamp01((z - 0.117) / 0.009) * clamp01((0.51 - z) / 0.018),
  )
  region(
    -0.245,
    0.26,
    0.54,
    1.67,
    0.0028,
    rocks,
    (x, z) =>
      clamp01((z - 0.54) / 0.012) * clamp01((1.655 - z) / 0.01) * (x > 0.098 ? -0.00055 : x < -0.098 ? -0.002 : 0),
  )
  flat(left, right, 1.67, 1.71)
  region(-0.254, 0.254, 1.71, 2.21, 0.0017, parts)
  flat(left, right, 2.21, 5.22)
  pipeSurfaces(pts)
  const geom = new BufferGeometry()
  geom.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3))
  if (offset) geom.translate(...offset)
  return geom
}

function crown({data, stride, offset, ids, divisions}: Foliage): Crown {
  const cell = new Uint8Array(ids.length / 3)
  const counts = new Uint32Array(divisions ** 3)
  const factor = divisions / 65536
  for (let i = 0; i < ids.length; i += 3) {
    const v = ids[i] * stride + offset
    const x = Math.floor((data[v] + 32768) * factor)
    const y = Math.floor((data[v + 1] + 32768) * factor)
    const z = Math.floor((data[v + 2] + 32768) * factor)
    const key = x + divisions * (y + divisions * z)
    cell[i / 3] = key
    counts[key] += 3
  }
  const cursor = new Uint32Array(counts.length)
  for (let i = 1; i < cursor.length; i++) cursor[i] = cursor[i - 1] + counts[i - 1]
  const sorted: Ids = new (ids.constructor as Uint32ArrayConstructor)(ids.length)
  for (let i = 0; i < ids.length; i += 3) {
    const key = cell[i / 3],
      j = cursor[key]
    sorted[j] = ids[i]
    sorted[j + 1] = ids[i + 1]
    sorted[j + 2] = ids[i + 2]
    cursor[key] += 3
  }
  const boxes: Box[] = []
  for (let i = 0; i < counts.length; i++) {
    if (!counts[i]) continue
    const end = cursor[i],
      start = end - counts[i]
    const low: Vector3Tuple = [32767, 32767, 32767],
      high: Vector3Tuple = [-32768, -32768, -32768]
    for (let j = start; j < end; j++) {
      const v = sorted[j] * stride + offset
      for (let k = 0; k < 3; k++) {
        const at = data[v + k]
        if (at < low[k]) low[k] = at
        if (at > high[k]) high[k] = at
      }
    }
    boxes.push({start, count: counts[i], low, high})
  }
  return {sorted, boxes}
}

export const jobs: Jobs = {
  ground(parts) {
    const geom = lay(parts),
      bvh = new MeshBVH(geom)
    const {roots, index} = MeshBVH.serialize(bvh, {cloneBuffers: false})
    const corners = geom.attributes.position.array as Float32Array<ArrayBuffer>
    return [{corners, index, roots}, [corners.buffer, index!.buffer as ArrayBuffer, ...roots]]
  },
  crown(tree) {
    const out = crown(tree)
    return [out, [out.sorted.buffer]]
  },
}

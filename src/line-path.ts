import * as T from 'three'
import type {HitPointInfo, MeshBVH} from 'three-mesh-bvh'
import {createSway} from './sway.ts'
import type {Strand, Sway} from './sway.ts'

const V = T.Vector3,
  Q = T.Quaternion,
  {lerp, smootherstep, smoothstep, clamp} = T.MathUtils,
  {PI, abs, min, max} = Math
export const REACH = 0.025,
  HANG = 0.009
const STEP = 0.0025,
  ROOM = 0.013,
  OFF = 0.0004
const ROLL = 10.5,
  BRAKE = 2.4,
  ARRIVE = 0.17
const X = new V(1, 0, 0),
  UP = new V(0, 1, 0)

export type PathEnd = {knot: T.Vector3; n: T.Vector3; off: T.Vector3; room: number; zone: number}
type Hang = {
  sway: Sway
  side: T.Vector3
  ends: PathEnd[]
  start: number
  stop: number
  at: T.Vector3[]
  q: T.Quaternion[]
  hang: number[]
  limits: [out: number[], home: number[]]
  hangs: boolean
}
export type SilkPath = Strand & Hang & {normals: T.Vector3[]; rise: number; bow?: number}
export type PathPose = {pos: T.Vector3; q: T.Quaternion; hang: number; out: number; home: number}
type Knot = T.Vector3 | null | undefined
type Foothold = {at: T.Vector3; n: T.Vector3}
type WorkingEnd = PathEnd & {way: Foothold[]; turns: number[]; turn: number}

const segment = new T.Line3(),
  box = new T.Box3(),
  ray = new T.Ray(),
  near = {point: new V(), distance: 0} as HitPointInfo
export function clear(bvh: Pick<MeshBVH, 'raycastFirst' | 'shapecast'>, a: T.Vector3, b: T.Vector3, radius: number) {
  segment.set(a, b)
  box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByScalar(radius)
  ray.origin.copy(a)
  ray.direction.subVectors(b, a)
  const far = ray.direction.length()
  if (far > 1e-9) {
    ray.direction.divideScalar(far)
    if (bvh.raycastFirst(ray, T.DoubleSide, 0, far)) return false
  }
  return !bvh.shapecast({
    intersectsBounds: bounds => box.intersectsBox(bounds),
    intersectsTriangle: tri => tri.closestPointToSegment(segment) < radius,
  })
}

const m = new T.Matrix4(),
  xx = new V(),
  yy = new V(),
  zz = new V()
function frame(up: T.Vector3, along: T.Vector3, out: T.Quaternion) {
  yy.copy(up).normalize()
  xx.crossVectors(yy, along).normalize()
  return out.setFromRotationMatrix(m.makeBasis(xx, yy, zz.crossVectors(xx, yy)))
}
function flat(v: T.Vector3, n: T.Vector3, spare: T.Vector3) {
  const out = v.clone().addScaledVector(n, -v.dot(n))
  if (out.lengthSq() < 0.02) out.copy(spare).addScaledVector(n, -spare.dot(n))
  return out.lengthSq() < 1e-8 ? out.crossVectors(n, abs(n.x) < 0.8 ? X : UP).normalize() : out.normalize()
}

function across(from: T.Vector3, to: T.Vector3) {
  const side = new V(from.z - to.z, 0, to.x - from.x)
  return side.lengthSq() < 1e-8 ? side.copy(X) : side.normalize()
}

export function weavePath(
  bvh: MeshBVH,
  flight: T.Vector3[],
  normals: T.Vector3[],
  radius: number,
  [first, second]: Knot[] = [],
): SilkPath | null {
  for (const knots of [
    [first, second],
    [null, second],
    [first, null],
    [null, null],
  ]) {
    const path = lay(bvh, flight, normals, radius, knots)
    if (path) return path
    if (!first && !second) return null
  }
  return null
}
function lay(bvh: MeshBVH, flight: T.Vector3[], normals: T.Vector3[], radius: number, knots: Knot[]): SilkPath | null {
  const from = flight[0],
    to = flight.at(-1)!,
    span = from.distanceTo(to)
  if (span < 0.025 || span > 0.77) return null
  const glue = [from, to].map((at, e) =>
    (knots[e] || at.clone().addScaledVector(normals[e], -radius)).clone().addScaledVector(normals[e], OFF),
  )
  const side = across(from, to)
  const run = [0]
  for (let i = 1; i < flight.length; i++) run.push(run[i - 1] + flight[i].distanceTo(flight[i - 1]))
  const last = min(47, max(22, Math.ceil(span / 0.005))),
    part: number[] = [],
    arc: T.Vector3[] = []
  for (let i = 0, j = 1; i <= last; i++) {
    const t = (1 - Math.cos((PI * i) / last)) / 2,
      d = t * run.at(-1)!
    while (j < run.length - 1 && run[j] < d) j++
    part.push(t)
    arc.push(
      new V()
        .lerpVectors(flight[j - 1], flight[j], (d - run[j - 1]) / max(1e-9, run[j] - run[j - 1]))
        .addScaledVector(glue[0], 1 - t)
        .addScaledVector(from, t - 1)
        .addScaledVector(glue[1], t)
        .addScaledVector(to, -t),
    )
  }
  for (const bow of [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1, 1.25, 1.5, 1.8]) {
    const points = part.map((t, i) => new V().lerpVectors(glue[0], glue[1], t).lerp(arc[i], bow)),
      size = [0]
    for (let i = 1; i <= last; i++) size.push(size[i - 1] + points[i].distanceTo(points[i - 1]))
    if (size[last] > 0.8) return null
    if (points.some((p, i) => i && !clear(bvh, points[i - 1], p, 0.00008))) continue
    const body = follow(bvh, createSway({points, size, length: size[last]}), normals, side, radius)
    if (body)
      return {
        points,
        normals,
        size,
        length: size[last],
        bow,
        rise: (points[last].y - points[0].y) / size[last],
        ...body,
      }
  }
  return null
}

export function sharedPath(
  bvh: MeshBVH,
  shape: (Strand & {sway: Sway}) | null | undefined,
  radius: number,
): SilkPath | null {
  const {points, size, length, sway} = shape || ({} as Partial<Strand & {sway: Sway}>)
  if (
    !Array.isArray(points) ||
    points.length < 2 ||
    points.length > 48 ||
    !(length! > 0 && length! <= 0.81) ||
    sway?.points !== points ||
    sway.length !== length ||
    size?.length !== points.length ||
    size[0] !== 0 ||
    size.at(-1) !== length
  )
    return null
  const first = points[0],
    last = points.at(-1)!
  if (!(first.distanceTo(last) >= 0.01)) return null
  const side = across(first, last)
  const normals: T.Vector3[] = []
  for (const knot of [first, last]) {
    if (!bvh.closestPointToPoint(knot, near, 0, OFF + 0.0001) || abs(near.distance - OFF) > 0.0001) return null
    normals.push(knot.clone().sub(near.point).normalize())
  }
  const previous = new V(),
    delta = new V(),
    a = new V(),
    b = new V()
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1],
      to = points[i],
      d = size[i] - size[i - 1]
    delta.subVectors(to, from)
    if (!(d > 0 && d <= length && abs(delta.length() - d) < 1e-8)) return null
    if (delta.dot(previous) < 0 || abs(delta.dot(side)) > 0.999 * d || !clear(bvh, from, to, 0.00008)) return null
    previous.copy(delta)
    const steps = Math.ceil(d / STEP)
    if (steps === 1) continue
    a.copy(from)
    for (let j = 1; j <= steps; j++) {
      sway.rest(size[i - 1] + (d * j) / steps, b)
      if (!clear(bvh, a, b, 0.00008)) return null
      a.copy(b)
    }
  }
  const body = follow(bvh, sway, normals, side, radius)
  return body && {points, size, length, normals, rise: (last.y - first.y) / length, ...body}
}

function follow(bvh: MeshBVH, sway: Sway, normals: T.Vector3[], side: T.Vector3, radius: number): Hang | null {
  const {length, points} = sway,
    hit = new V(),
    a = new V(),
    b = new V(),
    u = new V(),
    stand = radius - OFF
  let flip = false
  const down = (at: number, out: T.Vector3) => {
    sway.along(at, u)
    out.crossVectors(u, side).normalize()
    return flip ? out.negate() : out
  }
  flip = down(length / 2, hit).y > 0
  const ends = [0, 1].map((e): WorkingEnd => {
    const knot = points[e ? points.length - 1 : 0],
      other = points[e ? 0 : points.length - 1],
      n = normals[e]
    const off = flat(sway.along(e * length, new V()).multiplyScalar(e ? 1 : -1), n, new V().subVectors(knot, other)),
      way = [{at: knot.clone().addScaledVector(n, stand), n: n.clone()}]
    const firm = (p: Foothold) => {
      let count = 0
      for (const [s, f] of [
        [-0.0055, 0],
        [0.0055, 0],
        [0, 0.0045],
      ]) {
        a.copy(p.at).addScaledVector(p.n, -radius).addScaledVector(b.crossVectors(off, p.n), s).addScaledVector(off, f)
        bvh.closestPointToPoint(a, near)
        if (near.distance < 0.0016) count++
      }
      return count
    }
    const ground = firm(way[0])
    for (let i = 1; i * 0.001 <= ROOM + 1e-9; i++) {
      const was = way.at(-1)!,
        p = was.at.clone().addScaledVector(off, 0.001).addScaledVector(was.n, -0.0008)
      bvh.closestPointToPoint(p, near)
      const out = p.clone().sub(near.point),
        d = out.length()
      if (d < 1e-5) break
      out.divideScalar(d)
      if (out.dot(was.n) < 0.93 || out.dot(n) < 0.9 || abs(d - radius) > 0.003) break
      const at = near.point.clone().addScaledVector(out, radius)
      if (!clear(bvh, was.at, at, radius - 0.0004)) break
      const next = {at, n: out}
      if (firm(next) < ground) break
      way.push(next)
    }
    const d = down(e * length, new V()),
      up = n.clone().addScaledVector(u, -n.dot(u))
    if (up.lengthSq() < 0.01) up.copy(d).negate()
    up.normalize()
    const turn = Math.atan2(b.crossVectors(d, up).dot(u), clamp(d.dot(up), -1, 1))
    return {
      knot,
      n,
      off,
      way,
      room: (way.length - 1) * 0.001,
      turns: abs(turn) > PI - 0.5 ? [turn, turn - Math.sign(turn) * 2 * PI] : [turn],
      turn: 0,
      zone: 0,
    }
  })
  const place = (at: number, turn: number) => {
    down(at, hit).applyAxisAngle(u, turn).multiplyScalar(HANG)
    return hit.add(sway.rest(at, a))
  }
  const free = (p: T.Vector3) => {
    bvh.closestPointToPoint(p, near)
    return near.distance > radius - 0.0003
  }
  const count = Math.ceil(length / 0.004),
    under: boolean[] = []
  for (let i = 0; i <= count; i++) under.push(free(place((length * i) / count, 0)))
  const zones = [0.036, 0.046, 0.06, 0.08, 0.105, 0.14, 0.19, 0.26].filter(z => z < length * 0.5)
  function zone(end: WorkingEnd, e: number) {
    for (const z of zones) {
      if (!under[clamp(Math.round(((e ? length - z : z) / length) * count), 0, count)]) continue
      for (const turn of end.turns) {
        let fits = true
        for (let d = 0.012; d < z && fits; d += 0.004)
          fits = free(place(e ? length - d : d, turn * (1 - smootherstep(d, 0.01, z))))
        if (fits) {
          end.turn = turn
          end.zone = z
          return true
        }
      }
    }
    return false
  }
  let hangs = ends.every(zone)
  for (let i = 0; i <= count && hangs; i++) {
    const d = (length * i) / count
    if (d > ends[0].zone && d < length - ends[1].zone && !under[i]) hangs = false
  }
  if (!hangs) {
    ends[0].turn = ends[0].turns[0]
    ends[1].turn = ends[1].turns.reduce((p, t) => (abs(t - ends[0].turn) < abs(p - ends[0].turn) ? t : p))
    if (ends.some(e => abs(e.turn) < PI / 2)) return null
  }
  const start = -ends[0].room,
    stop = length + ends[1].room,
    steps = Math.ceil((stop - start) / STEP),
    at: T.Vector3[] = [],
    q: T.Quaternion[] = [],
    hang: number[] = []
  const lying = new Q(),
    standing = new Q(),
    dorsal = new V(),
    feet = new V(),
    n = new V()
  for (let i = 0; i <= steps; i++) {
    const d = start + ((stop - start) * i) / steps,
      on = clamp(d, 0, length),
      e = d < length / 2 ? 0 : 1,
      end = ends[e],
      far = e ? length - d : d
    const loose = hangs ? min(smootherstep(d, 0.01, ends[0].zone), smootherstep(length - d, 0.01, ends[1].zone)) : 0
    down(on, dorsal).applyAxisAngle(
      u,
      hangs ? end.turn * (1 - loose) : lerp(ends[0].turn, ends[1].turn, smoothstep(d, 0, length)),
    )
    frame(dorsal, u, lying)
    const x = max(0, -far) * 1000,
      k = min(end.way.length - 1, Math.floor(x)),
      next = end.way[min(k + 1, end.way.length - 1)],
      f = clamp(x - k, 0, 1)
    n.copy(end.way[k].n).lerp(next.n, f).normalize()
    feet.lerpVectors(end.way[k].at, next.at, f).addScaledVector(end.off, -max(0, far))
    frame(n, hit.copy(end.off).multiplyScalar(e ? 1 : -1), standing)
    at.push(
      sway
        .rest(on, new V())
        .addScaledVector(dorsal, HANG)
        .lerp(feet, 1 - smoothstep(far + min(end.room, 0.006), 0, 0.019)),
    )
    q.push(lying.clone().slerp(standing, 1 - smoothstep(far + min(end.room, 0.009), 0, 0.024)))
    hang.push(loose)
  }
  for (let i = 1; i <= steps; i++) {
    const d = start + ((stop - start) * i) / steps
    if (!clear(bvh, at[i - 1], at[i], radius - (min(d, length - d) < 0.014 ? 0.0018 : 0.0005))) return null
  }
  const gap = (stop - start) / steps,
    bend = at.map((_, i) => max(i ? q[i].angleTo(q[i - 1]) : 0, i < steps ? q[i + 1].angleTo(q[i]) : 0) / gap)
  const out = bend.map((k, i) => min(0.6, ROLL / max(k, 1e-3), i < steps ? 9 : ARRIVE)),
    home = bend.map((k, i) => min(0.6, ROLL / max(k, 1e-3), i ? 9 : ARRIVE))
  for (let i = steps - 1; i >= 0; i--) out[i] = min(out[i], Math.sqrt(out[i + 1] ** 2 + 2 * BRAKE * gap))
  for (let i = 1; i <= steps; i++) home[i] = min(home[i], Math.sqrt(home[i - 1] ** 2 + 2 * BRAKE * gap))
  return {
    sway,
    side,
    ends: ends.map(({knot, n, off, room, zone}) => ({knot, n, off, room, zone})),
    start,
    stop,
    at,
    q,
    hang,
    limits: [out, home],
    hangs,
  }
}

export function pose(
  {start, stop, at, q, hang, limits}: Pick<SilkPath, 'start' | 'stop' | 'at' | 'q' | 'hang' | 'limits'>,
  d: number,
  out: PathPose,
) {
  const steps = at.length - 1,
    x = clamp((d - start) / (stop - start), 0, 1) * steps,
    i = min(steps - 1, Math.floor(x)),
    f = x - i
  out.pos.lerpVectors(at[i], at[i + 1], f)
  out.q.slerpQuaternions(q[i], q[i + 1], f)
  out.hang = lerp(hang[i], hang[i + 1], f)
  out.out = lerp(limits[0][i], limits[0][i + 1], f)
  out.home = lerp(limits[1][i], limits[1][i + 1], f)
  return out
}

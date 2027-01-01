import * as T from 'three'
import type {MeshBVH} from 'three-mesh-bvh'
import {pose, clear, REACH, HANG} from './line-path.ts'
import type {PathPose, SilkPath} from './line-path.ts'
import type {Sway} from './sway.ts'
import type {Neighbour} from './walkover.ts'

const V = T.Vector3,
  Q = T.Quaternion,
  {lerp, smoothstep, clamp} = T.MathUtils,
  {PI, abs, sign, min, max, exp, sqrt} = Math,
  UP = new V(0, 1, 0),
  Y = UP,
  NONE = new Q()
export const GRAB = 0.024
const HAUL = 0.19,
  ZIP = 0.42
export const PACE = 0.0244

type HeldKey = {x: number; y: number; dir: number}
type Push = {t: number; from: T.Vector3; dir: T.Vector3; acc: number; give: T.Vector3}
export type Ride = {
  path: SilkPath
  line: Sway
  at: number
  v: number
  way: number
  face: number
  spin: number
  swing: number
  rock: number
  give: T.Vector3
  jerk: T.Vector3
  arm: number
  lag: T.Vector3
  turn: T.Quaternion
  key: HeldKey | null
  back: number
  heads: number
  fresh: number
  push: Push | null
  shoved?: number
  time: number
  flying: boolean
  hang: number
  grip: T.Vector3
  distance: number
  t: number
  blend: number
  zip: number
  charge: number
  load: number
}
export type Body = {pos: T.Vector3; vel: T.Vector3; orientation: T.Quaternion}
export type Rider = Body & {
  riding: Ride | null
  charging: boolean
  ready: number
  leap: T.Vector3
  crowd?: Neighbour[]
}
export type Closest = (from: T.Vector3, out: T.Vector3) => T.Vector3

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

const at: PathPose = {pos: new V(), q: new Q(), hang: 0, out: 0, home: 0},
  u = new V(),
  knot = new V(),
  arm = new V(),
  tmp = new V(),
  tmp2 = new V(),
  x = new V(),
  z = new V(),
  q = new Q(),
  base = new Q(),
  before = new V(),
  dorsal = new V()
const spot = (r: Ride) => clamp(r.at, 0, r.line.length),
  hold = (r: Ride) => smoothstep(min(r.at, r.line.length - r.at), 0, 0.012)
function place(r: Ride, out: T.Vector3) {
  const a = spot(r)
  pose(r.path, r.at, at)
  r.hang = at.hang
  r.line.along(a, u)
  r.line.rest(a, knot)
  arm.subVectors(at.pos, knot)
  base.copy(at.q)
  if (r.swing) {
    q.setFromAxisAngle(u, r.swing)
    arm.applyQuaternion(q)
    base.premultiply(q)
  }
  const on = hold(r),
    far = arm.length()
  if (on && far > 1e-5) arm.multiplyScalar(1 + ((r.arm - HANG) * on) / far)
  base.multiply(q.setFromAxisAngle(Y, r.face))
  return out.copy(knot).addScaledVector(r.give, on).add(arm)
}

export function mount(
  bvh: Pick<MeshBVH, 'raycastFirst' | 'shapecast'>,
  player: Body,
  path: SilkPath | null | undefined,
  radius: number,
  flying = false,
): Ride | null {
  if (!path?.at) return null
  const {pos, vel, orientation} = player,
    line = path.sway,
    {length} = line,
    near = line.reach(pos, pos)
  if (near.d > (flying ? GRAB : REACH) + 1e-6) return null
  const r: Ride = {
    path,
    line,
    at: near.a,
    v: 0,
    way: 1,
    face: 0,
    spin: 0,
    swing: 0,
    rock: 0,
    give: new V(),
    jerk: new V(),
    arm: HANG,
    lag: new V(),
    turn: new Q(),
    key: null,
    back: 0,
    heads: 1,
    fresh: 0,
    push: null,
    time: 0,
    flying,
    hang: 0,
    grip: new V(),
    distance: 0,
    t: 0,
    blend: 0,
    zip: 0,
    charge: 0,
    load: 0,
  }
  if (flying) r.at = clamp(r.at, min(0.004, length / 2), length - min(0.004, length / 2))
  else
    path.ends.forEach((end, e) => {
      if (abs(r.at - e * length) < 0.006) {
        const off = clamp(tmp.subVectors(pos, end.knot).dot(end.off), 0, end.room)
        if (off) r.at = e ? length + off : -off
      }
    })
  line.give(spot(r), r.give).clampLength(0, 0.036)
  place(r, tmp2)
  const target = flying ? line.at(r.at, tmp) : tmp2
  if (!clear(bvh, pos, target, flying ? 0.0001 : 0.0018)) return null
  r.way = r.at < length / 2 ? 1 : -1
  r.fresh = flying ? 0 : r.way
  if (flying) {
    tmp.subVectors(pos, knot)
    tmp.addScaledVector(u, -u.dot(tmp))
    const far = tmp.length()
    if (far > 0.0015) arm.normalize()
    else tmp.copy(Y).applyQuaternion(orientation).addScaledVector(u, -u.dot(tmp))
    arm.addScaledVector(u, -u.dot(arm)).normalize()
    tmp.normalize()
    r.swing = Math.atan2(x.crossVectors(arm, tmp).dot(u), clamp(arm.dot(tmp), -1, 1)) * at.hang
    r.v = clamp(vel.dot(u) * 0.8, -0.6, 0.6)
    r.jerk.copy(vel).addScaledVector(u, -vel.dot(u)).multiplyScalar(0.85)
    r.rock = clamp((vel.dot(x.crossVectors(u, tmp)) * 0.5) / max(0.012, far), -13, 13) * at.hang
    if (abs(r.v) > 0.05) r.way = sign(r.v)
    if (at.hang < 0.98) r.way = r.at < length / 2 ? 1 : -1
  } else r.v = r.way * clamp(vel.dot(u) * r.way, 0, 0.2)
  place(r, tmp2)
  z.set(0, 0, 1).applyQuaternion(base)
  x.set(1, 0, 0).applyQuaternion(base)
  tmp.set(0, 0, 1).applyQuaternion(orientation)
  r.face = Math.atan2(tmp.dot(x), tmp.dot(z))
  r.heads = flying ? (Math.cos(r.face) >= 0 ? 1 : -1) : r.way
  place(r, tmp2)
  r.lag.subVectors(pos, tmp2)
  r.turn.copy(base).invert().multiply(orientation)
  tell(r)
  return r
}

function wish(r: Ride, input: T.Vector2, yaw: number) {
  const size = min(1, input.length())
  if (size < 0.12) {
    r.key = null
    return 0
  }
  if (!r.key || (r.key.x * input.x + r.key.y * input.y) / size < 0.55) {
    const {points} = r.line,
      steep = abs(r.path.rise) > 0.3
    tmp.subVectors(points.at(-1)!, points[0]).normalize()
    const ahead = steep ? sign(r.path.rise) : -tmp.x * Math.sin(yaw) - tmp.z * Math.cos(yaw),
      aside = tmp.x * Math.cos(yaw) - tmp.z * Math.sin(yaw),
      d = (input.y * ahead + input.x * aside) / size
    r.key = {
      x: input.x / size,
      y: input.y / size,
      dir: r.fresh
        ? (input.y < -0.5 * size && !(steep && r.path.rise * r.fresh < 0) ? -1 : 1) * r.fresh
        : abs(d) > 0.2
          ? sign(d)
          : (input.y < -0.5 * size ? -1 : 1) * r.heads,
    }
  }
  return r.key.dir * size
}
function tell(r: Ride) {
  const a = spot(r)
  r.distance = a
  r.t = a / r.line.length
  r.blend = r.path.hangs ? r.hang : hold(r)
  r.load = hold(r)
  r.line.at(a, r.grip)
}

export function climb(player: Rider, dt: number, input: T.Vector2, yaw: number, radius: number, closest: Closest) {
  const r = player.riding!,
    {path, line} = r,
    {length} = line
  r.time += dt
  before.copy(player.pos)
  pose(path, r.at, at)
  line.along(spot(r), u)
  const mid = path.hangs ? at.hang > 0.985 : min(r.at, length - r.at) > 0.014,
    aiming = player.charging && r.at > 0.002 && r.at < length - 0.002
  if (mid) r.fresh = 0
  let to = wish(r, input, yaw)
  const asked = to
  if (aiming) to = 0
  else if (!to && !mid) to = r.way * 0.85
  if (asked) r.way = sign(asked)
  const drop = -u.y * sign(to || r.v),
    steep = smoothstep(drop, -0.1, 0.7)
  r.zip = steep * smoothstep(abs(r.v), 0.2, 0.34)
  to *= lerp(HAUL, ZIP, steep) * (1 + 0.14 * Math.cos((4 * PI * r.at) / PACE) * (1 - steep))
  const most =
    (to || r.v ? ((to || r.v) > 0 ? at.out : at.home) : 1) * (at.hang > 0.9 ? 1 : 1 - 0.6 * min(1, abs(r.spin) / 9))
  to = clamp(to, -most, most)
  const more = to * r.v >= 0 && abs(to) > abs(r.v),
    rate = more ? lerp(2.4, 1.5, steep) : 2.8
  r.v += clamp(to - r.v, -rate * dt, rate * dt)
  r.v = clamp(r.v, -max(most, abs(r.v) - 6 * dt), max(most, abs(r.v) - 6 * dt))
  for (const other of player.crowd || []) {
    if (other.riding?.line !== line) continue
    const gap = other.riding.at - r.at
    const ahead = abs(gap) < 0.001 ? -other.side! : sign(gap)
    if (ahead * r.v > 0) r.v = sign(r.v) * min(abs(r.v), max(0, abs(gap) - 0.021) * 18)
  }
  r.at += r.v * dt
  if ((r.at <= path.start && r.v < 0) || (r.at >= path.stop && r.v > 0)) return r.at <= path.start ? 1 : 2

  if (r.v * r.heads < -0.004 && !aiming) {
    r.back += abs(r.v) * dt
    if (r.back > 0.009) {
      r.heads = -r.heads
      r.back = 0
    }
  } else r.back = max(0, r.back - dt * 0.02)
  let head = r.heads > 0 ? 0 : PI,
    lean = 0,
    tight = 0
  if (aiming) {
    tight = smoothstep(player.ready, 0, 0.22)
    const leap = tmp.copy(player.leap).normalize()
    dorsal.copy(Y).applyQuaternion(at.q)
    dorsal.addScaledVector(u, -u.dot(dorsal)).normalize()
    const side = leap.dot(x.crossVectors(u, dorsal)),
      out = leap.dot(dorsal),
      wide = Math.hypot(side, out),
      off = Math.atan2(side, out)
    if (wide > 0.05) lean = sign(off) * max(0, abs(off) - Math.acos(min(1, 0.4 / wide)))
    place(r, tmp2)
    x.set(1, 0, 0).applyQuaternion(base)
    z.set(0, 0, 1).applyQuaternion(base)
    const right = leap.dot(x),
      ahead = leap.dot(z)
    if (Math.hypot(right, ahead) > 0.12) {
      head = r.face + Math.atan2(right, ahead)
      r.heads = Math.cos(head) >= 0 ? 1 : -1
    } else head = r.face
  }
  const turn = wrap(head - r.face),
    stiff = aiming ? 17 : 13
  r.spin += (stiff * stiff * turn - 2 * stiff * r.spin) * dt
  r.spin = clamp(r.spin, -9.5, 9.5)
  r.face += r.spin * dt

  const free = at.hang,
    w = aiming ? 17 : 12 + 14 * (1 - free),
    soft = aiming ? 0.95 : lerp(1, 0.3, free),
    breeze = free * (0.05 * Math.sin(r.time * 1.3) + 0.03 * Math.sin(r.time * 2.9 + 1))
  r.rock += (w * w * clamp((aiming ? lean : breeze) - r.swing, -1.5, 1.5) - 2 * soft * w * r.rock) * dt
  r.swing += r.rock * dt
  const a = spot(r),
    t = a / length,
    slack = 4 * t * (1 - t),
    k = lerp(70, 27, slack),
    on = hold(r)
  tmp
    .copy(u)
    .multiplyScalar(u.y)
    .sub(UP)
    .multiplyScalar(((0.05 * a * (length - a)) / length) * (1 + 0.35 * tight + 0.1 * sin2(r)))
  r.jerk.addScaledVector(tmp.sub(r.give), k * k * dt).multiplyScalar(exp(-2 * 0.27 * k * dt))
  r.give.addScaledVector(r.jerk, dt)
  const far = r.give.length(),
    limit = min(0.036, 0.45 * min(a, length - a))
  if (far > limit) {
    tmp.copy(r.give).divideScalar(far)
    r.give.copy(tmp).multiplyScalar(limit)
    const v = r.jerk.dot(tmp)
    if (v > 0) r.jerk.addScaledVector(tmp, -v)
  }
  r.arm += (HANG - 0.0028 * tight - r.arm) * (1 - exp(-dt * 20))
  r.charge = tight

  const left = 2 * Math.acos(min(1, abs(r.turn.w)))
  if (left > 1e-5)
    r.turn.slerp(
      NONE,
      min(1, min(left * (1 - exp(-dt * (r.flying ? 15 : 10))), 12 * dt * smoothstep(r.time, -0.02, 0.05)) / left),
    )
  const late = r.lag.length()
  if (late > 1e-7) r.lag.multiplyScalar(1 - min(late * (1 - exp(-dt * (r.flying ? 17 : 11))), 0.24 * dt) / late)
  settle(player, dt, radius, closest)
  return 0
}
const sin2 = (r: Ride) => Math.sin((4 * PI * r.at) / PACE) * min(1, abs(r.v) / 0.1)

function keepOff(pos: T.Vector3, radius: number, closest: Closest) {
  closest(pos, tmp)
  tmp2.subVectors(pos, tmp)
  const d = tmp2.length(),
    lack = radius - 0.0005 - d
  if (lack <= 0 || d < 1e-6) return false
  tmp2.multiplyScalar(lack / d)
  pos.add(tmp2)
  return true
}
function settle(player: Rider, dt: number, radius: number, closest: Closest) {
  const r = player.riding!,
    {pos} = player
  place(r, pos).add(r.lag)
  if (keepOff(pos, radius, closest)) {
    r.lag.add(tmp2)
    const far = tmp2.length(),
      v = r.jerk.dot(tmp2) / far
    if (v < 0) r.jerk.addScaledVector(tmp2, (-1.3 * v) / far)
    r.rock *= 0.9
  }
  player.orientation.copy(base).multiply(r.turn)
  player.vel.subVectors(pos, before).divideScalar(max(dt, 1e-6))
  if (player.vel.length() > 3) player.vel.setLength(3)
  if (r.load) r.line.bear(spot(r), tmp.copy(r.give).multiplyScalar(hold(r)))
  else r.line.free()
  tell(r)
}

export function shove(
  player: Rider,
  dt: number,
  stroke: number,
  guard: (from: T.Vector3) => void,
  radius: number,
  closest: Closest,
) {
  const r = player.riding!,
    k = (r.push ||= {
      t: 0,
      from: player.pos.clone(),
      dir: player.leap.clone().normalize(),
      acc: player.leap.lengthSq() / (2 * stroke),
      give: r.give.clone(),
    })
  k.t += dt
  before.copy(player.pos)
  const gone = min(stroke, (k.acc * k.t * k.t) / 2)
  r.charge = max(0, 1 - (gone / stroke) * 1.6)
  r.shoved = gone / stroke
  player.pos.copy(k.from).addScaledVector(k.dir, gone * 0.55)
  guard(before)
  keepOff(player.pos, radius, closest)
  r.give.copy(k.give).addScaledVector(k.dir, -gone * 0.3)
  r.line.bear(spot(r), tmp.copy(r.give).multiplyScalar(hold(r)))
  tell(r)
  player.vel.copy(k.dir).multiplyScalar(k.acc * k.t)
  return gone >= stroke
}
export function leave(player: Pick<Rider, 'vel' | 'riding'>, kick = 0) {
  const r = player.riding!
  r.line.free(tmp.copy(player.vel).multiplyScalar(-kick))
  player.riding = null
  return r
}

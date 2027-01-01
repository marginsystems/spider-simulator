import * as T from 'three'
import {BRINK, HALF, cloth, end, locate} from './towel.ts'
import {arrival, lensOf, reachOf, seat} from './follow.ts'
import type {Place} from './towel.ts'
import type {MeshBVH} from 'three-mesh-bvh'
import type {Player} from '../src/player.ts'
import type {Bare, Piece} from './garden.ts'
import type {Closable} from './picture.ts'

export type Edge = 'table' | 'floor' | 'wait'
export type Gaze = {yaw: number; pitch: number; hold?: number}
export type Climber = Pick<Player, 'pos' | 'vel' | 'up' | 'forward' | 'orientation' | 'mode'> &
  Partial<Pick<Player, 'climb' | 'down' | 'charging' | 'calm'>>
export interface TrailContext {
  camera: T.PerspectiveCamera
  player: Climber
  swatter?: {reset?(): void} | null
  input: T.Vector2
  cam: Gaze
  towel?: T.Object3D | null
  bvh?: MeshBVH
}

const V = T.Vector3,
  Q = T.Quaternion
const {smoothstep: smooth, clamp, lerp, damp} = T.MathUtils
export const EXIT = new V(0.44, 0.0052, -0.448)

const HOLD = HALF - 0.004,
  ENTER = BRINK - 0.044,
  LEAVE = BRINK - 0.062,
  PACE = 0.18
export const WAIT = 0.76
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  up1 = new V(0, 1, 0)

export function createTrail({camera, player, swatter, input, cam, towel = null}: TrailContext) {
  const center = new V(),
    prev = new V(),
    delta = new V(),
    forward = new V(),
    up = new V(),
    right = new V()
  const a = new V(),
    b = new V(),
    side = new V(),
    basis = new T.Matrix4(),
    view = new V()
  const from = new T.Spherical(),
    to = new T.Spherical(),
    look = new V(),
    target = new V()
  const face = new V(),
    pose = new Q(),
    place = {} as Place
  const step = new V(),
    slip = new V(),
    glance = new V(),
    last = new V(),
    lastLook = new V(),
    go = new T.Vector2(),
    below = {eye: new V(), look: new V()}
  const ahead = () => cam.yaw + (cam.hold || 0)
  let descending = false,
    s = 0,
    u = 0,
    turn = 0,
    startFov = 58,
    shoulder = 1
  let start = ENTER,
    facing = 0,
    way = 0,
    mirror = 1,
    swing = 0,
    drift = 0,
    fresh = 0
  function surface(want: T.Vector3Like, out: T.Vector3) {
    const along = clamp(s + delta.subVectors(want, center).dot(forward), 0, end)
    const across = clamp(want.x - cloth(0, along, a).x, -HALF, HALF)
    cloth(across, along, out)
    return true
  }
  function on(p = player.pos) {
    if (Math.abs(p.x - EXIT.x) > HALF + 0.02 || p.z > -0.29 || p.z < -0.62 || p.y > 0.02 || p.y < -0.77) return null
    locate(p, place)
    return place.off < 0.002 && Math.abs(place.high - EXIT.y) < 0.0026 ? place : null
  }
  function begin(below = false) {
    descending = true
    player.calm?.()
    swatter?.reset?.()
    cam.yaw = ahead()
    cam.hold = 0
    way = facing = cam.yaw
    mirror = 1
    swing = 0
    fresh = 1
    if (below) {
      u = clamp(player.pos.x - EXIT.x, -HOLD, HOLD)
      s = end
      start = ENTER
      from.set(0.08, 1.32, facing)
      look.set(-Math.sin(facing), 0, -Math.cos(facing)).multiplyScalar(0.03)
      startFov = lensOf(camera.aspect)
    } else {
      locate(player.pos, place)
      u = clamp(place.u, -HOLD, HOLD)
      s = clamp(place.s, LEAVE, end)
      start = Math.min(s, BRINK)
      view.subVectors(camera.position, player.pos)
      shoulder = view.x < 0 ? -1 : 1
      from.setFromVector3(view)
      camera.getWorldDirection(look).multiplyScalar(from.radius).add(view)
      startFov = camera.fov
    }
    frame()
    go.set(player.vel.dot(side), player.vel.dot(forward)).divideScalar(PACE).clampLength(0, 1)
    turn = Math.atan2(player.forward.dot(side), player.forward.dot(forward))
    slip.subVectors(player.pos, step.copy(center).addScaledVector(up, EXIT.y))
    last.copy(camera.position)
    camera.getWorldDirection(lastLook).multiplyScalar(from.radius).add(last)
    aim()
    drift = 1
    step.subVectors(last, view.add(player.pos))
    glance.subVectors(lastLook, target)
  }
  function frame() {
    cloth(u, s, center)
    forward.subVectors(cloth(u, Math.min(end, s + 0.007), a), cloth(u, Math.max(0, s - 0.007), b)).normalize()
    side.subVectors(cloth(u + 0.007, s, a), cloth(u - 0.007, s, b))
    up.crossVectors(side, forward).normalize()
    side.crossVectors(forward, up).normalize()
  }
  const wall = () => smooth(s, 0.16, 0.31) * (1 - smooth(s, 0.8, 0.96))
  function aim() {
    const top = smooth(s, start, start + 0.092),
      bottom = smooth(s, 0.87, end),
      hang = wall()
    view.set(shoulder * (0.095 - 0.067 * hang), 0.061 + 0.018 * hang, -0.047 - 0.059 * hang)
    view.applyAxisAngle(b.set(0, 1, 0), swing * hang)
    const yaw = cam.yaw
    seat(yaw, arrival(cam.pitch), reachOf(camera.aspect), -EXIT.y, below)
    below.eye.z = Math.min(below.eye.z, 0.078)
    view.lerp(below.eye, bottom)
    view.z = Math.min(view.z, -0.504 - player.pos.z)
    to.setFromVector3(view)
    const turned = yaw - facing,
      theta = from.theta + turned
    let round = wrap(to.theta - theta)
    if (round * shoulder < -0.5) round += shoulder * 2 * Math.PI
    view.setFromSphericalCoords(lerp(from.radius, to.radius, top), lerp(from.phi, to.phi, top), theta + round * top)
    target
      .copy(player.pos)
      .addScaledVector(b.copy(look).applyAxisAngle(up1, turned), 1 - top)
      .addScaledVector(forward, 0.006 * hang)
      .addScaledVector(below.look, bottom)
    camera.fov = lerp(startFov, lensOf(camera.aspect), top)
  }
  function follow(dt: number) {
    drift *= Math.exp(-dt * 5.5)
    aim()
    camera.position.copy(player.pos).add(view).addScaledVector(step, drift)
    camera.lookAt(target.addScaledVector(glance, drift))
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function steer(dt: number, playing: boolean) {
    const idle = !playing || input.lengthSq() < 0.0025,
      hangs = wall() > 0.02
    if (!hangs) way = cam.yaw
    else {
      if (idle) way = Math.cos(way) < 0 ? Math.PI : 0
      const off = wrap(cam.yaw - way)
      if (Math.abs(off) > 0.6) cam.yaw = way + damp(off, Math.sign(off) * 0.6, 6, dt)
    }
    if (Math.abs(input.x) < 0.05)
      mirror = hangs && right.setFromMatrixColumn(camera.matrixWorld, 0).dot(side) * Math.cos(way) < 0 ? -1 : 1
    swing = damp(swing, hangs ? wrap(cam.yaw - way) : 0, 9, dt)
    if (idle) return a.set(0, 0, 0)
    const cos = Math.cos(way),
      sin = Math.sin(way),
      x = input.x * mirror
    return a.set(x * cos - input.y * sin, input.y * cos + x * sin, 0)
  }
  function update(dt: number, playing = true, open = true): Edge | undefined {
    const p = player.pos
    if (!descending) {
      if (!playing || player.mode !== 'ground' || player.climb || player.down || player.charging || !on()) return
      if (place.normal.dot(player.up) < 0.5) return
      const along = input.y * Math.cos(ahead()) + input.x * Math.sin(ahead())
      if (place.s > BRINK + 0.004 || (place.s > ENTER && along > 0.05 && Math.abs(place.u) < HOLD)) begin()
      return
    }
    if (!dt) return
    const {x: across, y: along} = steer(dt, playing),
      full = Math.max(1, Math.hypot(along, across))
    const ease = 1 - Math.exp(-dt * (along || across ? 13 : 18))
    go.x += (across / full - go.x) * ease
    go.y += (along / full - go.y) * ease
    if (!along && !across && go.length() < 0.03) go.set(0, 0)
    prev.copy(p)
    const stop = open || s > WAIT ? end : WAIT
    s = clamp(s + go.y * PACE * dt, LEAVE, stop)
    if (s === stop && !open) go.y = Math.min(0, go.y)
    u = clamp(u + go.x * PACE * dt, -HOLD, HOLD)
    frame()
    if (along || across) {
      const angle = wrap(Math.atan2(go.x, go.y) - turn)
      turn += clamp(angle, -dt * 12, dt * 12)
    }
    face.copy(forward).multiplyScalar(Math.cos(turn)).addScaledVector(side, Math.sin(turn))
    right.crossVectors(up, face)
    pose.setFromRotationMatrix(basis.makeBasis(right, up, face))
    fresh *= Math.exp(-dt * 20)
    player.orientation.slerp(pose, 1 - Math.exp(-dt * (52 - 38 * fresh)))
    player.up.set(0, 1, 0).applyQuaternion(player.orientation)
    player.forward.set(0, 0, 1).applyQuaternion(player.orientation)
    slip.multiplyScalar(Math.exp(-dt * 14))
    p.copy(center).addScaledVector(up, EXIT.y).add(slip)
    if (go.x || go.y || slip.lengthSq() > 1e-10) player.vel.subVectors(p, prev).divideScalar(dt).clampLength(0, 0.24)
    else player.vel.set(0, 0, 0)
    follow(dt)
    if (s >= stop && along > 0) return open ? 'floor' : 'wait'
    if ((s <= LEAVE && along < 0) || (s < BRINK - 0.006 && Math.abs(u) >= HOLD && u * across > 0)) return 'table'
  }
  function reset() {
    descending = false
  }
  function dispose() {
    towel?.removeFromParent()
    towel?.traverse((o: Bare | Piece) => {
      if (!o.isMesh) return
      const m = o.material
      for (const t of [m.map, m.normalMap, m.roughnessMap]) {
        t?.dispose()
        ;(t?.image as Closable)?.close?.()
      }
      o.geometry.dispose()
      m.dispose()
    })
  }
  return {
    update,
    reset,
    dispose,
    surface,
    on,
    climb: () => begin(true),
    get descending() {
      return descending
    },
    get far() {
      return s
    },
    get level() {
      return descending && s < BRINK - 0.004
    },
    get target() {
      return target
    },
  }
}

export type Trail = ReturnType<typeof createTrail>

import {DoubleSide, MathUtils, Ray, Vector3} from 'three'
import type {PerspectiveCamera, Side} from 'three'
import {gardenView} from './gutter.ts'
import {pipeView} from './pipes.ts'
import {constrain} from './travel.ts'
import type {Point} from './pipes.ts'
import type {Shoe} from './travel.ts'

const V = Vector3,
  {clamp, lerp, smoothstep, damp} = MathUtils,
  {sin, cos, min, max, atan2, exp} = Math

export const LOWEST = -0.75,
  HIGHEST = 1.25
const RESTING = 0.27
const STEEPEST = 1.35,
  CLEAR = 0.006,
  NEAREST = 0.022,
  STEPS = 24,
  SKIN = 0.004,
  FRAME = 0.3,
  RAISES = [0, 0.3, 0.6, 0.9, 1.2]

export interface Floor {
  raycastFirst(ray: Ray, side: Side, near: number, far: number): {distance: number; point: Vector3} | null
}
export interface Surroundings {
  floor: Floor
  origin: Vector3
  shoes: Shoe[]
  resolve(p: Point, camera: boolean): void
}
export interface Seat {
  eye: Vector3
  look: Vector3
}

export const reachOf = (aspect: number) => 0.072 * (aspect < 1 ? 1.35 : 1)
export const lensOf = (aspect: number) => (aspect < 1 ? 74 : 60)
export const arrival = (pitch: number) => (pitch < 0 ? RESTING : pitch)

export function seat(yaw: number, pitch: number, reach: number, floor: number, out: Seat) {
  const tilt = clamp(pitch, LOWEST, STEEPEST),
    rise = reach * 0.17,
    held = max(tilt, Math.asin(clamp((floor + CLEAR - rise) / reach, -1, 1))),
    flat = cos(held) * reach
  out.eye.set(sin(yaw) * flat, rise + sin(held) * reach, cos(yaw) * flat)
  const under = atan2(out.eye.y, flat),
    down = clamp(tilt, under - FRAME, under + FRAME)
  out.look
    .set(-sin(yaw) * cos(down), -sin(down), -cos(yaw) * cos(down))
    .multiplyScalar(reach)
    .add(out.eye)
  return out
}

export function createFollow(camera: PerspectiveCamera, {floor, origin, shoes, resolve}: Surroundings) {
  const want: Seat = {eye: new V(), look: new V()},
    at = new V(),
    focus = new V(),
    sample = new V(),
    eye = new V(),
    look = new V(),
    way = new V(),
    toward = new V(),
    drift = new V(),
    glance = new V(),
    ray = new Ray()
  let reach = 0.072,
    arm = 1,
    raise = 0,
    chosen = 0,
    waited = 0,
    cramped = 0,
    left = 0,
    fresh = true,
    joining = false

  const blocked = (p: Vector3, previous: number) => {
    const {x, y, z} = p
    constrain(p, previous, shoes, true)
    resolve(p, true)
    return Math.abs(p.x - x) + Math.abs(p.y - y) + Math.abs(p.z - z) > 0.00001
  }
  function open(offset: Vector3) {
    const length = max(offset.length(), 1e-6)
    let clear = 1,
      previous = at.z
    for (let i = 1; i <= STEPS; i++) {
      sample.copy(at).addScaledVector(offset, i / STEPS)
      const z = sample.z
      if (blocked(sample, previous)) {
        clear = (i - 1) / STEPS
        break
      }
      previous = z
    }
    ray.origin.copy(at).add(origin)
    ray.direction.copy(offset).divideScalar(length)
    const hit = floor.raycastFirst(ray, DoubleSide, 0, length * clear + SKIN)
    if (hit) clear = min(clear, max(0, hit.distance - SKIN) / length)
    return clear
  }
  const ground = () => {
    ray.origin.copy(at).add(origin)
    ray.direction.set(0, -1, 0)
    const hit = floor.raycastFirst(ray, DoubleSide, 0, 0.4)
    return hit ? min(0, hit.point.y - origin.y) : 0
  }

  function reset(blend = false) {
    fresh = true
    joining = blend
    left = blend ? 1 : 0
    if (blend) {
      drift.copy(camera.position)
      camera.getWorldDirection(glance).multiplyScalar(0.08).add(camera.position)
    }
  }

  function step(dt: number, pos: Vector3, yaw: number, pitch: number) {
    at.subVectors(pos, origin)
    const street = smoothstep(-at.z, 0.25, 0.52) * (1 - smoothstep(-at.z, 1.62, 1.79)),
      maze = gardenView(at),
      far = reachOf(camera.aspect) * (1 + 0.3 * street + 0.7 * maze),
      fov = lensOf(camera.aspect)
    if (fresh || focus.distanceTo(at) > 0.12) {
      focus.copy(at)
      reach = far
      fresh = true
    } else {
      reach = damp(reach, far, 2.2, dt)
      const k = 1 - exp(-dt * 20)
      focus.x += (at.x - focus.x) * k
      focus.z += (at.z - focus.z) * k
      focus.y = damp(focus.y, at.y, 12, dt)
    }
    const tilt = clamp(pitch, LOWEST, HIGHEST),
      over = lerp(0.85, STEEPEST, (tilt - LOWEST) / (HIGHEST - LOWEST)),
      pipes = at.z > 0.49 && at.z < 1.655 ? smoothstep(-at.x, 0.06, 0.085) : 0,
      top = lerp(STEEPEST, Math.acos(min(1, 0.028 / reach)), pipes),
      asked = lerp(tilt, over, maze),
      under = ground() - at.y
    const lifted = (more: number) => asked + more + max(0, -asked) * min(1, more * 4),
      place = (more: number) => seat(yaw, min(top, lifted(more)), reach, under, want).eye,
      room = (i: number) => open(place(RAISES[i]))

    if (fresh) chosen = waited = cramped = 0
    const now = room(chosen)
    cramped = now < 0.55 ? cramped + dt : 0
    if (chosen && room(0) > 0.9) {
      if ((waited += dt) > 0.6) chosen = waited = 0
    } else if (cramped > 0.1 || (fresh && now < 0.55)) {
      let best = now + 0.2
      for (let i = 0; i < RAISES.length; i++) {
        const v = (i === chosen ? now : room(i)) - 0.15 * RAISES[i]
        if (v > best) {
          best = v
          chosen = i
        }
      }
      waited = cramped = 0
    } else waited = 0
    raise = fresh ? RAISES[chosen] : damp(raise, RAISES[chosen], 4, dt)

    const clear = open(place(raise))
    arm = fresh ? clear : min(clear, damp(arm, clear, 5, dt))
    const share = max(arm, min(1, NEAREST / want.eye.length()))
    eye.copy(at).addScaledVector(want.eye, share)
    if (share < 1) {
      eye.y += 0.03 * (1 - share) * (1 - share)
      if (open(way.subVectors(eye, at)) < 1) eye.copy(at).addScaledVector(want.eye, share)
      sample.copy(eye)
      if (blocked(sample, at.z)) eye.copy(sample)
    }
    eye.add(origin)
    pipeView(at, eye, origin, dt)

    way.subVectors(want.look, want.eye).normalize()
    toward.subVectors(focus, at).add(pos).sub(eye)
    const deep = max(toward.length(), 0.01)
    toward.divideScalar(deep)
    const wide = way.angleTo(toward),
      most = lerp(0.12, FRAME, smoothstep(share, 0.3, 0.9))
    if (wide > most) way.lerp(toward, (wide - most) / wide).normalize()
    look.copy(eye).addScaledVector(way, deep)

    if (left > 0) {
      if (joining) {
        joining = false
        drift.sub(eye)
        glance.sub(look)
      }
      left *= exp(-dt * 5)
      if (left < 0.002) left = 0
      eye.addScaledVector(drift, left)
      look.addScaledVector(glance, left)
    }
    fresh = false
    camera.position.copy(eye)
    camera.lookAt(look)
    const lens = Math.abs(camera.fov - fov) < 0.05 ? fov : damp(camera.fov, fov, 6, dt)
    if (camera.fov !== lens) {
      camera.fov = lens
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }
  return {step, reset}
}

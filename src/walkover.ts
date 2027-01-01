import {Vector3 as V, Quaternion, MathUtils} from 'three'
import type {Sway} from './sway.ts'
import {CAPACITY, RISE} from './net/tower.ts'
const {clamp, smoothstep} = MathUtils
const SHOULDER = 0.002

export type TowerMember = {
  id: number
  pos: V
  stackLevel?: number
  sampled?: number | null
}
export type Neighbour = Partial<TowerMember> & {
  pos: V
  forward: V
  up?: V
  vel?: V
  side?: number
  life?: number
  walkable?: boolean
  live?: boolean
  recorded?: boolean
  present?: boolean
  fresh?: boolean
  latest?: number[] | null
  backStep?: number
  stackKey?: number | null
  tower?: TowerMember[] | null
  slot?: number
  riding?: {line?: Pick<Sway, 'length'>; at: number} | null
}
export type StackBase = Neighbour & TowerMember & Required<Pick<Neighbour, 'up' | 'vel'>>
export type Walker = {
  pos: V
  vel: V
  up: V
  orientation: Quaternion
  charging: boolean
  crowd: Neighbour[]
  tower: TowerMember[] | null
  slot: number
  stackBase: StackBase | null
  onBack: TowerMember | null
  stackLevel: number
  stackClaim: number
  backStep: number
  carried: V
}
export type Open = (from: V, to: V) => boolean
export type Sight = (from: V, dir: V, far: number, normal?: V) => number

export function createWalkover(s: Walker, up: V, open: Open, sight: Sight) {
  const rise = new V(),
    tilt = new V(),
    normal = new V(),
    turn = new Quaternion()
  const last = new V(),
    delta = new V(),
    center = new V(),
    radial = new V(),
    top = new V()
  const carried = (s.carried = new V())
  let life: number | undefined,
    fraction = 1,
    height = 0,
    width = 0,
    duration = 0
  let crest = RISE,
    ascending = false,
    pause = 0
  function release() {
    s.stackBase = s.onBack = null
    s.stackLevel = s.stackClaim = 1
    ascending = false
    pause = 0
  }
  function clear() {
    release()
    s.backStep = height = 0
    carried.set(0, 0, 0)
    rise.set(0, 0, 0)
    tilt.set(0, 0, 0)
    delta.set(0, 0, 0)
  }
  clear()

  function frame(dt: number) {
    duration = dt
    carried.set(0, 0, 0)
    delta.set(0, 0, 0)
    const o = s.stackBase
    if (!o) return
    if (
      !s.crowd.includes(o) ||
      !o.walkable ||
      o.life !== life ||
      (o.backStep && o.side! > 0) ||
      (o.live && (!s.slot || s.tower?.[0] !== o)) ||
      o.pos.distanceTo(last) > Math.min(0.035, dt * 0.5 + 0.003)
    ) {
      release()
      return
    }
    if (o.live) {
      if (s.slot + 1 > s.stackLevel) {
        ascending = true
        pause = 0
      }
      s.stackLevel = s.slot + 1
      s.onBack = s.tower![s.slot - 1]
      if (s.slot === 1 || s.onBack.stackLevel! <= s.slot) s.stackClaim = s.stackLevel
      crest = RISE * s.slot
    }
    delta.subVectors(o.pos, last)
    last.copy(o.pos)
  }
  function lower(t: number) {
    fraction = t
    s.pos.sub(rise)
    rise.set(0, 0, 0)
  }
  function carry(stride: V, dt: number, walking: boolean) {
    if (s.stackBase && duration) {
      if (ascending || (!walking && (s.tower?.length as number) > 2)) {
        center.copy(s.stackBase.pos).addScaledVector(delta, fraction - 1 - dt / duration)
        radial.subVectors(center, s.pos).projectOnPlane(up)
        stride
          .copy(radial)
          .multiplyScalar(15)
          .addScaledVector(delta, 1 / duration)
          .projectOnPlane(up)
        carried.addScaledVector(delta, dt / duration)
        s.vel.set(0, 0, 0)
        if (ascending && s.backStep > 0.98 && radial.lengthSq() < 0.002 ** 2) {
          pause += dt
          if (!walking || pause >= 0.75) ascending = false
        }
        return
      }
      const weight = smoothstep(s.backStep, 0.18, 0.85)
      stride
        .multiplyScalar(1 - 0.22 * weight)
        .addScaledVector(delta, weight / duration)
        .projectOnPlane(up)
      carried.addScaledVector(delta, (weight * dt) / duration)
    }
  }

  function pass(o: Neighbour, away: V, gap: number, span: number, advance: number, dt: number) {
    if (o === s.stackBase) {
      width = span + SHOULDER
      return true
    }
    if (o.backStep || o.stackKey != null || o.walkable === false || (s.backStep && !s.stackBase)) return true
    if (!o.walkable || o.up!.dot(up) < 0.8) return false
    if (gap > SHOULDER + Math.max(0, advance * dt)) return true
    const incoming = o.vel!.dot(away)
    if (advance <= 0.005) return true
    if (incoming > 0.005 && o.side! > 0 && !o.tower) return true
    if (s.tower && !s.slot) return true
    if (s.onBack || s.charging || advance + incoming <= 0 || !open(s.pos, o.pos)) return false
    const offset = radial.subVectors(o.pos, s.pos).dot(up)
    const levels = o.tower?.length || 1
    const need = RISE * levels + 0.005
    if (levels >= CAPACITY || Math.abs(offset) > 0.004 || sight(o.pos, up, need) < need) return false
    s.stackBase = o as StackBase
    s.stackLevel = s.stackClaim = levels + 1
    s.onBack = o.tower?.at(-1) || (o as StackBase)
    life = o.life
    width = span + SHOULDER
    crest = RISE * levels
    ascending = levels > 1
    last.copy(o.pos)
    delta.set(0, 0, 0)
    return true
  }

  function raise(dt: number) {
    const o = s.stackBase
    if (!o && !height && !tilt.lengthSq()) return
    let goal = 0
    normal.set(0, 0, 0)
    if (o) {
      center.copy(o.pos).addScaledVector(delta, fraction - 1)
      radial.subVectors(s.pos, center)
      const offset = radial.dot(up),
        d = radial.projectOnPlane(up).length(),
        t = d / width
      if (t >= 1 || Math.abs(offset) > 0.005 || o.up.dot(up) < 0.8 || !open(s.pos, center)) release()
      else {
        const weight = 1 - smoothstep(t, 0.28, 1)
        goal = (crest - offset) * weight
        if (d > 0) normal.copy(radial).multiplyScalar((1.95 * weight * (1 - weight)) / d)
      }
    }
    const next = height + clamp(goal - height, -0.19 * dt, 0.25 * dt)
    if (next > 0) {
      const room = sight(s.pos, up, next + 0.005)
      height = clamp(room - 0.005, 0, next)
      if (height + 1e-6 < next) release()
      top.copy(s.pos).addScaledVector(up, height)
      rise.subVectors(top, s.pos)
      s.pos.copy(top)
    } else height = 0
    s.backStep = Math.min(1, height / crest)
    tilt.lerp(normal, 1 - Math.exp(-dt * 58))
    if (tilt.lengthSq() > 1e-6) {
      normal.copy(s.up).add(tilt).normalize()
      s.orientation.premultiply(turn.setFromUnitVectors(s.up, normal))
    } else tilt.set(0, 0, 0)
  }
  return {frame, lower, carry, pass, raise, clear}
}

export type Walkover = ReturnType<typeof createWalkover>

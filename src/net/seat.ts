import * as T from 'three'
import {along} from './lines.ts'
import {HANG} from '../line-path.ts'
import type {SilkLine, Sway} from '../sway.ts'
import type {Motion, Point, Pose, Riding} from './track.ts'

const V = T.Vector3,
  {smoothstep, damp, clamp} = T.MathUtils,
  {abs, min, sign, exp} = Math,
  FEEL = 0.06

interface BareLine extends SilkLine {
  rest(a: number, out: T.Vector3): T.Vector3
  a: number
  was: T.Vector3
}

export interface SeatedRider {
  line: Sway | BareLine
  at: number
  zip: number
  charge: number
  hang: number
  load: number
  flying: boolean
  grip: T.Vector3
  silk: boolean
  let: boolean
  fresh?: number
}

export type HungPose = Pick<Pose, 'mode' | 'reach' | 'beaten'> &
  Pick<Motion, 'vel' | 'soon'> & {riding?: (Omit<Riding, 'charge'> & {charge?: number}) | null}
export interface Carrier {
  pos: T.Vector3
  up: T.Vector3
  forward: T.Vector3
}

export function createSeat() {
  const key = Symbol('rider')
  const hold = new V(),
    give = new V(),
    knot = new V(),
    u = new V(),
    start = new V(),
    ahead = new V(),
    at = new V()
  let r: SeatedRider | null = null,
    was: Pose['mode'] = 'ground',
    v = 0,
    near = 0
  const bare: BareLine = {
    length: 10,
    at: (a, out) => out.copy(hold).addScaledVector(ahead, a - bare.a),
    rest: (a, out) => bare.at(a, out),
    along: (a, out) => out.copy(ahead),
    a: 5,
    was: new V(),
  }

  function ride(dt: number, p: HungPose, sway: Sway | null, {pos, up, forward}: Carrier): SeatedRider | null {
    const from = was
    was = p.mode
    if (!p.riding) {
      clear(p.vel)
      return null
    }
    const line = sway || bare
    if (r && (r.line !== line || (r.let && !p.riding.leaving))) clear()
    const first = !r
    r ||= {
      line,
      at: 0,
      zip: 0,
      charge: 0,
      hang: 0,
      load: 0,
      flying: from === 'air' && first,
      grip: new V(),
      silk: !!sway,
      let: false,
    }
    if (r.let) return null
    r.charge = damp(r.charge, p.riding.charge || 0, 14, dt)
    hold.copy(pos).addScaledVector(up, 0.0028 * r.charge - HANG)
    const old = r.at
    if (sway) {
      r.at = along(sway, p.riding, hold)
      const s = clamp(r.at, 0, sway.length),
        end = min(r.at, sway.length - r.at),
        on = smoothstep(end, 0, 0.012) * smoothstep(p.riding.blend, 0.4, 0.95)
      sway.rest(s, knot)
      sway.along(s, u)
      at.subVectors(hold, knot)
      at.addScaledVector(u, -at.dot(u))
      if (!p.riding.leaving) start.copy(at)
      else if (at.distanceTo(start) > 0.007) {
        sway.free(at.fromArray(p.vel).multiplyScalar(-0.2), key)
        r.let = true
        p.mode = 'air'
        return null
      }
      at.clampLength(0, min(0.036, 0.45 * Math.max(0, end)))
      if (r.fresh === undefined) {
        r.fresh = 0
        give.set(0, 0, 0)
      }
      give.lerp(at, 1 - exp(-dt * 45))
      r.load = on
      if (on) sway.bear(s, at.copy(give).multiplyScalar(on), key)
      else sway.free(undefined, key)
    } else {
      ahead.copy(forward)
      bare.a += u.subVectors(hold, bare.was).dot(ahead)
      bare.was.copy(hold)
      if (bare.a < 1 || bare.a > 9 || first) bare.a = 5
      r.at = bare.a
      u.copy(ahead)
      if (p.riding.leaving && !first) {
        r.load++
        if (r.load > 1) {
          r.let = true
          p.mode = 'air'
          return null
        }
      }
    }
    const pace = first || !dt ? 0 : clamp((r.at - old) / dt, -0.8, 0.8)
    v = damp(v, pace, 18, dt)
    r.zip = smoothstep(-u.y * sign(v), -0.1, 0.7) * smoothstep(abs(v), 0.2, 0.34)
    r.hang = p.riding.blend
    line.at(clamp(r.at, 0, line.length), r.grip)
    return r
  }
  function feel(dt: number, p: HungPose, sway: Sway | null, {pos}: Pick<Carrier, 'pos'>) {
    const want = sway && p.mode === 'air' && !p.beaten && (p.reach || p.soon) ? sway.reach(pos, pos) : null,
      k = want && want.d < FEEL ? Math.max(p.soon || 0, smoothstep(FEEL - want.d, 0, 0.03)) : 0
    near = damp(near, k, 22, dt)
    if (near < 0.02) return null
    if (k) sway!.at(want!.a, at)
    return {at, k: near}
  }
  function clear(vel?: Point) {
    if (r?.silk && !r.let) (r.line as Sway).free(vel ? at.fromArray(vel).multiplyScalar(-0.15) : undefined, key)
    r = null
    v = 0
  }
  return {ride, feel, clear}
}

export type Seat = ReturnType<typeof createSeat>

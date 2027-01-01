import {travel, wrap, pathZ, strides} from './traffic.ts'
import type {Route} from './traffic.ts'
import type {Place} from '../raiders.ts'

export type SolePose = [
  across: number,
  height: number,
  along: number,
  width: number,
  length: number,
  near: number,
  far: number,
  inner: number,
  outer: number,
]

export interface Footprint {
  lift: number
  along: number
  across: number
  x: number
  z: number
  length: number
  width: number
  centerX: number
  centerZ: number
}

export interface WalkerSample {
  distance: number
  step: number
  cycle: number
  x: number
  z: number
  floor: number
  feet: Footprint[]
}

export interface WalkerShape {
  walker: number
  style: number
  size: number
  route: Route
  poses: SolePose[][]
}

export interface Footfall {
  sign: number
  lane: number
  walker: number
  foot: number
  style: number
  impactTime: number
  x: number
  z: number
  length: number
  width: number
  lift: number
  contactId: string
}

function ease(t: number) {
  const x = Math.max(0, Math.min(t, 1))
  return x * x * (3 - 2 * x)
}

export function sampleWalker(out: WalkerSample, actor: Pick<WalkerShape, 'route' | 'poses' | 'size'>, time: number) {
  const {route, poses, size} = actor
  const distance = (out.distance = travel(route, time))
  const step = (out.step = strides(route, distance))
  const cycle = (out.cycle = step - Math.floor(step))
  const frame = Math.floor(cycle * 100),
    alpha = cycle * 100 - frame
  const current = poses[frame],
    next = poses[(frame + 1) % 100]
  const x = (out.x = route.sign * wrap(distance)),
    z = (out.z = pathZ(route, distance))
  const right = current[0][1] + (next[0][1] - current[0][1]) * alpha
  const left = current[1][1] + (next[1][1] - current[1][1]) * alpha
  const floor = (out.floor = Math.min(right, left))
  for (let k = 0; k < 2; k++) {
    const f = out.feet[k],
      a = current[k],
      b = next[k]
    const near = a[5] + (b[5] - a[5]) * alpha,
      far = a[6] + (b[6] - a[6]) * alpha
    const inner = a[7] + (b[7] - a[7]) * alpha,
      outer = a[8] + (b[8] - a[8]) * alpha
    const phase = (cycle + k * 0.5) % 1
    const flat = ease((phase - 0.045) / 0.065) * (1 - ease((phase - 0.36) / 0.065))
    const along = a[2] + (b[2] - a[2]) * alpha,
      across = a[0] + (b[0] - a[0]) * alpha
    f.lift = ((k ? left : right) - floor) * size
    f.along = (near + far) * 0.5 * (1 - flat) + along * flat
    f.across = (inner + outer) * 0.5 * (1 - flat) + across * flat
    f.x = x + route.sign * f.along * size
    f.z = z - route.sign * f.across * size
    f.length = Math.max(0.023, ((far - near) * (1 - flat) + (a[4] + (b[4] - a[4]) * alpha) * flat) * 0.5 * size)
    f.width = Math.max(0.028, ((outer - inner) * (1 - flat) + (a[3] + (b[3] - a[3]) * alpha) * flat) * 0.5 * size)
    f.centerX = x + route.sign * along * size
    f.centerZ = z - route.sign * across * size
  }
}

export function footfalls(actors: (WalkerShape & WalkerSample)[]) {
  const hazards = actors.filter(a => a.route.lane < 2)
  const sample = {feet: [{}, {}]} as WalkerSample
  const previous = {x: 0, y: 0, z: 0}
  const last = new Map<number, number>()
  let before = NaN
  function resetContacts() {
    before = NaN
    last.clear()
  }
  function advance(time: number, p: Place) {
    const dt = time - before
    const dx = p.x - previous.x,
      dy = p.y - previous.y,
      dz = p.z - previous.z
    const distance = Math.hypot(dx, dy, dz)
    const sweep = dt > 0 && dt <= 0.4 && distance <= Math.min(0.28, 0.02 + dt * 2)
    const count = sweep ? Math.max(1, Math.ceil(dt * 240), Math.ceil(distance / 0.004)) : 1
    let first: Footfall | false = false
    for (const a of hazards) {
      const {route, style, walker} = a
      if (Math.abs(p.z - route.z) > 0.24 + (sweep ? Math.abs(dz) : 0)) continue
      if (Math.abs(a.x - p.x) > 0.74 + (sweep ? Math.abs(dx) + dt * 3 : 0)) continue
      for (let i = 1; i <= count; i++) {
        const u = i / count
        const y = p.y - dy * (1 - u)
        if (y > 0.013 || y < -0.002) continue
        const impactTime = i === count ? time : before + dt * u
        if (i !== count) sampleWalker(sample, a, impactTime)
        const pose = i === count ? a : sample
        for (let foot = 0; foot < 2; foot++) {
          const f = pose.feet[foot]
          if (f.lift > Math.min(0.009, y + 0.0045)) continue
          const x = p.x - dx * (1 - u) - f.x,
            z = p.z - dz * (1 - u) - f.z
          const rx = Math.max(0, Math.abs(x) - f.length + 0.016)
          const rz = Math.max(0, Math.abs(z) - f.width + 0.016)
          if (rx * rx + rz * rz > 0.023 ** 2) continue
          const id = walker * 2 + foot,
            step = Math.floor(pose.step + 0.5 * foot + 0.2)
          if (last.get(id) === step) continue
          last.set(id, step)
          if (!first || impactTime < first.impactTime)
            first = {
              sign: route.sign,
              lane: route.lane,
              walker,
              foot,
              style,
              impactTime,
              x: f.x,
              z: f.z,
              length: f.length,
              width: f.width,
              lift: f.lift,
              contactId: id + ':' + step,
            }
        }
      }
    }
    before = time
    previous.x = p.x
    previous.y = p.y
    previous.z = p.z
    return first
  }
  return {advance, resetContacts}
}

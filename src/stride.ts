import {MathUtils, Vector3} from 'three'
import type {Matrix4} from 'three'
import type {Leg, Surface} from './spider.ts'

const V = Vector3,
  {clamp, lerp, smoothstep, damp} = MathUtils,
  {min, max, sin, PI, hypot, exp} = Math

export const QUICKEST = 0.11,
  LONGEST = 7.4
const SLOWEST = 0.3,
  SHORTEST = 4.8,
  ASIDE = 6,
  REST = 2.4,
  SETTLE = 0.11,
  MOST = 0.27,
  FLOAT = 0.1,
  SLACK = 1.2
const SHARE = [1, 1, 1, 1.08],
  SHIFT = [-0.3, 1.4, -0.3, -0.3],
  WIDE = [0.9, 0.5, 0, 0.2],
  HIGH = [3.6, 3.4, 3.3, 3.1]

export interface Striding {
  dt: number
  pace: Vector3
  matrix: Matrix4
  inverse: Matrix4
  surface: Surface
  ready: number
  push: boolean
  landed: boolean
  sparing: boolean
}
interface Foot {
  home: Vector3
  start: Vector3
  off: Vector3
  half: number
  was: number
  mode: 'held' | 'clock' | 'free' | 'freed'
}

const wrap = (x: number) => x - Math.floor(x)
const ease = (t: number) => t * t * (3 - 2 * t)
const glide = (t: number) => {
  const k = t ** 1.2
  return lerp(k, ease(k), 0.5)
}

export function createStride(legs: Leg[]) {
  const way = new V(0, 0, 1),
    want = new V(),
    goal = new V(),
    local = new V(),
    spot = new V(),
    behind = [0, 0]
  const feet: Foot[] = legs.map(l => ({
    home: l.rest.clone(),
    start: new V(),
    off: new V(),
    half: 0,
    was: 0,
    mode: 'held',
  }))
  let frame = 1 / 60,
    clock = 0,
    cycle = SLOWEST,
    swing = 0.5,
    run = 0,
    grown = 0,
    walking = false,
    known = false,
    taken = 0,
    beat = 0,
    lean = 0

  const phaseOf = (l: Leg) => wrap(clock + l.group * 0.5)
  const standAt = (f: Foot, now: number, out: Vector3) =>
    out.copy(f.home).addScaledVector(way, f.half * (1 - 2 * clamp((now - swing) / (1 - swing), 0, 1)))

  function reset() {
    known = walking = false
    run = grown = beat = lean = 0
    swing = 0.5
    for (const f of feet) f.mode = 'held'
  }
  function lift(l: Leg, f: Foot, time: number) {
    l.from.copy(l.planted)
    l.to.copy(l.ideal)
    l.time = time
    l.step = 0
    f.mode = 'free'
  }
  function release(matrix: Matrix4) {
    walking = false
    legs.forEach((l, i) => {
      const f = feet[i]
      if (f.mode !== 'clock') return
      l.from.copy(f.start).applyMatrix4(matrix)
      l.time = max(l.time, 0.08)
      f.mode = 'freed'
    })
  }

  function step({dt, pace, matrix, inverse, surface, ready, push, landed, sparing}: Striding) {
    if (known && !(dt > 0) && !landed) return
    const e = matrix.elements,
      unit = hypot(e[0], e[1], e[2])
    if (dt > 0) frame = damp(frame, clamp(dt, 1 / 240, 0.06), 6, dt)
    if (!known) legs.forEach((l, i) => (feet[i].mode = l.step < 1 ? 'free' : 'held'))
    known = true

    const speed = hypot(pace.x, pace.z)
    if (landed) {
      walking = false
      for (const f of feet) f.mode = 'held'
    }
    if (walking && (speed < 8 || push)) release(matrix)
    if (speed > 4) {
      local.set(pace.x / speed, 0, pace.z / speed)
      if (walking && way.dot(local) > -0.5) way.lerp(local, 1 - exp(-dt * 30)).normalize()
      else way.copy(local)
    }
    const ahead = smoothstep(way.z, 0.7, 0.97)
    const haste = smoothstep(speed, 50, 180)
    run = damp(run, haste * ahead, haste * ahead > run ? 25 : 10, dt)
    if (speed < 8 && run < 0.02) run = 0

    const reach = lerp(SHORTEST, lerp(ASIDE, LONGEST, run), haste)
    const quickest = max(QUICKEST, min(0.2, frame * 3.7))
    swing = damp(swing, 0.5 + FLOAT * smoothstep(speed * quickest * 0.5, reach, reach * 1.5), 12, dt)
    const stand = 1 - swing
    cycle = clamp(reach / max(speed, 1) / stand, quickest, SLOWEST)

    let began = false
    if (!walking && !push && speed > 14 && dt > 0) {
      walking = began = true
      behind[0] = behind[1] = 0
      for (const l of legs) behind[l.group] -= local.copy(l.planted).applyMatrix4(inverse).sub(l.rest).dot(way)
      clock = behind[0] >= behind[1] ? 0 : 0.5
      grown = 0
    }
    const by = min(dt / cycle, MOST)
    if (walking) {
      clock = wrap(clock + by)
      grown = min(1, grown + by * 1.5)
    } else grown = max(0, grown - dt * 6)
    const stroke = min(reach, speed * cycle * stand) * lerp(0.7, 1, grown)

    behind[0] = behind[1] = 0
    legs.forEach((l, i) => {
      const f = feet[i]
      f.half = (stroke * lerp(1, SHARE[l.row], run)) / 2
      f.home.copy(l.rest)
      if (l.row > 1) f.home.z *= 1 - ready * 0.25
      f.home.x += l.side * WIDE[l.row] * run
      f.home.z += SHIFT[l.row] * run
      if (walking) {
        const now = phaseOf(l)
        if (began) {
          f.mode = 'held'
          l.step = 1
          f.was = now < swing ? 0.999 : now
          f.off
            .copy(l.planted)
            .applyMatrix4(inverse)
            .sub(standAt(f, now < swing ? 1 : now, spot))
          f.off.setY(0).clampLength(0, SLACK)
        }
        if (f.mode === 'held' && now < f.was && now < swing) {
          f.start.copy(standAt(f, 1, spot)).add(f.off)
          f.start.y = local.copy(l.planted).applyMatrix4(inverse).y
          l.time = cycle * swing
          f.mode = 'clock'
          l.step = 0
        }
        f.was = now
        if (f.mode === 'clock') {
          if (now < swing) {
            want.copy(f.home).addScaledVector(way, f.half).applyMatrix4(matrix)
            l.want.copy(want)
            l.bare = surface(want, l.ideal) === false
            l.to.copy(l.ideal)
            l.step = max(now / swing, 0.01)
            goal.copy(l.to).applyMatrix4(inverse)
            l.planted.lerpVectors(f.start, goal, glide(l.step)).applyMatrix4(matrix)
            l.lift = sin(PI * l.step ** 0.9) * lerp(1.8, HIGH[l.row], run)
          } else {
            l.step = 1
            l.lift = 0
            f.mode = 'held'
            f.off.set(0, 0, 0)
            taken++
          }
        }
        if (f.mode === 'held') {
          f.off.multiplyScalar(exp(-dt * 12))
          want.copy(standAt(f, now, spot).add(f.off)).applyMatrix4(matrix)
          l.want.copy(want)
          l.bare = surface(want, l.ideal) === false
          l.planted.copy(l.ideal)
        }
      } else {
        want.copy(f.home).applyMatrix4(matrix)
        if (!sparing || landed || l.want.distanceToSquared(want) > 1e-14) {
          l.want.copy(want)
          l.bare = surface(want, l.ideal) === false
        }
        if (landed) {
          l.planted.copy(l.ideal)
          l.step = 1
        }
      }
      l.far = l.ideal.distanceTo(l.planted) / unit
      if (l.step >= 1) behind[l.group] = max(behind[l.group], l.far)
    })

    if (!push && dt > 0 && !walking) {
      if (!legs.some(l => l.step < 1)) {
        const next = behind[0] >= behind[1] ? 0 : 1
        if (behind[next] > REST)
          legs.forEach((l, i) => {
            if (l.group === next && l.far > REST * 0.4) lift(l, feet[i], SETTLE)
          })
      }
      legs.forEach((l, i) => {
        if (l.step >= 1 && ((l.stuck && l.far > 0.6) || l.far > 8.5)) lift(l, feet[i], 0.08)
      })
    }

    legs.forEach((l, i) => {
      const f = feet[i]
      if (f.mode === 'free' || f.mode === 'freed') {
        const freed = f.mode === 'freed'
        l.step = min(1, l.step + min(dt / l.time, 0.5))
        if (!freed && l.ideal.distanceTo(l.to) < 5 * unit) l.to.copy(l.ideal)
        l.planted.lerpVectors(l.from, l.to, freed ? glide(l.step) : ease(l.step))
        l.lift = l.step < 1 ? sin(PI * (freed ? l.step ** 0.9 : l.step)) * lerp(freed ? 1.8 : 1.7, HIGH[l.row], run) : 0
        if (l.step >= 1) {
          f.mode = 'held'
          taken++
        }
      } else if (f.mode === 'held') l.lift = 0
      l.foot.copy(l.planted).applyMatrix4(inverse)
      l.foot.y += l.lift || 0
    })
    const arc = walking ? sin(PI * wrap(clock * 2)) * run : 0
    beat = damp(beat, arc, 40, dt)
    lean = damp(lean, (clock < 0.5 ? 1 : -1) * arc, 30, dt)
  }

  function stretch(l: Leg) {
    if (!grown) return 0
    const away = hypot(l.foot.x - l.hip.x, l.foot.z - l.hip.z),
      long = l.bone[0] + l.bone[1] + 0.43 * l.bone[2]
    return 0.6 * grown * smoothstep(away, long - 0.4, long + 1.2)
  }

  return {
    step,
    reset,
    stretch,
    taken() {
      const n = taken
      taken = 0
      return n
    },
    get beat() {
      return beat
    },
    get lean() {
      return lean
    },
  }
}

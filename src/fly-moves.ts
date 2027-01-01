import * as T from 'three'
import {JOINTS, HEAD, ROSTRUM, HAUSTELLUM, ABDOMEN, LEGS, WINGS, BEAT, BODY, UNIT, FLOOR} from './bottle.ts'
import type {PreyShape} from './bottle.ts'
import type {Fly} from './flies.ts'
import type {Triple} from './light.ts'

const V = T.Vector3,
  {smoothstep, clamp, lerp} = T.MathUtils,
  TAU = Math.PI * 2,
  ease = (x: number) => x * x * (3 - 2 * x)
export const STAND = 0,
  FRONT = 1,
  HIND = 2,
  FEED = 3,
  WALK = 4,
  SPELL = 2.7
export type Act = typeof STAND | typeof FRONT | typeof HIND | typeof FEED | typeof WALK
export const dice = (f: Pick<Fly, 'index'>, n: number, k = 0) => {
  const s = Math.sin((f.index + 1) * 127.1 + n * 311.7 + k * 74.7) * 43758.5453
  return s - Math.floor(s)
}
export function doing(f: Pick<Fly, 'index' | 'phase'>, time: number): {n: number; t: number; act: Act} {
  const u = time / SPELL + f.phase * 0.7,
    n = Math.floor(u),
    x = dice(f, n)
  return {n, t: (u - n) * SPELL, act: x < 0.4 ? FRONT : x < 0.57 ? HIND : x < 0.73 ? FEED : x < 0.9 ? WALK : STAND}
}

const STANCE: [x: number, z: number][] = [
  [1.32, 2.7],
  [2.9, 0.22],
  [2.15, -3.5],
]
const REACH: Triple[] = [
    [1.55, -2.5, 3],
    [3.05, -2.55, 0.35],
    [2.25, -2.75, -2.9],
  ],
  REACHED: Triple[] = [
    [1.05, -1.95, 2.15],
    [1.85, -1.95, 0.28],
    [1.6, -1.95, -2.05],
  ]
const TUCK: Triple[] = [
    [0.4, -2.05, 0.95],
    [1.05, -2.05, -1.75],
    [0.85, -2.1, -3.9],
  ],
  TUCKED: Triple[] = [
    [0.55, -1.55, 1.95],
    [1.1, -1.6, -0.5],
    [0.95, -1.65, -2.6],
  ]
const CURL: Triple[] = [
    [0.12, -1.75, 1.35],
    [0.1, -1.95, 0.2],
    [0.12, -1.8, -1.1],
  ],
  CURLED: Triple[] = [
    [0.8, -1.55, 1.95],
    [1.15, -1.75, 0.1],
    [0.85, -1.6, -1.9],
  ]
const TRIPOD = [0, 1, 1, 0, 0, 1]
const SWING = 0.05,
  LIFT = 0.42,
  AWRY = 0.34

export interface Foot {
  at: T.Vector3
  old: T.Vector3
  up: T.Vector3
  rest: T.Vector3
  was: T.Vector3
  from?: T.Vector3
  t: number
  down: number
  held: boolean
  lead?: number
  out?: number
  flight?: number
}
export const start = () => ({
  feet: Array.from({length: 6}, (): Foot => ({
    at: new V(),
    old: new V(),
    up: new V(0, 1, 0),
    t: 1,
    down: 0,
    held: false,
    rest: new V(),
    was: new V(),
  })),
  front: 0,
  wipe: 0,
  side: 1,
  hind: 0,
  combR: 0,
  combL: 0,
  feed: 0,
  sip: 0,
  wary: 0,
  dead: 0,
  fly: 0,
  reach: 0,
  lift: 0,
  sink: 0,
  sinking: 0,
  nod: 0,
  nodding: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  fresh: true,
})
export type Motion = ReturnType<typeof start>
type Eased = Exclude<keyof Motion, 'feet' | 'fresh'>
export type Ground = (point: T.Vector3, up: T.Vector3, unit: number) => void
type Pose =
  'g' | 'up' | 'home' | 'step' | 'moves' | 'alive' | 'trip' | 'time' | 'held' | 'sat' | 'alarm' | 'spread' | 'pop'
export type Posed = Pick<Fly, 'index' | 'phase' | Pose> & Partial<Pick<Fly, 'flight'>>
interface Stride extends Pick<Motion, 'front' | 'wipe' | 'hind' | 'dead'> {
  flying: boolean
  fresh: boolean
  unit: number
  rub: number
  comb: number
  left: number
}

export function createMoves(ground: Ground) {
  const B = new T.Matrix4(),
    M = new T.Matrix4(),
    N = new T.Matrix4(),
    q = new T.Quaternion(),
    back = new T.Quaternion(),
    e = new T.Euler(0, 0, 0, 'YXZ'),
    one = new V(1, 1, 1),
    at = new V()
  const hip = new V(),
    toe = new V(),
    knee = new V(),
    pole = new V(),
    other = new V(),
    way = new V(),
    ankle = new V(),
    joint = new V(),
    mid = new V(),
    u = new V(),
    v = new V(),
    x = new V(),
    y = new V(),
    z = new V(),
    up = new V(),
    plan = new V()
  function put(out: Float32Array, n: number, from: T.Vector3, to: T.Vector3, over: T.Vector3) {
    z.subVectors(to, from).normalize()
    x.crossVectors(over, z)
    if (x.lengthSq() < 1e-8) x.set(1, 0, 0)
    x.normalize()
    y.crossVectors(z, x)
    out.set([x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, from.x, from.y, from.z, 1], n * 16)
  }
  function bend(p: T.Vector3, q: T.Vector3, a: number, b: number, side: T.Vector3, to: T.Vector3) {
    u.subVectors(q, p)
    const d = clamp(u.length(), Math.abs(a - b) + 0.02, a + b - 0.002)
    u.normalize()
    v.copy(side).addScaledVector(u, -side.dot(u)).normalize()
    const along = (a * a - b * b + d * d) / (2 * d)
    return to
      .copy(p)
      .addScaledVector(u, along)
      .addScaledVector(v, Math.sqrt(Math.max(0, a * a - along * along)))
  }
  const DOWN = new V(0, -1, 0)
  function leg(out: Float32Array, k: number, over: T.Vector3) {
    const [a, b, c, d] = JOINTS.legs[k >> 1].bone,
      n = LEGS + k * 4,
      foot = c + d,
      far = a + b - 0.01
    u.subVectors(ankle, hip)
    const long = u.length()
    if (long > far) ankle.copy(hip).addScaledVector(u, far / long)
    u.subVectors(toe, ankle)
    const left = u.length()
    if (left > foot * 0.998) toe.copy(ankle).addScaledVector(u, (foot * 0.998) / left)
    bend(hip, ankle, a, b, knee, joint)
    bend(ankle, toe, c, d, over, mid)
    put(out, n, hip, joint, knee)
    put(out, n + 1, joint, ankle, knee)
    put(out, n + 2, ankle, mid, knee)
    put(out, n + 3, mid, toe, v.set(0, 1, 0).addScaledVector(knee, 0.2))
  }
  const mix = (k: number, goal: T.Vector3, foot: T.Vector3, w: number) => {
    const {bone} = JOINTS.legs[k >> 1]
    toe.lerp(goal, w)
    ankle.lerp(goal.addScaledVector(foot, -(bone[2] + bone[3]) * 0.97), w)
  }

  function pose(f: Posed, dt: number, time: number, model: PreyShape, out: Float32Array, open: number) {
    const s = f.moves,
      {g} = f,
      flying = f.alive && f.trip < 1,
      unit = UNIT * f.pop || UNIT,
      go = (k: Eased, to: number, rate: number) => {
        s[k] += (to - s[k]) * (1 - Math.exp(-dt * rate))
      }
    const {act, n, t} = doing(f, time),
      left = flying ? (1 - f.trip) * f.time : 0,
      calm = f.alive && !flying && f.alarm < 0.15 && f.sat > 0.5,
      on = (a: Act) => (calm && act === a ? 1 : 0),
      rub = TAU * 6.5 * time + f.phase,
      comb = TAU * 4.2 * time
    const fresh = s.fresh || dt > 0.3
    s.fresh = false
    go('front', on(FRONT), 13)
    go('wipe', on(FRONT) && t > 0.85 && t < 1.8 ? 1 : 0, 19)
    if (s.wipe < 0.03) s.side = dice(f, n, 5) < 0.5 ? -1 : 1
    go('hind', on(HIND), 9)
    go('combR', on(HIND) && t > 0.8 && t < 1.45 ? 1 : 0, 15)
    go('combL', on(HIND) && t > 1.45 && t < 2.1 ? 1 : 0, 15)
    go('feed', on(FEED), 10)
    go('sip', on(FEED) && t > 0.25 && (t < 1.35 || t > 1.62) && t < SPELL - 0.2 ? 1 : 0, 15)
    go('wary', f.alive && !flying ? smoothstep(f.alarm, 0.12, 0.8) : 0, 16)
    go('fly', flying ? 1 : 0, 18)
    go('reach', flying && left < 0.15 ? 1 : 0, 24)
    go('dead', f.alive ? 0 : 1, 22)
    go('lift', calm && act === STAND && t < 0.2 ? 0.4 : 0, 30)
    for (let i = 0, k = Math.max(1, Math.ceil(dt * 240)), h = dt / k; i < k && k < 90; i++) {
      s.sinking += (-2100 * s.sink - 40 * s.sinking) * h
      s.sink += s.sinking * h
      s.nodding += (-1500 * s.nod - 34 * s.nodding) * h
      s.nod += s.nodding * h
    }
    if (fresh) s.sink = s.sinking = s.nod = s.nodding = 0
    const {front, wipe, hind, feed, sip, wary, dead} = s,
      sit = (1 - s.fly) * (1 - dead)

    if (model.jointed) {
      at.set(
        0,
        sit * (s.sink - 0.24 - 0.26 * feed - 0.3 * wary + 0.1 * hind + 0.012 * Math.sin(time * 5.1 + f.phase)),
        sit * (-0.16 * front + 0.2 * hind + 0.1 * feed),
      )
      e.set(
        sit * (s.nod + 0.2 * feed + 0.37 * hind - 0.05 * front + 0.05 * wary + 0.012 * front * Math.sin(rub)),
        0,
        sit * 0.03 * (s.combR - s.combL),
      )
    } else {
      at.set(0, sit * s.sink, 0)
      e.set(0, 0, 0)
    }
    B.compose(at, q.setFromEuler(e), one)
    B.toArray(out, BODY * 16)

    const look = Math.floor(time / 0.42 + f.phase * 5),
      idle = (k: number) => dice(f, look, k + 20) - 0.5,
      still = calm && act !== FEED ? 1 - front : 0
    go('yaw', still * idle(0) * 0.5 + front * (1 - wipe) * 0.05 * Math.sin(comb * 0.5), 34)
    go(
      'pitch',
      still * idle(1) * 0.2 +
        front * 0.14 +
        wipe * 0.2 +
        feed * 0.34 +
        s.fly * 0.2 +
        dead * 0.35 -
        hind * 0.22 -
        wary * 0.1,
      28,
    )
    go('roll', still * idle(2) * 0.28 + wipe * s.side * 1.2, 30)
    N.compose(at.copy(JOINTS.neck), q.setFromEuler(e.set(s.pitch, s.yaw, s.roll)), one)
    N.premultiply(B)
    if (model.jointed) {
      N.toArray(out, HEAD * 16)
      const pump = sip * Math.sin(TAU * 5 * time),
        k = ease(clamp(sip, 0, 1))
      back.setFromRotationMatrix(N).invert()
      hip.copy(JOINTS.mouth).applyMatrix4(N)
      const drop = clamp(hip.y - FLOOR - 0.03, 0.3, 1.18),
        a = JOINTS.snout,
        b = 0.71,
        inner = Math.acos(clamp((a * a + drop * drop - b * b) / (2 * a * drop), -1, 1)),
        outer = Math.acos(clamp((b * b + drop * drop - a * a) / (2 * b * drop), -1, 1))
      other.copy(DOWN).applyQuaternion(back)
      const down = Math.atan2(-other.y, other.z),
        first = lerp(2.86, down + inner, k),
        second = lerp(0.06, down - outer, k) + 0.03 * pump
      M.compose(JOINTS.mouth, q.setFromAxisAngle(x.set(1, 0, 0), first), one)
      M.premultiply(N).toArray(out, ROSTRUM * 16)
      at.set(0, -Math.sin(first), Math.cos(first)).multiplyScalar(a).add(JOINTS.mouth)
      M.compose(
        at,
        q.setFromAxisAngle(x.set(1, 0, 0), second),
        y.set(1 + 0.22 * k + 0.1 * pump, 1 + 0.22 * k + 0.1 * pump, 1),
      )
      M.premultiply(N).toArray(out, HAUSTELLUM * 16)
      const breath = 1 + 0.012 * Math.sin(time * 7 + f.phase) + 0.022 * sip * Math.sin(TAU * 2.2 * time)
      M.compose(
        JOINTS.waist,
        q.setFromEuler(e.set(-0.05 + 0.07 * s.fly - 0.16 * hind - 0.3 * dead + s.nod * 0.8, 0, 0)),
        y.set(1, 1 + (breath - 1) * 1.5, breath),
      )
      M.premultiply(B).toArray(out, ABDOMEN * 16)
      legs(f, s, dt, time, out, {flying, fresh, unit, rub, comb, left, front, wipe, hind, dead})
    } else
      [0, 1].forEach(k => {
        const m = k ? -1 : 1,
          h = model.hips[k]
        if (!h) return
        M.compose(
          at.set(h.x, h.y, h.z),
          q.setFromEuler(
            e.set(-front * (0.42 + 0.13 * Math.sin(rub + k * Math.PI)) + 0.5 * s.fly, -m * front * 0.33, 0),
          ),
          one,
        )
        M.premultiply(B).toArray(out, (LEGS + k * 4) * 16)
      })

    const wide = clamp((f.spread - 0.3) / 0.7, 0, 1),
      rest = 1 - f.spread,
      turn = time * 1257 + f.phase
    for (let k = 0; k < 2; k++) {
      const m = k ? -1 : 1,
        own = k ? s.combL : s.combR,
        raise = s.lift + hind * 0.2 + own * (0.16 + 0.07 * Math.sin(comb)) + wary * 0.12
      e.set(
        -0.12 * rest + wide * Math.cos(turn) * 0.5,
        m * (1.12 * rest + 0.12 * f.spread - raise * 0.55),
        m * (0.1 * rest + raise * 0.5 + f.spread * 0.25 + wide * Math.sin(turn) * 0.95),
      )
      M.compose(at.copy(JOINTS.wing).setX(JOINTS.wing.x * m), q.setFromEuler(e), one)
      M.premultiply(B).toArray(out, (WINGS + k) * 16)
    }
    out.set([wide * smoothstep(open, 0.25, 1.5), turn, Math.min(open, TAU), wide], BEAT * 16)
  }

  function legs(
    f: Posed,
    s: Motion,
    dt: number,
    time: number,
    out: Float32Array,
    {flying, fresh, unit, rub, comb, left, front, wipe, hind, dead}: Stride,
  ) {
    const {g} = f,
      {feet} = s
    back.copy(g.quaternion).invert()
    up.set(0, 1, 0).applyQuaternion(g.quaternion)
    const local = (p: T.Vector3, to: T.Vector3) => to.copy(p).sub(g.position).applyQuaternion(back).divideScalar(unit),
      world = (p: T.Vector3, to: T.Vector3) =>
        to.copy(p).multiplyScalar(unit).applyQuaternion(g.quaternion).add(g.position)
    let step = -1,
      worst = AWRY
    const busy = [false, false]
    let landed = 0
    feet.forEach((o, k) => {
      const m = k & 1 ? -1 : 1,
        [sx, sz] = STANCE[k >> 1]
      o.rest.set(sx * m, FLOOR + 0.03, sz)
      world(o.rest, plan)
      if (o.held && !fresh) o.lead = clamp(0.06 / Math.max(dt, 0.004), 0, 6)
      else o.lead = 0
      other
        .subVectors(plan, o.was)
        .multiplyScalar(o.lead)
        .clampLength(0, unit * 0.75)
      o.was.copy(plan)
      o.rest.copy(plan).add(other)
      o.out = plan.distanceTo(o.at) / unit
      if (o.t < 1) busy[TRIPOD[k]] = true
    })
    if (!flying && !dead)
      feet.forEach((o, k) => {
        if (o.held && o.t >= 1 && o.out! > worst && !busy[0] && !busy[1]) {
          worst = o.out!
          step = TRIPOD[k]
        }
      })
    const surface = (p: T.Vector3) => {
      p.addScaledVector(up, -unit * 0.03)
      ground(p, up, unit)
      return p.addScaledVector(up, unit * 0.03)
    }
    feet.forEach((o, k) => {
      const pair = k >> 1,
        m = k & 1 ? -1 : 1,
        cleans = pair === 0 ? front : pair === 2 ? hind : 0
      hip.copy(JOINTS.legs[pair].hip)
      hip.x *= m
      hip.applyMatrix4(B)
      const kick = dead * Math.exp(-3 * Math.max(0, 1.7 - f.held)) * Math.sin(time * 58 + k * 2.4) * 0.4,
        r = ease(clamp(s.reach, 0, 1))
      toe.fromArray(TUCK[pair]).lerp(way.fromArray(REACH[pair]), r).lerp(way.fromArray(CURL[pair]), dead)
      toe.x *= m
      toe.y += kick
      toe.z += kick * 0.6
      toe.applyMatrix4(B)
      ankle.fromArray(TUCKED[pair]).lerp(way.fromArray(REACHED[pair]), r).lerp(way.fromArray(CURLED[pair]), dead)
      ankle.x *= m
      ankle.y += kick * 0.6
      ankle.applyMatrix4(B)
      if (o.held) {
        const far = local(o.at, plan).distanceTo(hip),
          [a, b, c, d] = JOINTS.legs[pair].bone
        if (!f.alive || (flying && o.flight !== f.flight && (f.trip * f.time > 0.06 || far > (a + b + c + d) * 0.9))) {
          o.held = false
          o.old.copy(plan)
        }
      } else if (f.alive && (!flying || (f.trip > 0.7 && left < 0.2 && s.reach > 0.5))) {
        world(toe, plan)
        const high = other.copy(plan).sub(f.home).sub(f.step).dot(f.up) / unit - FLOOR
        if (!flying || high < 0.06) {
          if (!flying) plan.copy(o.rest)
          o.old.copy(toe)
          o.at.copy(surface(plan))
          o.held = true
          o.flight = f.flight
          o.t = 1
          if (!landed++ && !feet.some(p => p !== o && p.held)) {
            s.sinking = -15
            s.nodding = 3.2
          }
        }
      }
      o.down = clamp(o.down + (o.held ? dt / 0.045 : -dt / 0.075), 0, 1)
      if (fresh || (o.held && o.out! > 4.5)) {
        if (o.held) {
          o.at.copy(surface(plan.copy(o.rest)))
          o.t = 1
          o.down = 1
        } else o.down = 0
      } else if (o.held && cleans > 0.96) {
        o.at.copy(surface(plan.copy(o.rest)))
        o.t = 1
      } else if (o.held && step === TRIPOD[k] && o.out! > 0.1) {
        o.from ||= new V()
        o.from.copy(o.at)
        o.at.copy(surface(plan.copy(o.rest)))
        o.t = 0
      }
      if (o.t < 1) o.t = Math.min(1, o.t + dt / SWING)
      if (o.down > 0) {
        if (o.held) {
          plan.copy(o.at)
          if (o.t < 1) {
            const w = ease(o.t)
            plan.lerpVectors(o.from!, o.at, w).addScaledVector(up, Math.sin(Math.PI * w) * LIFT * unit)
          }
          local(plan, way)
        } else way.copy(o.old)
        other
          .set(way.x - hip.x, 0, way.z - hip.z)
          .normalize()
          .multiplyScalar(0.91)
          .setY(-0.41)
        mix(k, way, other, ease(o.down))
      }
      knee
        .set(m * 0.75, 0.6, pair === 0 ? 0.35 : 0)
        .lerp(pole.set(m * 0.4, 1, pair === 0 ? 0.15 : pair === 2 ? -0.12 : 0), ease(o.down))
      if (pair === 0) knee.lerp(pole.set(m, 0.55, -0.1), Math.max(front, 0) * 0.8).normalize()
      let bow = DOWN
      if (cleans > 0.004) {
        const c = ease(clamp(cleans, 0, 1)),
          turn = rub + (m < 0 ? Math.PI : 0)
        if (pair === 0) {
          way.set(-0.1 * m, -1.12 + 0.1 * Math.cos(turn), 3.42 + 0.27 * Math.sin(turn)).applyMatrix4(B)
          other
            .set(-0.38 * m, 0.1 + 0.1 * Math.cos(turn), 0.92)
            .normalize()
            .transformDirection(B)
          mix(k, way, other, c)
          if (wipe > 0.004) {
            const p = comb + (m < 0 ? 0.5 : 0),
              down = 0.5 - 0.5 * Math.cos(p),
              away = 0.16 * Math.max(0, -Math.sin(p)),
              a = lerp(1.35, -0.25, down),
              w = ease(clamp(wipe, 0, 1))
            way
              .set((0.36 - 0.1 * down) * m, Math.sin(a) * (0.98 + away), 0.42 + Math.cos(a) * (0.72 + away))
              .add(JOINTS.neck)
              .applyMatrix4(B)
            other
              .set(-0.28 * m, lerp(0.62, 0.86, down), lerp(-0.62, -0.42, down))
              .normalize()
              .transformDirection(B)
            mix(k, way, other, w)
          }
        } else {
          const own = m > 0 ? s.combR : s.combL
          way.set(-0.08 * m, -1.62 + 0.1 * Math.cos(turn), -4.25 + 0.3 * Math.sin(turn)).applyMatrix4(B)
          other
            .set(-0.36 * m, 0.08 + 0.1 * Math.cos(turn), -0.92)
            .normalize()
            .transformDirection(B)
          mix(k, way, other, c)
          if (own > 0.004) {
            const p = comb,
              back = 0.5 - 0.5 * Math.cos(p),
              off = 0.2 * Math.max(0, -Math.sin(p))
            way.set((0.3 - 0.1 * back) * m, 0.8 + off - 0.48 * back, -1.75 - 1.9 * back).applyMatrix4(B)
            other
              .set(-0.84 * m, 0.04 - 0.12 * back, -0.42)
              .normalize()
              .transformDirection(B)
            mix(k, way, other, ease(clamp(own, 0, 1)))
          }
        }
      }
      leg(out, k, bow)
    })
  }
  return pose
}

export type Moves = ReturnType<typeof createMoves>

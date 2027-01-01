import * as T from 'three'
import {createPlayer, EDGE} from '../player.ts'
import {posture} from './track.ts'
import {NEAR} from './fight.ts'
import type {MeshBVH} from 'three-mesh-bvh'
import type {PlayerEvents} from '../player.ts'
import type {Look} from './rivals.ts'
import type {Point, Turn} from './track.ts'

export interface Foe {
  id: number
  pos: T.Vector3
  vel: T.Vector3
  safe?: boolean
  leaping?: boolean
}
export interface BrawlerSetup {
  bvh: MeshBVH
  pose: {at: Point; q: Turn; vel?: Point}
  skill?: number
  random?: () => number
}
type Tactic = 'stalk' | 'crouch' | 'leap'

const V = T.Vector3,
  {clamp, lerp} = T.MathUtils,
  {abs, hypot, atan2, sin, cos, max, min, PI} = Math,
  UP = new V(0, 1, 0)
export const REACH = NEAR,
  RANGE = [0.04, 0.09]
const RIM = 0.05,
  SLOW = 0.5,
  LIP = 0.022,
  DAZE = 0.5,
  STUCK = 2,
  FAR = 0.105
const mute: Partial<PlayerEvents> = new Proxy({}, {get: () => () => {}}),
  sound = (v: T.Vector3) => Number.isFinite(v.x + v.y + v.z)

export function createBrawler({bvh, pose, skill = 0.5, random = Math.random}: BrawlerSetup) {
  skill = clamp(skill, 0, 1)
  const p = createPlayer(bvh, mute),
    {pos} = p,
    input = new T.Vector2(),
    d = new V(),
    to = new V(),
    spot = new V(),
    was = new V(),
    good = new V(),
    a = new V(),
    b = new V(),
    c = new V(),
    m = new T.Matrix4(),
    want = new T.Quaternion(),
    shown = new T.Quaternion(),
    speed = new V()
  const some = (from: number, to: number) => from + (to - from) * random(),
    sharp = (dull: number, keen: number) => lerp(dull, keen, skill),
    aimed = (dull: number, keen: number) => lerp(dull, keen, skill ** 0.6)
  let state: Tactic = 'stalk',
    foe: Foe | null = null,
    rest = some(0.3, 0.7),
    side = random() < 0.5 ? -1 : 1,
    burst = some(0.4, 0.9),
    pause = 0,
    stay = 0,
    daze = 0,
    knocked = false,
    gone = false
  let crouch = 0,
    lock = 0
  const error = new V()
  let lead = 1,
    again = 0,
    blind = false,
    struck = false,
    best = 9,
    stale = 0,
    detour = 0,
    bend = 0,
    tries = 0,
    range = 0.07,
    ring = 0.08,
    yaw = 0,
    glance = false,
    blocked = 0,
    still = 0

  pos.fromArray(pose.at)
  shown.fromArray(pose.q).normalize()
  p.up.set(0, 1, 0).applyQuaternion(shown)
  p.forward.set(0, 0, 1).applyQuaternion(shown)
  p.orientation.copy(shown)
  p.launch.copy(pos)
  p.loose = 9
  good.copy(pos)
  if (pos.y > -0.02 && p.up.y > 0.5) p.safe.copy(pos)
  if (p.closest(pos, a).distanceTo(pos) > 0.0085) {
    p.mode = 'air'
    p.flight = 0.2
    if (pose.vel) p.vel.fromArray(pose.vel).clampLength(0, 1)
  }

  const inside = (v: T.Vector3, rim: number) => {
    v.x = clamp(v.x, rim - EDGE[0], EDGE[0] - rim)
    v.z = clamp(v.z, rim - EDGE[1], EDGE[1] - rim)
    return v
  }
  function walk(x: number, z: number, pace: number) {
    const l = hypot(x, z) || 1
    x /= l
    z /= l
    if (pos.y < -0.003) {
      const wide = EDGE[0] - abs(pos.x) < EDGE[1] - abs(pos.z)
      x = wide ? -Math.sign(pos.x) : 0
      z = wide ? 0 : -Math.sign(pos.z) || 1
      pace = 1
    } else {
      const ox = abs(pos.x) - EDGE[0] + RIM,
        oz = abs(pos.z) - EDGE[1] + RIM,
        sx = Math.sign(pos.x),
        sz = Math.sign(pos.z)
      if (ox > 0 && x * sx > -0.3) {
        x = -sx * min(0.6, 0.2 + ox * 20)
        side = random() < 0.1 ? -side : side
      }
      if (oz > 0 && z * sz > -0.3) {
        z = -sz * min(0.6, 0.2 + oz * 20)
        side = random() < 0.1 ? -side : side
      }
    }
    yaw = atan2(-x, -z)
    input.set(0, pace)
  }
  const ready = () => {
    rest = max(0.05, some(1.2, sharp(2.5, 1.7)))
    ring = some(0.065, 0.1)
    range = some(0.055, RANGE[1])
    best = 9
    stale = 0
  }
  function guess(left: number) {
    if (foe!.leaping) return
    spot
      .copy(foe!.vel)
      .clampLength(0, 0.3)
      .multiplyScalar(lead * (left + 0.05 + clamp(p.flight || 0.1, 0.06, 0.16) / SLOW))
      .add(foe!.pos)
      .add(error)
    a.subVectors(spot, pos)
    const l = hypot(a.x, a.z),
      k = l > FAR ? FAR / l : 1
    spot.x = pos.x + a.x * k
    spot.z = pos.z + a.z * k
    inside(spot, LIP)
  }
  function begin(feel: boolean) {
    p.press()
    if (!p.charging) return
    if (!feel) spot.copy(foe!.pos)
    state = 'crouch'
    crouch = some(sharp(0.5, 0.35), sharp(0.7, 0.5))
    lock = aimed(0.2, 0.06)
    blind = feel
    again = 0
    lead = some(aimed(0.1, 0.9), aimed(1.05, 1.1))
    const turn = random() * 2 * PI,
      off = random() * aimed(0.015, 0.003)
    error.set(cos(turn) * off, 0, sin(turn) * off)
  }
  const kept = {leap: new V(), lift: new V(), aim: new V(), flight: 0}
  function take(at: T.Vector3) {
    p.plan(input, atan2(pos.x - at.x, pos.z - at.z), at)
    if (p.prey) {
      for (const k of ['leap', 'lift', 'aim'] as const) kept[k].copy(p[k])
      kept.flight = p.flight
    } else if (state === 'crouch') {
      for (const k of ['leap', 'lift', 'aim'] as const) p[k].copy(kept[k])
      p.flight = kept.flight
      p.prey = true
    }
    return p.prey
  }
  const drop = (wait: number) => {
    p.calm()
    state = 'stalk'
    rest = max(rest, wait)
  }

  function decide(dt: number): void {
    input.set(0, 0)
    glance = false
    rest -= dt
    if (p.leaping || p.mode !== 'ground' || p.climb) {
      if (p.climb) {
        input.set(0, 1)
        if (rest < 0 && detour <= 0) stale += dt
      }
      return
    }
    if (state === 'leap') {
      state = 'stalk'
      ready()
      stay = some(0.12, 0.3)
    }
    if (daze > 0) {
      daze -= dt
      return
    }
    if (stay > 0) {
      stay -= dt
      return
    }
    if (!foe) {
      if (state === 'crouch') drop(0.3)
      if (pos.y < -0.003 || p.up.y < 0.5) walk(sin(bend), cos(bend), 1)
      return
    }
    d.subVectors(foe.pos, pos)
    const far = hypot(d.x, d.z),
      apart = d.length()
    if (state === 'crouch') {
      crouch -= dt
      again -= dt
      if (!blind && (apart > 0.16 || apart < 0.02)) return drop(0.25)
      if (again <= 0 && (crouch > lock || p.ready < 0.02)) {
        again = 0.05
        if (!blind) {
          guess(crouch)
          take(spot)
        }
      }
      if (crouch <= 0) {
        if (blind || p.prey) {
          struck = false
          state = 'leap'
          p.release()
        } else {
          drop(0.2)
          stale += 0.5
        }
      }
      return
    }
    if (pos.y < -0.003) return walk(0, 0, 1)
    if (detour > 0) {
      detour -= dt
      const s = sin(bend),
        k = cos(bend)
      return walk(d.x * k + d.z * s, d.z * k - d.x * s, 1)
    }
    if (rest > 0) {
      glance = apart < 0.25
      burst -= dt
      if (burst < -pause) {
        burst = some(0.3, 0.9)
        pause = some(0.15, 0.5)
        if (random() < 0.3) side = -side
      }
      const off = clamp((far - ring) / 0.03, -1.4, 1.4)
      if (p.push > 0.25) {
        side = -side
        p.push = 0
      }
      if (burst > 0 || far < 0.045) {
        const x = d.x / (far || 1),
          z = d.z / (far || 1)
        walk(x * off - z * side, z * off + x * side, far > 0.2 ? 0.9 : far < 0.045 ? 0.75 : 0.42)
      }
      return
    }
    stale += dt
    if (apart < best - 0.012) {
      best = apart
      stale = 0
    }
    if (stale > STUCK) {
      stale = 0
      best = 9
      tries++
      side = -side
      bend = side * some(0.8, 2.2)
      detour = some(0.7, 1.4) * (1 + 0.4 * min(tries, 4))
      if (tries % 3 === 0 && p.up.y > 0.5) {
        const s = sin(bend),
          k = cos(bend)
        input.set(0, 1)
        yaw = atan2(-(d.x * k + d.z * s), -(d.z * k - d.x * s))
        p.charge = 0.4
        p.plan(input, yaw, null)
        input.set(0, 0)
        if (abs(p.aim.x) < EDGE[0] - RIM && abs(p.aim.z) < EDGE[1] - RIM && p.aim.y > -0.001) begin(true)
      }
      return
    }
    again -= dt
    if (apart < range && apart > RANGE[0] && !foe.leaping) {
      glance = true
      if (again <= 0) {
        again = 0.12
        if (take(inside(spot.copy(foe.pos), LIP))) {
          tries = 0
          return begin(false)
        }
        blocked = 0.5
      }
      blocked -= dt
      if (blocked > 0) {
        if (p.push > 0.25) {
          side = -side
          p.push = 0
        }
        return walk(d.x * 0.35 - d.z * side, d.z * 0.35 + d.x * side, 0.62)
      }
    }
    if (apart < RANGE[0] + 0.004) {
      glance = true
      return walk(-d.x, -d.z, 0.7)
    }
    burst -= dt
    if (burst < -pause) {
      burst = some(0.4, 1)
      pause = some(sharp(0.15, 0.04), sharp(0.35, 0.14))
    }
    if (burst < 0) {
      glance = apart < 0.25
      return
    }
    inside(to.copy(foe.pos), RIM)
    walk(to.x - pos.x, to.z - pos.z, apart < 0.12 ? 0.62 : 1)
  }
  function look(dt: number) {
    if (p.thrown || p.roll) return shown.copy(p.orientation)
    want.copy(p.orientation)
    const calm = p.mode === 'ground' && !p.climb && p.up.y > 0.5
    if (glance && foe && calm && state !== 'crouch') {
      b.copy(p.up)
      a.subVectors(foe.pos, pos).addScaledVector(b, -a.dot(b))
      if (a.lengthSq() > 1e-6) {
        a.normalize()
        c.crossVectors(b, a)
        want.setFromRotationMatrix(m.makeBasis(c, b, a))
        if (p.vel.lengthSq() < 1e-6) p.forward.lerp(a, 1 - Math.exp(-dt * 9)).normalize()
      }
    }
    shown.slerp(want, 1 - Math.exp(-dt * (p.mode !== 'ground' ? 40 : p.climb ? 25 : 11))).normalize()
  }
  function touch(foes: Iterable<Foe>) {
    a.subVectors(pos, was)
    const l = a.lengthSq()
    let hit: Foe | null = null,
      near = REACH
    for (const f of foes)
      if (!f.safe && sound(f.pos)) {
        const k = l ? clamp(b.subVectors(f.pos, was).dot(a) / l, 0, 1) : 0,
          x = b.copy(was).addScaledVector(a, k).distanceTo(f.pos)
        if (k > 0 && x < near && p.open(was, f.pos)) {
          near = x
          hit = f
        }
      }
    return hit
  }
  function step(dt: number, foes: Iterable<Foe>): Foe | null {
    if (!(dt > 0)) return null
    dt = min(dt, 0.05)
    if (gone) {
      speed.set(0, 0, 0)
      if (still > 0.6) return null
      still = p.mode === 'ground' ? still + dt : 0
      input.set(0, 0)
      was.copy(pos)
      p.update(dt, input, yaw)
      if (sound(pos)) good.copy(pos)
      else {
        pos.copy(good)
        still = 1
      }
      speed.subVectors(pos, was).divideScalar(dt)
      shown.copy(p.orientation)
      return null
    }
    let near = Infinity
    const old = foe?.id
    foe = null
    for (const f of foes)
      if (!f.safe && sound(f.pos) && sound(f.vel)) {
        const x = f.pos.distanceTo(pos) * (f.id === old ? 0.8 : 1)
        if (x < near) {
          near = x
          foe = f
        }
      }
    if (foe && foe.id !== old) {
      best = 9
      stale = 0
    }
    decide(dt)
    was.copy(pos)
    const leaping = p.leaping,
      slow = state === 'leap' && !knocked
    p.update(dt * (slow ? SLOW : 1), input, yaw)
    if (!sound(pos) || !sound(p.vel)) {
      pos.copy(good)
      p.vel.set(0, 0, 0)
      p.mode = 'ground'
      p.climb = p.rope = null
      p.leaping = p.thrown = false
      p.pitch = p.roll = 0
      p.up.copy(UP)
      p.forward.set(0, 0, 1)
      p.orientation.identity()
      p.loose = 9
      p.calm()
      state = 'stalk'
    } else good.copy(pos)
    if (knocked && p.mode === 'ground') {
      knocked = false
      daze = DAZE
      ready()
      rest = min(rest, 1)
    }
    speed.subVectors(pos, was).divideScalar(dt)
    look(dt)
    if (!(leaping || p.leaping) || struck || knocked) return null
    const hit = touch(foes)
    if (!hit) return null
    struck = true
    if (p.mode === 'air') {
      state = 'leap'
      a.subVectors(pos, hit.pos).setY(0)
      if (a.lengthSq() < 1e-6) a.copy(p.vel).negate().setY(0)
      if (p.bounce) p.bounce(a.clone())
      else p.vel.copy(a.normalize().multiplyScalar(0.18)).setY(0.3)
    }
    return hit
  }
  function knock(v: T.Vector3) {
    if (gone || !sound(v)) return
    if (p.knock) {
      if (p.knock(v) === false) return
    } else {
      p.mode = 'air'
      p.climb = p.rope = p.root = null
      p.haul = p.pitchRate = p.airTime = 0
      p.flight = 0.25
      p.prey = false
      p.vel.copy(v)
      const off = p.vel.dot(p.up)
      if (off < 0.2) p.vel.addScaledVector(p.up, 0.2 - off)
    }
    p.calm()
    p.leaping = false
    state = 'stalk'
    detour = stay = daze = blocked = 0
    knocked = struck = true
  }
  function beaten() {
    if (gone) return
    gone = true
    p.calm()
    p.leaping = false
    p.down = true
    foe = null
    state = 'stalk'
    if (p.mode === 'ground') {
      p.climb = null
      p.vel.set(0, 0, 0)
      p.roll ||= 0.05
    }
  }
  const at = (): Look => ({
    here: true,
    at: pos.toArray(),
    q: shown.toArray(),
    ...posture(p),
    vel: speed.toArray(),
    speed: speed.length(),
    cut: false,
    flat: false,
  })
  return {
    step,
    at,
    knock,
    beaten,
    pos,
    player: p,
    get state() {
      return gone ? 'out' : daze > 0 || knocked ? 'dazed' : state
    },
  }
}

export type Brawler = ReturnType<typeof createBrawler>

import * as T from 'three'
import {createBody} from './body.ts'
import {TILT, clearance, createFeet, ease, heed, hold, home, stance} from './plan.ts'
import type {Phase, Swatter} from '../swatter.ts'
import type {Body, CookFile, Placed} from './body.ts'
import type {Feet, Heights, Place} from './plan.ts'

export type Tool = Pick<Swatter, 'phase' | 't' | 'at' | 'yaw' | 'g' | 'speed'> & {top?: number}
export interface ActorOptions {
  random?: () => number
  high?: Heights
  roll?: number
}
interface ActorState {
  hold: number
  rise: number
  bent: number
  clock: number
  sip: number
  sipping: number
  nextSip: number
  blinkAt: number
  blink: number
  startle: number
  heed: number
  phase: Phase
  t: number
  body: Body
  ground: Feet
  prop: Placed
  real: Placed
  gap: number
  glance: number
  glanceAt: number
  smile: number
  effort: number
  doubt: number
  strikes: number
  late?: number
}
const V = T.Vector3,
  Q = T.Quaternion,
  {clamp, lerp} = T.MathUtils
const ACTIVE: Partial<Record<Phase, number>> = {hover: 1, lock: 2, slam: 3, stay: 4, leave: 5},
  SIPS: [soonest: number, latest: number] = [7, 13]
export function createActor(gltf: CookFile, swatter: Tool, {random = Math.random, high, roll}: ActorOptions = {}) {
  const body = createBody(gltf, {roll}),
    ground = createFeet(),
    {clips} = body
  const real: Placed = {at: new V(), turn: new Q()},
    carried = {at: new V(), turn: new Q()},
    prop = {at: new V(), turn: new Q()},
    size = new V(),
    goal: Place = {x: 0, z: 0.93, yaw: 0.1},
    last: Place = {x: 0, z: 0.93, yaw: 0},
    lay = new T.Euler(),
    watch = new V(0, 0, 0),
    spot = new V(),
    seen = new V()
  const st: ActorState = {
    hold: 0,
    rise: 0.068,
    bent: 0.068,
    clock: 0,
    sip: 0,
    sipping: 0,
    nextSip: 4,
    blinkAt: 2,
    blink: 0,
    startle: 0,
    heed: 0,
    phase: 'away',
    t: 0,
    body,
    ground,
    prop,
    real,
    gap: 0,
    glance: 0,
    glanceAt: 6,
    smile: 0.5,
    effort: 0,
    doubt: 0,
    strikes: 0,
  }
  home(last, goal)
  function update(dt: number) {
    dt = Number.isFinite(dt) ? Math.max(0, dt) : 0
    const {phase, t, at, yaw, g} = swatter,
      on = !!ACTIVE[phase],
      was = st.phase
    const begun = on && (was === 'away' || ACTIVE[phase]! < ACTIVE[was]! || (phase === was && t < st.t - 1e-6)),
      jumped = dt > 0.3 || (begun && (phase !== 'hover' || t > dt + 0.35))
    if (on) {
      g.updateMatrixWorld(true)
      g.matrixWorld.decompose(real.at, real.turn, size)
      lay.setFromQuaternion(real.turn, 'YXZ')
      if (phase !== 'stay') lay.x *= TILT
      real.turn.setFromEuler(lay)
    }
    st.phase = phase
    st.t = t
    if (begun) st.strikes++
    st.clock += Math.min(dt, 0.1)

    const aim = hold(phase, t, swatter.speed)
    st.hold = Math.max(aim, on && phase !== 'hover' ? aim : jumped ? 0 : st.hold - dt / 0.42)
    const need = on ? clearance(at, yaw, swatter.top ?? 0, high) : st.rise,
      soon = 1 - Math.exp(-dt * (phase === 'hover' ? 9 : 22))
    st.rise += ((phase === 'away' || phase === 'leave' ? st.rise : need) - st.rise) * (jumped ? 1 : soon)

    if (on && phase !== 'leave') {
      stance(at, yaw, goal)
      last.x = goal.x
    } else if (phase === 'away') home(last, goal)
    const planted = phase === 'lock' || phase === 'slam' || phase === 'stay' || (phase === 'leave' && t < 0.25)
    if ((jumped && dt > 0.3) || (jumped && on)) ground.put(goal)
    else ground.update(dt, goal, planted, on)

    if (!on && st.hold < 0.05) st.nextSip -= dt
    if (st.nextSip <= 0 && !on) {
      st.nextSip = lerp(...SIPS, random())
      st.sip = 0.001
    }
    if (st.sip > 0) {
      st.sip += dt
      if (st.sip > clips.sip.length || on) st.sip = on && st.sipping > 0.02 ? st.sip : 0
    }
    const wantSip = st.sip > 0 && !on && st.sip < clips.sip.length - 0.7 ? 1 : 0
    st.sipping += clamp(wantSip - st.sipping, -dt / (on ? 0.28 : 0.7), dt / 0.6)
    if (st.sipping <= 0 && on) st.sip = 0
    st.blinkAt -= dt
    if (st.blinkAt < 0) st.blinkAt = lerp(1.6, 5, random())
    st.blink = phase === 'slam' ? 1 : Math.max(0, 1 - Math.abs(st.blinkAt - 0.09) / 0.09)
    st.startle +=
      ((phase === 'hover' && t < 0.7 ? 1 : phase === 'lock' ? 0.45 : phase === 'stay' ? 0.7 : 0) - st.startle) *
      (1 - Math.exp(-dt * 12))

    const settle = 1 - Math.exp(-dt * 9)
    st.smile +=
      ((on ? 0 : 0.55 + 0.35 * Math.sin(st.clock * 0.31)) - st.smile) * (jumped ? 1 : settle * (on ? 1 : 0.25))
    st.effort += ((phase === 'lock' || phase === 'slam' ? 1 : 0) - st.effort) * settle
    st.doubt += ((phase === 'hover' ? 1 : phase === 'leave' ? 0.6 : 0) - st.doubt) * settle
    body.pose({
      hold: st.clock % clips.hold.length,
      sip: st.sip,
      sipping: ease(st.sipping),
      body: ground.body,
      carried,
      rise: st.rise,
    })
    if (on) spot.copy(at).setY(Math.max(0, swatter.top ?? 0))
    st.glanceAt -= dt
    if (st.glanceAt < 0) st.glanceAt = lerp(5, 11, random())
    const window = !on && st.glanceAt < 1.6 && !st.sip
    st.glance += ((window ? 0.5 : 0) - st.glance) * (1 - Math.exp(-dt * 5))
    const eager = Math.max(heed(phase, t), st.heed - dt / 0.9)
    st.heed = jumped && !on ? 0 : eager
    seen.copy(spot)
    if (st.heed < 0.02) seen.set(-0.35, 0.55, -1)
    watch.lerp(seen, jumped ? 1 : 1 - Math.exp(-dt * 14))

    if (jumped) body.jump()
    const w = st.hold
    prop.at.lerpVectors(carried.at, real.at, w)
    prop.turn.slerpQuaternions(carried.turn, real.turn, w)
    if (w < 1) prop.at.y += Math.sin(Math.PI * w) * 0.06
    else {
      prop.at.copy(real.at)
      prop.turn.copy(real.turn)
    }
    st.gap = body.solve({
      prop,
      rise: st.rise,
      feet: ground.feet,
      dip: ground.body.dip,
      up: phase === 'lock' ? 1 : phase === 'hover' ? 0.5 * st.hold : 0,
      watch,
      heed: Math.max(st.heed, st.glance),
      startle: st.startle,
      blink: st.blink,
      sipping: ease(st.sipping),
      smile: st.smile,
      effort: st.effort,
      doubt: st.doubt,
    })
    if (st.gap > 1e-4 && (phase === 'hover' || phase === 'leave' || !on)) {
      body.held(prop, st.rise)
      st.late = prop.at.distanceTo(real.at)
    } else st.late = 0
  }
  return Object.assign(st, {update})
}

export type Actor = ReturnType<typeof createActor>

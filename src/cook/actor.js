// The cook without any pictures: reads the swatter, decides, moves the bones. index.js dresses and draws them, the tests watch them.
import * as T from 'three'
import {createBody} from './body.js'
import {TILT, clearance, createFeet, ease, heed, hold, home, stance} from './plan.js'
const V = T.Vector3, Q = T.Quaternion, {clamp, lerp} = T.MathUtils
const ACTIVE = {hover: 1, lock: 2, slam: 3, stay: 4, leave: 5}, SIPS = [7, 13] // s between two sips
export function createActor(gltf, swatter, {random = Math.random, high, roll} = {}) {
  const body = createBody(gltf, {roll}), ground = createFeet(), {clips} = body
  const real = {at: new V(), turn: new Q()}, carried = {at: new V(), turn: new Q()}, prop = {at: new V(), turn: new Q()}, size = new V(), goal = {x: 0, z: .93, yaw: .1}, last = {x: 0, z: .93, yaw: 0}, lay = new T.Euler(), watch = new V(0, 0, 0), spot = new V(), seen = new V()
  const st = {hold: 0, rise: .068, bent: .068, clock: 0, sip: 0, sipping: 0, nextSip: 4, blinkAt: 2, blink: 0, startle: 0, heed: 0, phase: 'away', t: 0, body, ground, prop, real, gap: 0, glance: 0, glanceAt: 6, smile: .5, effort: 0, doubt: 0, strikes: 0}
  home(last, goal)
  function update(dt) {
    dt = Number.isFinite(dt) ? Math.max(0, dt) : 0; const {phase, t, at, yaw, g} = swatter, on = !!ACTIVE[phase], was = st.phase
    // Out of order means the room moved it on, started it late or called it off. Then nobody walks: they are there.
    const begun = on && (was === 'away' || ACTIVE[phase] < ACTIVE[was] || phase === was && t < st.t - 1e-6), jumped = dt > .3 || begun && (phase !== 'hover' || t > dt + .35)
    if (on) { g.updateMatrixWorld(true); g.matrixWorld.decompose(real.at, real.turn, size); lay.setFromQuaternion(real.turn, 'YXZ'); if (phase !== 'stay') lay.x *= TILT; real.turn.setFromEuler(lay) }
    st.phase = phase; st.t = t; if (begun) st.strikes++
    st.clock += Math.min(dt, .1)

    // The hand and the swatter
    const aim = hold(phase, t, swatter.speed); st.hold = Math.max(aim, on && phase !== 'hover' ? aim : jumped ? 0 : st.hold - dt / .42)
    const need = on ? clearance(at, yaw, swatter.top ?? 0, high) : st.rise, soon = 1 - Math.exp(-dt * (phase === 'hover' ? 9 : 22)); st.rise += ((phase === 'away' || phase === 'leave' ? st.rise : need) - st.rise) * (jumped ? 1 : soon)

    // Where to stand
    if (on && phase !== 'leave') { stance(at, yaw, goal); last.x = goal.x } else if (phase === 'away') home(last, goal)
    const planted = phase === 'lock' || phase === 'slam' || phase === 'stay' || phase === 'leave' && t < .25
    if (jumped && dt > .3 || jumped && on) ground.put(goal); else ground.update(dt, goal, planted, on)

    // Breakfast: the cup, a look round, the eyes
    if (!on && st.hold < .05) st.nextSip -= dt
    if (st.nextSip <= 0 && !on) { st.nextSip = lerp(...SIPS, random()); st.sip = .001 }
    if (st.sip > 0) { st.sip += dt; if (st.sip > clips.sip.length || on) st.sip = on && st.sipping > .02 ? st.sip : 0 }
    const wantSip = st.sip > 0 && !on && st.sip < clips.sip.length - .7 ? 1 : 0; st.sipping += clamp(wantSip - st.sipping, -dt / (on ? .28 : .7), dt / .6); if (st.sipping <= 0 && on) st.sip = 0
    st.blinkAt -= dt; if (st.blinkAt < 0) st.blinkAt = lerp(1.6, 5, random()); st.blink = phase === 'slam' ? 1 : Math.max(0, 1 - Math.abs(st.blinkAt - .09) / .09)
    st.startle += ((phase === 'hover' && t < .7 ? 1 : phase === 'lock' ? .45 : phase === 'stay' ? .7 : 0) - st.startle) * (1 - Math.exp(-dt * 12))

    const settle = 1 - Math.exp(-dt * 9); st.smile += ((on ? 0 : .55 + .35 * Math.sin(st.clock * .31)) - st.smile) * (jumped ? 1 : settle * (on ? 1 : .25)); st.effort += ((phase === 'lock' || phase === 'slam' ? 1 : 0) - st.effort) * settle
    st.doubt += ((phase === 'hover' ? 1 : phase === 'leave' ? .6 : 0) - st.doubt) * settle // one eyebrow goes up while they hesitate
    body.pose({hold: st.clock % clips.hold.length, sip: st.sip, sipping: ease(st.sipping), body: ground.body, carried, rise: st.rise})
    // What they look at: the spider, then what became of it, now and then the window.
    if (on) spot.copy(at).setY(Math.max(0, swatter.top ?? 0)); st.glanceAt -= dt; if (st.glanceAt < 0) st.glanceAt = lerp(5, 11, random())
    const window = !on && st.glanceAt < 1.6 && !st.sip; st.glance += ((window ? .5 : 0) - st.glance) * (1 - Math.exp(-dt * 5)); const eager = Math.max(heed(phase, t), st.heed - dt / .9); st.heed = jumped && !on ? 0 : eager
    seen.copy(spot); if (st.heed < .02) seen.set(-.35, .55, -1); watch.lerp(seen, jumped ? 1 : 1 - Math.exp(-dt * 14))

    if (jumped) body.jump()
    // Between the side of the cook and the game's own place it goes in an arc, clear of the head.
    const w = st.hold; prop.at.lerpVectors(carried.at, real.at, w); prop.turn.slerpQuaternions(carried.turn, real.turn, w); if (w < 1) prop.at.y += Math.sin(Math.PI * w) * .06; else { prop.at.copy(real.at); prop.turn.copy(real.turn) }
    st.gap = body.solve({prop, rise: st.rise, feet: ground.feet, dip: ground.body.dip, up: phase === 'lock' ? 1 : phase === 'hover' ? .5 * st.hold : 0, watch, heed: Math.max(st.heed, st.glance), startle: st.startle, blink: st.blink, sipping: ease(st.sipping), smile: st.smile, effort: st.effort, doubt: st.doubt})
    // While it is still on its way the swatter stays in the hand, even if the hand comes late.
    if (st.gap > 1e-4 && (phase === 'hover' || phase === 'leave' || !on)) { body.held(prop, st.rise); st.late = prop.at.distanceTo(real.at) } else st.late = 0
  }
  return Object.assign(st, {update})
}

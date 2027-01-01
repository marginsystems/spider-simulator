import {Group, MathUtils, Quaternion, Vector3} from 'three'
import {createStrands} from '../src/silk.ts'
import {createLines} from '../src/line-art.ts'
import {createSway} from '../src/sway.ts'
import {ORIGIN} from './world.ts'
import type {Object3D, Vector3Tuple} from 'three'
import type {DrawnLine} from '../src/line-art.ts'
import type {Player, StreamRide} from '../src/player.ts'
import type {Spider} from '../src/spider.ts'

export type Crosser = Pick<Player, 'pos' | 'orientation' | 'vel' | 'forward' | 'calm' | 'streamRide'> &
  Partial<Pick<Player, 'charge' | 'ready' | 'near'>>

const V = Vector3,
  {smoothstep, clamp, lerp} = MathUtils
const up = new V(0, 1, 0),
  side = new V(1, 0, 0)
const board = 0.0004,
  body = 0.0052,
  runIn = 0.014,
  runOut = 0.018
export function crossThread(i: number): Vector3Tuple[] {
  const z = 1.518 - i * 0.156
  return [
    [-0.15, 0.112, z],
    [0.028, 0.067 + 0.003 * i, z - 0.035],
    [0.223, 0.163, z - 0.12],
  ]
}
const near = new V(0.012, board, 1.2).add(ORIGIN)
const high = new V(...crossThread(3)[1]).add(ORIGIN)
const far = new V(0.015, board, 0.888).add(ORIGIN)
const start = new V().subVectors(high, near).setY(0).normalize()
const finish = new V().subVectors(far, high).setY(0).normalize()
const foot = new V()
  .copy(near)
  .addScaledVector(start, -runIn)
  .setY(ORIGIN.y + body)
const spool = new V(0.036, body, 1.214).add(ORIGIN)
const facing = new Quaternion().setFromAxisAngle(up, Math.atan2(start.x, start.z))
const back = new Quaternion().setFromAxisAngle(up, Math.atan2(-start.x, -start.z))

function bridge() {
  const points = [near],
    size = [0]
  for (const [a, b] of [
    [near, high],
    [high, far],
  ]) {
    for (let i = 1; i <= 28; i++) {
      const t = i / 28,
        p = new V().lerpVectors(a, b, t)
      p.y -= 0.002 * 4 * t * (1 - t)
      size.push(size.at(-1)! + p.distanceTo(points.at(-1)!))
      points.push(p)
    }
  }
  return createSway({points, size, length: size.at(-1)!})
}

const throwTime = 0.32,
  pinTime = 0.115,
  turnTime = 0.325
const walk = throwTime + pinTime + turnTime
const ramp = 0.155,
  pace = 0.177
export function createSling(scene: Object3D, hero: Pick<Spider, 'root' | 'tail' | 'spinneret'>) {
  const line = bridge(),
    length = line.length + runIn + runOut
  const rig = new Group()
  rig.position.copy(ORIGIN).negate()
  rig.name = 'Stream crossing silk'
  scene.add(rig)
  const cord = createLines(rig),
    cast = createStrands(rig, 2)
  cast.mesh.visible = false
  const span: DrawnLine = {sway: line, normals: [up, up], local: true, age: 0, left: 0}
  const riding: StreamRide = {line, at: -runIn, distance: 0, t: 0}
  const launch = new V(),
    old = new V(),
    heading = new Quaternion(),
    pitch = new Quaternion()
  const grip = new V(),
    tip = new V(),
    front = new V(),
    rear = new V()
  let time = 0,
    active = false,
    angle: number,
    arc: number,
    radius: number,
    approach: number,
    fade = 0,
    visiting = false
  const duration = length / pace + ramp
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
  function begin(player: Crosser) {
    player.calm()
    player.charge = player.ready = player.near = 0
    launch.copy(player.pos)
    heading.copy(player.orientation)
    radius = Math.hypot(launch.x - spool.x, launch.z - spool.z)
    angle = Math.atan2(launch.z - spool.z, launch.x - spool.x)
    arc = wrap(Math.atan2(foot.z - spool.z, foot.x - spool.x) - angle)
    approach = Math.max(0.29, Math.abs(arc) * 0.19 + Math.abs(radius - foot.distanceTo(spool)) / 0.18)
    active = true
    time = -approach
  }
  function track(a: number, out: Vector3) {
    if (a < 0)
      return out
        .copy(near)
        .addScaledVector(start, a)
        .setY(ORIGIN.y + board * smoothstep(a, -runIn, 0))
    if (a > line.length)
      return out
        .copy(far)
        .addScaledVector(finish, a - line.length)
        .setY(ORIGIN.y + board * (1 - smoothstep(a - line.length, 0, runOut)))
    return line.at(a, out)
  }
  function climb(player: Crosser, t: number) {
    const edge = Math.min(t, duration - t, ramp)
    const d =
      pace *
      (t < ramp
        ? (t * t) / (2 * ramp)
        : t > duration - ramp
          ? length / pace - (edge * edge) / (2 * ramp)
          : t - ramp / 2)
    const a = d + 0.00062 * Math.sin((2 * Math.PI * d) / 0.012) * smoothstep(edge, 0, ramp) - runIn
    riding.at = a
    riding.distance = a + runIn
    riding.t = riding.distance / length
    player.streamRide = riding
    track(a - 0.011, rear)
    track(a + 0.011, front)
      .sub(rear)
      .normalize()
    track(a, player.pos)
    player.pos.y += body
    player.orientation
      .setFromAxisAngle(up, Math.atan2(front.x, front.z))
      .multiply(pitch.setFromAxisAngle(side, -Math.asin(front.y)))
  }
  function step(player: Crosser, dt: number, sound: (name: 'thwip') => void) {
    old.copy(player.pos)
    const before = time
    time += dt
    if (before < 0 && time >= 0) sound('thwip')
    if (time < 0) {
      const k = smoothstep(time, -approach, 0),
        a = angle + arc * k
      const r = lerp(radius, foot.distanceTo(spool), k) + 0.004 * Math.sin(Math.PI * k)
      player.pos.set(spool.x + r * Math.cos(a), lerp(launch.y, foot.y, k), spool.z + r * Math.sin(a))
      player.orientation.slerpQuaternions(heading, back, k)
    } else if (time < walk) {
      player.pos.copy(foot)
      player.orientation.slerpQuaternions(back, facing, smoothstep(time, throwTime + pinTime, walk))
    } else climb(player, Math.min(time - walk, duration))
    player.vel.subVectors(player.pos, old).divideScalar(dt)
    player.forward.set(0, 0, 1).applyQuaternion(player.orientation)
    if (time >= walk + duration) {
      player.vel.set(0, 0, 0)
      player.streamRide = null
      active = false
    }
  }
  function draw(dt: number) {
    const casting = active && time > 0 && time < throwTime + pinTime
    cast.mesh.visible = casting
    if (casting) {
      hero.tail.localToWorld(grip.copy(hero.spinneret))
      grip.lerp(near, smoothstep(time, throwTime, throwTime + pinTime))
      const a = clamp(time / 0.16, 0, 1),
        b = clamp((time - 0.16) / (throwTime - 0.16), 0, 1)
      tip.lerpVectors(grip, high, a)
      cast.set(0, grip, tip, 0.002 - 0.009 * Math.sin(Math.PI * a), 0.85, 0, 0.00016)
      tip.lerpVectors(high, far, b)
      cast.set(1, high, tip, 0.002 - 0.013 * Math.sin(Math.PI * b), b > 0 ? 0.85 : 0, 0, 0.00016)
      cast.upload(time)
    }
    const taut = active && time >= throwTime + pinTime
    if (taut || visiting) fade = 1.4
    else fade = Math.max(0, fade - dt)
    if (fade || span.left) {
      span.left = fade
      span.age = taut ? time - throwTime - pinTime + 0.095 : span.age + dt
      span.grip = taut ? hero.root.position : null
      cord([span])
    }
    visiting = false
  }
  function visitor(pose: {distance: number} | null | undefined) {
    if (!pose || pose.distance > length + 0.001) return null
    visiting = true
    return {line, at: pose.distance - runIn}
  }
  return {
    begin,
    step,
    draw,
    visitor,
    line,
    get active() {
      return active
    },
    get brace() {
      return active ? smoothstep(time, -0.09, 0.025) * (1 - smoothstep(time, 0.24, 0.42)) : 0
    },
  }
}

export type Sling = ReturnType<typeof createSling>

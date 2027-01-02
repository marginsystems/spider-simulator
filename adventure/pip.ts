import {DoubleSide, Group, MathUtils, Matrix4, Quaternion, Ray, Vector3} from 'three'
import {createSpider} from '../src/spider.ts'
import {createWardrobe} from '../src/coats.ts'
import {puff, wind} from '../src/hair.ts'
import {createSpiderContact} from './contact.ts'
import {cloth, end} from './towel.ts'
import {ORIGIN} from './world.ts'
import {DEN, NEST, resolveNest} from './nest.ts'
import type {Object3D, Side, Vector3Like} from 'three'
import type {Player} from '../src/player.ts'
import type {Game} from '../src/round.ts'
import type {Rival} from '../src/net/rivals.ts'
import type {Flag, Track} from '../src/net/track.ts'
import type {Point} from './pipes.ts'

export interface Ground {
  raycastFirst(ray: Ray, side: Side, near: number, far: number): {point: Vector3} | null
}
export interface Neighbour {
  here?: Flag
  recorded?: boolean
  street?: Track | null
  body?: Pick<Rival, 'shown' | 'pos'> | null
  state: {over?: Flag; caught?: number} | null
}
export interface Company {
  player: Pick<Player, 'pos'>
  game: Pick<Game, 'screen'> & Partial<Pick<Game, 'over'>>
  net: {
    status: string
    street?: boolean
    run: {entered: boolean}
    rivals: ReadonlyMap<number, Neighbour>
  }
}
export {NEST}

const {smoothstep} = MathUtils
const {abs, min, max, sin, PI} = Math
const V = Vector3
const hem = cloth(0, end).z - ORIGIN.z
const start = 0.114,
  finish = end + hem - NEST.z

function approach(p: Vector3Like) {
  if (abs(p.x - ORIGIN.x) > 0.112 || p.y > 0.032 || p.z > -0.31 || p.z < -0.61) return 0
  if (p.y > -0.012) return -0.3 - p.z
  if (p.y > -0.711) return 0.183 - p.y
  return end + hem - (p.z - ORIGIN.z)
}

function progress(x: number, z: number) {
  return z > hem + 0.009 || abs(x) > (z > 0.46 ? 0.24 : 0.52) ? 0 : max(0, end + hem - z)
}

export function createScuttle(ground: Ground) {
  const ray = new Ray(new V(), new V(0, -1, 0))
  const at = new V(),
    along = new V(),
    across = new V(),
    up = new V()
  const a = new V(),
    b = new V(),
    basis = new Matrix4(),
    facing = new Quaternion()
  const pos = new V(),
    velocity = new V(),
    orientation = new Quaternion()
  let s = start,
    from = s,
    goal = s,
    elapsed = 0,
    travel = 0,
    rest = 0,
    wave = 0,
    crouch = 0
  let alone = 0,
    reunion = -1
  function point(d: number, offset: number, out: Vector3) {
    if (d <= end) return cloth(offset, d, out)
    const z = hem - (d - end)
    ray.origin.set(ORIGIN.x + offset, ORIGIN.y + 0.12, ORIGIN.z + z)
    const hit = ground.raycastFirst(ray, DoubleSide, 0, 0.16)
    if (hit) return out.copy(hit.point)
    return out.set(ray.origin.x, ORIGIN.y, ray.origin.z)
  }
  function surface(want: Vector3Like, out: Vector3) {
    const d = s + a.subVectors(want, at).dot(along)
    const x = want.x - (d <= end ? cloth(0, d, b).x : ORIGIN.x)
    point(d, x, out)
    return true
  }
  function lateral(d: number) {
    if (d <= end) return 0.018 + 0.007 * sin((end - d) * 21)
    if (d >= finish) return MathUtils.lerp(NEST.x, DEN.x, smoothstep(d - finish, 0, 0.023))
    const z = hem - (d - end)
    const bend = 0.018 * Math.cos(15 * (d - end)) * (0.24 + 0.76 * smoothstep(abs(z - 1.67), 0.05, 0.21))
    return MathUtils.lerp(bend, NEST.x, smoothstep(-z, 1.51, -NEST.z))
  }
  function place(dt: number) {
    const x = lateral(s)
    point(s, x, at)
    along.subVectors(point(s + 0.005, x, a), point(s - 0.005, x, b)).normalize()
    across.subVectors(point(s, x + 0.005, a), point(s, x - 0.005, b))
    up.crossVectors(across, along).normalize()
    if (dt) velocity.copy(pos)
    pos.copy(at).addScaledVector(up, NEST.y)
    if (dt) velocity.subVectors(pos, velocity).divideScalar(dt)
    if (reunion >= 0 || rest > 0.1 || goal <= from) a.copy(along).negate()
    else
      a.copy(along)
        .addScaledVector(across, (lateral(s + 0.005) - lateral(s - 0.005)) / 0.01)
        .normalize()
    across.crossVectors(up, a).normalize()
    facing.setFromRotationMatrix(basis.makeBasis(across, up, a))
    if (dt) orientation.rotateTowards(facing, dt * 23)
    else orientation.copy(facing)
  }
  place(0)
  function begin(d: number) {
    s = from = goal = d
    elapsed = travel = rest = alone = 0
    place(0)
  }
  function settle() {
    if (s >= finish && reunion < 0) reunion = 0
  }
  function step(dt: number, nearest: number) {
    if (!(dt > 0)) return
    dt = min(0.05, dt)
    if (reunion >= 0) {
      reunion = min(2.6, reunion + dt)
      const phase = reunion - 0.12
      wave = phase > 0 && phase < 1.32 ? sin((PI * phase) / 0.66) ** 2 : 0
      const back = smoothstep(reunion, 1.52, 2.26)
      s = finish + (NEST.z - DEN.z) * back
      crouch = 0.22 * smoothstep(reunion, 2.2, 2.58)
      place(dt)
      return
    }
    const hanging = s < end
    const lead = hanging ? 0.078 : 0.145
    alone = nearest === 0 || s - nearest > 0.29 ? alone + dt : 0
    const back = alone > 2 && s > start
    if (s === goal && (back || (s < finish && nearest >= s - lead * 0.58))) {
      from = s
      goal = back ? max(start, s - 0.17) : min(finish, s + 0.26, max(s, nearest) + lead)
      travel = abs(goal - from) / (hanging ? 0.29 : 0.36)
      elapsed = rest > 0.1 ? -0.105 : 0
      rest = 0
    }
    if (s !== goal) {
      elapsed += dt
      s = MathUtils.lerp(from, goal, smoothstep(elapsed, 0, travel))
      crouch = elapsed < 0 ? 0.55 * sin((-PI * elapsed) / 0.105) : 0
      wave = 0
    } else {
      rest += dt
      const phase = (rest - 0.18) % 3.35
      wave = phase > 0 && phase < 1.32 ? sin((PI * phase) / 0.66) ** 2 : 0
    }
    place(dt)
  }
  return {
    step,
    settle,
    begin,
    pos,
    velocity,
    orientation,
    surface,
    at,
    up,
    get distance() {
      return s
    },
    get arrived() {
      return s >= finish
    },
    get wave() {
      return wave
    },
    get crouch() {
      return crouch
    },
  }
}

export function createPip(world: Object3D, ground: Ground, make = () => createSpider({density: 1, seed: 71})) {
  const spider = make(),
    motion = createScuttle(ground)
  const coat = createWardrobe(spider)
  coat.wear(7)
  coat.update(1)
  const {root} = spider
  root.name = 'Pip'
  root.scale.multiplyScalar(0.77)
  root.traverse(o => o.layers.set(4))
  const plane = new Group(),
    shadow = createSpiderContact(plane)
  const up = new V(0, 1, 0),
    savedWind = new V()
  world.add(root, plane)
  root.position.copy(motion.pos)
  root.quaternion.copy(motion.orientation)
  const local = new V().subVectors(motion.pos, ORIGIN)
  spider.plant(motion.surface)
  function update(dt: number, {player, game, net}: Company, frame: {players: ReadonlyMap<number, {pos: Vector3Like}>}) {
    let nearest = 0
    if (net.run.entered && game.screen === 'play' && !game.over)
      nearest = net.street ? progress(player.pos.x - ORIGIN.x, player.pos.z - ORIGIN.z) : approach(player.pos)
    for (const r of net.rivals.values())
      if (r.here && !r.recorded && !r.street && r.body?.shown && !r.state!.over)
        nearest = max(nearest, approach(r.body.pos))
    for (const [id, {pos}] of frame.players) {
      if (!net.rivals.get(id)?.state?.over) nearest = max(nearest, progress(pos.x, pos.z))
    }
    if (net.status === 'online') motion.step(dt, nearest)
    else motion.velocity.set(0, 0, 0)
    root.position.copy(motion.pos)
    root.quaternion.copy(motion.orientation)
    local.subVectors(motion.pos, ORIGIN)
    const savedPuff = puff.value
    savedWind.copy(wind.value)
    spider.update(dt, {
      grounded: true,
      velocity: motion.velocity,
      surface: motion.surface,
      wave: motion.wave,
      crouch: motion.crouch,
      lookPitch: -0.13 * motion.wave,
      sparing: true,
      roam: true,
    })
    wind.value.copy(savedWind)
    puff.value = savedPuff
    plane.position.copy(motion.at)
    plane.quaternion.setFromUnitVectors(up, motion.up)
    shadow.update(spider)
  }
  root.visible = plane.visible = false
  return {
    update,
    settle: motion.settle,
    parts: [root, plane],
    arrive(d: number) {
      motion.begin(d)
      root.position.copy(motion.pos)
      root.quaternion.copy(motion.orientation)
      root.visible = plane.visible = true
      spider.plant(motion.surface)
    },
    resolve(p: Point, camera = false) {
      resolveNest(p, local, camera)
    },
    get arrived() {
      return motion.arrived
    },
    get wave() {
      return motion.wave
    },
    dispose() {
      shadow.dispose()
      plane.removeFromParent()
      root.removeFromParent()
    },
  }
}

export type Scuttle = ReturnType<typeof createScuttle>
export type Pip = ReturnType<typeof createPip>

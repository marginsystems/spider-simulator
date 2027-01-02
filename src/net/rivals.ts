import * as T from 'three'
import {createSpider, RIDE} from '../spider.ts'
import {createPlayer, CATCH} from '../player.ts'
import {wind, puff, alike} from '../hair.ts'
import {createTrack} from './track.ts'
import {RISE} from './tower.ts'
import {riderLine} from './lines.ts'
import {createSeat} from './seat.ts'
import {fuse, LAYER} from './fused.ts'
import {COATS, coat, dye} from '../coats.ts'
import {lift} from '../../adventure/towel.ts'
import type {MeshBVH} from 'three-mesh-bvh'
import type {Coat} from '../coats.ts'
import type {FurGeometry} from '../hair.ts'
import type {Player, PlayerEvents} from '../player.ts'
import type {Spider} from '../spider.ts'
import type {Neighbour, StackBase} from '../walkover.ts'
import type {Detail, Mould} from './fused.ts'
import type {SharedLine} from './lines.ts'
import type {SeatedRider} from './seat.ts'
import type {Flag, Motion, Point, Pose, Riding, Sample, Snapshot} from './track.ts'

export type Look = Omit<Pose & Partial<Snapshot>, 'riding'> & Motion & {riding?: Riding | null}
export interface Footage {
  list: Sample[]
  at(now: number): Look | null
  push?(p: Snapshot, now: number): void
}
export interface RivalSetup {
  scene: T.Object3D
  bvh: MeshBVH | null
  id: number
  name?: string
  colour?: number
  thrift?: Flag
}
export interface RivalBody {
  id: number
  name?: string
  colour: number
  kind: Coat
  spider: Spider
  drawn: T.Group
  hairs: FurGeometry[]
  track: Footage
  pose: Look | null
  pos: T.Vector3
  display: T.Vector3
  mouth: T.Vector3
  facing: T.Quaternion
  shown: boolean
  worn: number
  eating: boolean
  climb: number
  hung: number
  size: number
  riding: SeatedRider | null
  flat?: boolean
  beaten?: boolean
}
interface SharedMould extends Mould {
  hairs: T.BufferGeometry[]
  tints: T.TypedArray[]
}

const V = T.Vector3,
  {smoothstep, clamp} = T.MathUtils,
  still: Partial<PlayerEvents> = new Proxy({}, {get: () => () => {}})
export const COLOURS = COATS.map(c => c.ring),
  shade = (n: number) => coat(n).ring
export {LAYER}
const UP = new V(0, 1, 0),
  R = RIDE * 0.001
const NEAR = 0.16,
  WIDE = 0.62

function coats(root: T.Object3D) {
  const all = new Set<FurGeometry>()
  root.traverse(o => {
    if ((o as Partial<T.Mesh<FurGeometry>>).geometry?.isInstancedBufferGeometry)
      all.add((o as T.Mesh<FurGeometry>).geometry)
  })
  return [...all]
}
function shuffle(g: FurGeometry, random: () => number) {
  const list = Object.values(g.attributes).filter(
      a => (a as Partial<T.InstancedBufferAttribute>).isInstancedBufferAttribute,
    ),
    swap = new Float32Array(3)
  for (let i = g.instanceCount - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    for (const {array} of list) {
      swap.set(array.subarray(i * 3, i * 3 + 3))
      array.copyWithin(i * 3, j * 3, j * 3 + 3)
      array.set(swap, j * 3)
    }
  }
}

export function detail(far: number, dots: number, space = 1, out?: Detail): Detail {
  const afar = 1 - 0.8 * smoothstep(far, NEAR, WIDE),
    share = Math.max(0.12, afar * space ** (0.2 + smoothstep(far, 0.1, 0.25)))
  const thick = afar ** -0.3 * (share / afar) ** -0.55,
    simple = dots / far < 9000
  if (out) {
    out.share = share
    out.thick = thick
    out.simple = simple
    return out
  }
  return {share, thick, simple}
}
export function createSpace(most: number) {
  let space = 1
  return (hairs: number) =>
    (space = clamp(space * (hairs > most ? Math.max(0.96, most / hairs) : hairs < most * 0.85 ? 1.01 : 1), 0.02, 1))
}
export const HAIRS = {full: 130_000, thrift: 60_000}

const moulds = new Map<number, SharedMould>()

export function createRival({scene, bvh, id, name, colour = 0, thrift = false}: RivalSetup) {
  const density = thrift ? 0.09 : 0.16,
    close = NEAR * (thrift ? 0.7 : 1.6)
  const known = moulds.get(density),
    mould: SharedMould = known || {hairs: [], tints: []},
    spider = alike(mould.hairs, () => createSpider({density, seed: 7 + id})),
    ghost = createPlayer(bvh!, still),
    hairs = coats(spider.root),
    first = mould.tints
  let s = id * 7919 + 1
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647
  if (!known) {
    moulds.set(density, mould)
    hairs.forEach((g, i) => {
      shuffle(g, random)
      first[i] = g.attributes.tint.array.slice()
      const {array} = g.attributes.shape,
        k = Math.min(2.4, 0.72 / Math.sqrt(density))
      for (let n = 1; n < array.length; n += 3) array[n] *= k
    })
  }
  const drawn = fuse(spider, mould, hairs)
  drawn.group.traverse(o => {
    o.layers.set(LAYER)
  })
  scene.add(drawn.group)
  const start = new V(),
    end = new V(),
    offset = new V()
  const open = (a: Point, b: Point) => ghost.open(start.fromArray(a), end.fromArray(b))
  const me = {
      id,
      name,
      colour: -1,
      spider,
      drawn: drawn.group,
      hairs,
      track: createTrack(open) as Footage,
      pose: null,
      pos: ghost.pos,
      mouth: new V(),
      facing: new T.Quaternion(),
      shown: false,
      worn: 0,
      eating: false,
      climb: 0,
      hung: 0,
      size: 1,
    } as RivalBody,
    whole = spider.root.scale.x
  function paint(n: number) {
    if (n === me.colour) return
    me.colour = n
    const kind = (me.kind = coat(n)),
      [skin, rough, metal] = kind.skin
    hairs.forEach((g, i) => {
      const {tint} = g.attributes
      if (!dye(kind, g, tint.array)) tint.array.set(first[i])
      tint.needsUpdate = true
    })
    spider.hide.color.set(skin)
    spider.hide.roughness = rough
    spider.hide.metalness = metal
    spider.pale.color.set(skin).multiplyScalar(1.6)
    spider.jaw.color.set(kind.jaws)
    drawn.dye()
  }
  paint(colour)
  const velocity = new V(),
    air = new V(),
    how: Detail = {share: 1, thick: 1, simple: false},
    seat = createSeat(),
    sphere = new T.Sphere(new V(), 0.02)
  let owed = 0,
    turn = id,
    fresh = true,
    was = false
  const adjusted = (me.display = new V())
  const lean = new T.Quaternion()
  let footing: StackBase | null = null,
    height = 0,
    laid = 0
  function update(
    dt: number,
    now: number,
    frustum: Pick<T.Frustum, 'intersectsSphere'>,
    eye: T.Vector3,
    dots = 1100,
    space = 1,
    lines: Iterable<Pick<SharedLine, 'sway'>> = [],
    carrying = false,
    local: Pick<Player, 'mode' | 'backStep' | 'down' | 'pos'> | null = null,
    sample = me.track.at(now),
    member: Neighbour | null = null,
  ): void {
    const p = (me.pose = sample),
      {root} = spider
    if (!p?.here) return hide()
    ghost.pos.fromArray(p.at)
    adjusted.copy(ghost.pos)
    offset.copy(UP).applyQuaternion(lean.fromArray(p.q))
    const more = p.mode === 'ground' ? lift(p.at[0] - offset.x * R, p.at[1] - offset.y * R, p.at[2] - offset.z * R) : 0
    laid = fresh ? more : laid + (more - laid) * (1 - Math.exp(-dt * 18))
    adjusted.y += laid
    if (member?.slot && member.tower) {
      const base = member.tower[0] as StackBase
      const goal = RISE * member.slot
      height = footing === base ? height + clamp(goal - height, -0.19 * dt, 0.25 * dt) : goal
      footing = base
      offset.copy(base.pos).addScaledVector(base.up, height)
      adjusted.lerp(offset, smoothstep(p.flight, 0.04, 0.94))
      if (!ghost.open(ghost.pos, adjusted) || !ghost.open(base.pos, adjusted)) adjusted.copy(ghost.pos)
    } else if (
      p.mode === 'ground' &&
      p.support &&
      !p.cut &&
      local?.mode === 'ground' &&
      !local.backStep &&
      !local.down
    ) {
      offset.fromArray(p.support).sub(local.pos)
      if (offset.lengthSq() < 0.16 ** 2) {
        adjusted.addScaledVector(offset, -smoothstep(p.flight, 0.04, 0.9))
        if (!ghost.open(ghost.pos, adjusted)) adjusted.copy(ghost.pos)
      }
    }
    if (!member?.slot) footing = null
    const far = eye.distanceTo(adjusted)
    sphere.center.copy(adjusted)
    me.shown = true
    root.visible = drawn.group.visible = me.size > 0.02 && (far < NEAR || frustum.intersectsSphere(sphere))
    owed += dt
    const every =
        carrying || (p.mode === 'ground' && p.flight > 0)
          ? 1
          : p.riding
            ? 1 + Number(far > NEAR)
            : 1 + (thrift as number) + Number(far > NEAR) + Number(far > WIDE),
      back = root.visible && !was
    was = root.visible
    if (!fresh && !p.cut && !back && (!root.visible || ++turn % every)) {
      if (me.riding || p.riding) {
        ghost.up.set(0, 1, 0).applyQuaternion(root.quaternion.fromArray(p.q))
        me.riding = seat.ride(dt, p, riderLine(lines, p, ghost, me.riding?.line), ghost)
      }
      return
    }
    root.scale.setScalar(whole * Math.max(0.02, me.size))
    root.position.copy(adjusted)
    root.quaternion.fromArray(p.q)
    ghost.up.set(0, 1, 0).applyQuaternion(root.quaternion)
    ghost.forward.set(0, 0, 1).applyQuaternion(root.quaternion)
    me.worn = drawn.show(detail(far, dots, space, how), far < close)
    if (me.flat && !p.flat) {
      spider.whole()
      fresh = true
    }
    drawn.squash((me.flat = !!p.flat))
    if (me.beaten && !p.beaten) {
      spider.calm()
      fresh = true
    }
    me.beaten = !!p.beaten
    if (fresh || p.cut || owed > 0.3 || me.size < 1) {
      root.updateMatrixWorld(true)
      if (!p.beaten) spider.plant(ghost.surface)
      fresh = false
    }
    air.copy(wind.value)
    const up = puff.value,
      ground = p.mode === 'ground' || p.mode === 'push'
    me.hung = p.mode === 'reel' ? me.hung + owed : 0
    const climbs = me.hung > CATCH
    me.climb += ((climbs ? 1 : 0) - me.climb) * (1 - Math.exp(-owed * (climbs ? 14 : 20)))
    const sway = riderLine(lines, p, ghost, me.riding?.line)
    me.riding = seat.ride(dt, p, sway, ghost)
    const feel = me.riding ? null : seat.feel(owed, p, sway, ghost)
    spider.update(Math.min(0.1, owed), {
      backStep: p.mode === 'ground' ? Math.min(1, p.flight || 0) : 0,
      riding: me.riding,
      feel,
      grounded: ground,
      push: p.mode === 'push',
      flight: p.flight,
      near: ground ? 0 : smoothstep(p.flight, 0.58, 0.95),
      velocity: velocity.fromArray(p.vel),
      surface: ghost.foothold,
      open: far < close && !p.beaten ? ghost.open : null,
      climb: me.climb,
      crouch: p.crouch,
      ready: p.ready,
      squash: p.flat ? 1 : 0,
      hold: me.eating ? 1 : 0,
      wave: p.wave ? 1 : 0,
      threat: p.threat ? 1 : 0,
      hurt: p.hurt ? 1 : 0,
      beaten: p.beaten ? 1 : 0,
      sparing: true,
    })
    wind.value.copy(air)
    puff.value = up
    owed = 0
    root.updateMatrixWorld(true)
    drawn.pose()
    hold()
  }
  function rest() {
    hide()
    if (me.flat) spider.whole()
    drawn.squash(false)
    spider.calm()
    Object.assign(me, {
      track: createTrack(open),
      pose: null,
      flat: false,
      beaten: false,
      eating: false,
      climb: 0,
      hung: 0,
      size: 0,
    })
  }
  function hide() {
    footing = null
    seat.clear()
    me.riding = null
    me.shown = spider.root.visible = drawn.group.visible = false
    fresh = true
  }
  function hold() {
    me.mouth.set(0, -3.3, 9.9).applyMatrix4(spider.head.matrixWorld)
    spider.head.getWorldQuaternion(me.facing)
  }
  hide()
  return Object.assign(me, {paint, update, hide, rest})
}

export type Space = ReturnType<typeof createSpace>
export type Rival = ReturnType<typeof createRival>

import * as T from 'three'
import {createWardrobe} from '../src/coats.ts'
import {resolveRoaches} from './raiders.ts'
import {pipeView} from './pipes.ts'
import {scavenger, gardenView} from './gutter.ts'
import {createSling} from './sling.ts'
import {ORIGIN} from './world.ts'
import {createPip, NEST} from './pip.ts'
import {LOOK} from '../src/phone.ts'
import {caster, compileView, drawables, slices} from '../src/warmup.ts'
import {field} from '../src/light.ts'
import {disposeScene} from '../src/lifecycle.ts'
import {createRoachArt} from './roach-art.ts'
import {createStreet} from './street/index.ts'
import {waterView} from './optics.ts'
import {createSpiderContact} from './contact.ts'
import {createPassage, illuminate} from './passage.ts'
import {createGarden} from './garden.ts'
import {constrain, letter, hemCrossed, inDrain} from './travel.ts'
import {WAIT} from './trail.ts'
import type {HitPointInfo} from 'three-mesh-bvh'
import type {Audio} from '../src/audio.ts'
import type {Nerve, struckFrom, toast} from '../src/hud.ts'
import type {Lens} from '../src/lens.ts'
import type {Player} from '../src/player.ts'
import type {Game} from '../src/round.ts'
import type {Pose, Spider, Surface} from '../src/spider.ts'
import type {Sun} from '../src/sun.ts'
import type {Drawable} from '../src/warmup.ts'
import type {SpiderContact} from './contact.ts'
import type {Garden} from './garden.ts'
import type {Earn} from './gutter.ts'
import type {Lamps} from './lamps.ts'
import type {Passage} from './passage.ts'
import type {Pause, Rest, Sent, Slot, Tally} from './picture.ts'
import type {Company} from './pip.ts'
import type {RaidEvent, RaidPhase, RoachActor} from './raiders.ts'
import type {RoachArt} from './roach-art.ts'
import type {Street} from './street/index.ts'
import type {Gaze} from './trail.ts'
import type {Book, Shoe, Stretch} from './travel.ts'

export type Visitor = {
  colour: number
  pos: T.Vector3
  q: T.Quaternion
  vel: T.Vector3
  flight: number
  charge: number
  riding?: {distance: number} | null
}
export type StreetFrame = {
  actors: RoachActor[]
  events: RaidEvent[]
  time: number
  players: ReadonlyMap<number, Visitor>
}
type Walker = Spider & {shadow?: SpiderContact | null}
type Stand = Partial<Pose> & {surface: Surface}
type Outdoors = T.Group &
  Pick<
    T.Scene,
    | 'background'
    | 'backgroundIntensity'
    | 'backgroundRotation'
    | 'environment'
    | 'environmentIntensity'
    | 'environmentRotation'
  >
type Palette = Record<string, Slot>
type Clad = T.Object3D & {material?: Palette | Palette[]}
type Extension = {
  scene: Outdoors
  street: Street
  path: Passage
  garden: Garden
  roaches: RoachArt
  water: ReturnType<typeof waterView>
}
export interface PathContext extends Company {
  scene: T.Scene
  kitchen: T.Object3D
  camera: T.PerspectiveCamera
  cam: Gaze
  lens: Pick<Lens, 'renderer' | 'size' | 'warm' | 'rehearse'>
  lamps: Lamps
  daylight: Sun
  coarse: boolean
  net: Company['net'] & {
    me: number
    setStreet(on: boolean): void
    streetView(): StreetFrame
  }
  player: Player
  spider: Walker
  game: Game
  input: T.Vector2
  audio: Audio
  nerve: Nerve
  toast: typeof toast
  struckFrom: typeof struckFrom
  earn: Earn
  pause: Pause
  learn(note: 'line' | 'nest'): void
  twin(): Spider
  shoes?(): Shoe[] | null | undefined
}
interface PathOptions {
  hurried?: () => boolean
  closed?: () => boolean
  calm?: Rest
  onPart?: (share: number) => void
}

const $ = (s: string) => document.querySelector(s) as HTMLButtonElement,
  V = T.Vector3
const {clamp, smoothstep, damp} = T.MathUtils
const ahead = new V(0, 0, -1)
const opening = -0.395,
  refuge = -1.065
const place = new V()
function pin(el: HTMLElement, at: T.Vector3, camera: T.Camera, h: number) {
  place.copy(at)
  place.y += h
  place.project(camera)
  el.hidden = place.z >= 1 || Math.abs(place.x) > 1 || Math.abs(place.y) > 1
  if (el.hidden) return
  el.style.left = (place.x * 0.5 + 0.5) * 100 + '%'
  el.style.top = (0.5 - place.y * 0.5) * 100 + '%'
}
function dress(spider: Spider, n: number) {
  const coat = createWardrobe(spider)
  coat.wear(n)
  coat.update(1)
}

function spiderBody(scene: T.Object3D, make: () => Spider) {
  const s = make() as Walker
  s.root.traverse(o => o.layers.set(4))
  scene.add(s.root)
  s.shadow = createSpiderContact(scene)
  return s
}
function pose(
  s: Walker,
  dt: number,
  pos: T.Vector3,
  q: T.Quaternion,
  vel: T.Vector3,
  flight = 0,
  charge = 0,
  wave = 0,
  extra = {} as Stand,
) {
  if (s.root.position.distanceToSquared(pos) > 0.025 || !s.root.visible) {
    s.root.position.copy(pos)
    s.root.quaternion.copy(q)
    s.plant(extra.surface)
  }
  s.root.visible = s.shadow!.visible = true
  s.root.position.copy(pos)
  s.root.quaternion.copy(q)
  s.update(dt, {
    grounded: pos.y < 0.006 && !flight,
    velocity: vel,
    flight,
    wave,
    ready: charge,
    crouch: charge,
    ...extra,
  })
  s.shadow!.update(s, true, extra.grounded ? pos.y - 0.0052 : (s.root.parent as T.Scene).isScene ? ORIGIN.y : 0)
}

async function buildExtension(
  {scene: world, camera, lens, coarse, lamps}: PathContext,
  rest: Rest,
  tally: Tally,
): Promise<Extension> {
  const {renderer} = lens,
    scene = new T.Group() as Outdoors
  scene.name = 'Under the kitchen and out to the crossing'
  const water = waterView(lens, world, camera, coarse),
    {reflection} = water
  const roaches = createRoachArt(scene)
  const parts = await Promise.allSettled([
    createStreet({scene, renderer, camera, reflection, hemi: lamps.hemi, rest, tally}),
    createPassage(scene, renderer, reflection, {rest, tally}),
    createGarden(scene, {rest, tally}),
    roaches.ready,
  ])
  const [street, path, garden] = parts.map(
      part => (part as PromiseFulfilledResult<Street | Passage | Garden | void>).value,
    ) as [Street | undefined, Passage | undefined, Garden | undefined],
    failed = parts.find(part => part.status === 'rejected')
  if (failed) {
    roaches.dispose()
    garden?.dispose?.()
    water.dispose()
    path?.grids.forEach(t => t.dispose())
    disposeScene(scene)
    throw failed.reason
  }
  scene.position.copy(ORIGIN)
  return {scene, street, path, garden, roaches, water} as Extension
}

function giveBack(scene: T.Object3D, kitchen: T.Object3D | null) {
  const lent = new Set<Slot>()
  const each = (root: T.Object3D | null, f: (m: Palette, k: string) => void) =>
    root?.traverse((o: Clad) => {
      for (const m of o.material ? ([] as Palette[]).concat(o.material) : [])
        for (const k in m) if (m[k]?.isTexture) f(m, k)
    })
  each(kitchen, (m, k) => lent.add(m[k]))
  each(scene, (m, k) => {
    if (lent.has(m[k])) m[k] = null
  })
}

export async function loadPath(ctx: PathContext, book: Book, options: PathOptions = {}) {
  const undo: (() => void)[] = [],
    clear = () => {
      while (undo.length) undo.pop()!()
    }
  try {
    return await build(ctx, book, options, undo, clear)
  } catch (e) {
    clear()
    throw e
  }
}
async function build(
  ctx: PathContext,
  book: Book,
  {hurried = () => false, closed = () => false, calm = () => {}, onPart = () => {}}: PathOptions,
  undo: (() => void)[],
  clear: () => void,
) {
  const {
    net,
    cam,
    player,
    spider: hero,
    lens,
    game,
    input,
    toast,
    learn,
    earn,
    audio,
    camera,
    daylight,
    scene: world,
  } = ctx
  const wait = slices(ctx.pause, () => (hurried() ? 14 : 5))
  const rest = () => {
    if (closed()) throw new Error('The game is closed')
    return wait()?.then(calm)
  }
  const got = new Map<string, number>(),
    whole = typeof __WAY_DOWN__ === 'undefined' ? 1 : __WAY_DOWN__
  const tally: Tally = name => e => {
    got.set(name, e.loaded)
    let sum = 0
    for (const n of got.values()) sum += n
    onPart(0.7 * Math.min(1, sum / whole))
  }
  const {scene, street, path, garden, roaches, water} = await buildExtension(ctx, rest, tally)
  undo.push(() => {
    giveBack(scene, ctx.kitchen)
    roaches.dispose()
    garden.dispose?.()
    water.dispose()
    scene.removeFromParent()
    disposeScene(scene)
    path.ground?.geometry.dispose()
    path.grids.forEach(t => t.dispose())
  })
  performance.mark?.('way: files')
  await path.decorate(ctx.kitchen, garden)
  await rest()
  street.stage.userData.step = (dx, dz) => audio.streetEvent('step', dx, dz, cam.yaw)
  const {sun, close} = daylight
  world.add(scene)
  scene.visible = false
  camera.layers.enable(4)
  for (const light of [sun, close]) light.shadow.camera.layers.enable(4)
  const p = new V(),
    local = () => p.subVectors(player.pos, ORIGIN)
  const shoes: Shoe[] = []
  function underfoot() {
    const now = ctx.shoes?.() ?? []
    shoes.length = now.length
    now.forEach((shoe, i) => {
      Object.assign((shoes[i] ??= {} as Shoe), shoe, {x: shoe.x - ORIGIN.x, z: shoe.z - ORIGIN.z})
    })
  }
  const pip = createPip(world, path.ground, ctx.twin)
  undo.push(pip.dispose)
  await rest()
  const friends = new Map<number, Walker>(),
    pool: Walker[] = []
  const ring = document.createElement('i')
  ring.id = 'threadAim'
  ring.hidden = true
  undo.push(() => ring.remove())
  const weave = $('#weave'),
    label = weave.querySelector('strong')!,
    oldTitle = weave.title
  let found = false,
    checkpoint = 0,
    hurt = 0,
    skipUntil = 0,
    lit: 'kitchen' | 'pipes' | 'street' | null = null,
    returning = false
  const collect = scavenger(scene, book, ctx)
  const reunited = book.far >= 7
  let hp = 3,
    immunity = 0,
    greeting = 0,
    clue = false
  function damage(cost: number, d: T.Vector3) {
    if (immunity > 0) return
    hp = Math.max(0, hp - cost)
    hurt = 0.38
    immunity = hp ? 1.2 : 2.2
    const shoe = cost === 2
    audio.play(shoe ? 'squash' : 'struck')
    ctx.struckFrom(Math.atan2(-d.x, d.z) + cam.yaw)
    if (shoe) audio.streetEvent('shoe')
    const reason = shoe ? 'Stepped on' : 'Roach bite'
    if (!hp || shoe) {
      plant(clamp(p.x, -0.36, 0.36), checkpoint ? refuge : shoe ? opening : 0.025)
      toast(reason + (hp ? ' · −2 HP' : checkpoint ? ' · Back at the centre line' : ' · Back at the curb'), true, 1650)
    } else {
      player.knock(d.multiplyScalar(0.42).setY(0.41))
      toast('Roach bite · −1 HP', true, 1150)
    }
  }
  const kitchen: Parameters<typeof illuminate> = [
    field.probeA.value,
    field.probeB.value,
    field.probeOrigin.value.toArray(),
    field.probeStep.value.toArray(),
    field.probeCount.value.toArray(),
    field.probeRange.value,
  ]
  const sunlight = sun.position.clone().sub(sun.target.position).normalize()
  const outDir = street.sun.position.clone().normalize(),
    lightDir = new V()
  const originalColor = sun.color.clone(),
    kitchenTarget = sun.target.position.clone()
  const backdrop = world.background,
    skyYaw = world.backgroundRotation.y
  const mirrorHidden = [street.road.plane, ...path.hidden]
  const streetOrigin = new V(-2, 0.015, -7.5).add(ORIGIN).toArray()
  let kitchenMap = world.environment
  const roomYaw = world.environmentRotation.y
  const cube = new T.WebGLCubeRenderTarget(LOOK.film, {type: T.HalfFloatType})
  const filter = new T.PMREMGenerator(lens.renderer)
  let streetMap: T.WebGLRenderTarget
  try {
    cube.fromEquirectangularTexture(lens.renderer, scene.environment!)
    streetMap = filter.fromCubemap(cube.texture)
  } finally {
    cube.dispose()
    filter.dispose()
  }
  undo.push(() => streetMap.dispose())
  await rest()
  const shadow = createSpiderContact(world)
  undo.push(shadow.dispose)
  const startY = ORIGIN.y + 0.0052
  let indoorPower: number | null = null,
    exterior = false
  function light() {
    const amount = smoothstep(-p.z, -0.58, -0.16)
    const outside = amount > 0.01
    if (outside !== exterior) {
      exterior = outside
      if (outside) kitchenMap = world.environment
      world.environment = outside ? streetMap.texture : kitchenMap
      world.environmentRotation.y = outside ? scene.environmentRotation.y : roomYaw
      world.background = outside ? scene.background : backdrop
      world.backgroundRotation.y = outside ? scene.backgroundRotation.y : skyYaw
      world.backgroundIntensity = outside ? scene.backgroundIntensity : (world.userData as {sky: number}).sky
    }
    const zone = p.y > 0.17 && p.z > 1.65 ? 'kitchen' : p.z > 0.126 || p.z < -1.73 ? 'pipes' : 'street'
    if (zone !== lit) {
      lit = zone
      if (zone === 'kitchen') illuminate(...kitchen)
      else if (zone === 'pipes') path.activate()
      else
        illuminate(
          street.probes.streetDirection.value,
          street.probes.streetColor.value,
          streetOrigin,
          [0.125, 0.25, 0.25],
          [33, 9, 33],
          1,
        )
    }
    if (indoorPower === null && p.y < 0.25) indoorPower = sun.intensity
    world.environmentIntensity = T.MathUtils.lerp(1, scene.environmentIntensity, amount)
    street.hemi.intensity = 0.59 * amount
    if (indoorPower !== null) {
      lightDir.lerpVectors(sunlight, outDir, amount).normalize()
      sun.target.position.lerpVectors(kitchenTarget, player.pos, smoothstep(0.55 - p.y, 0, 0.48))
      sun.position.copy(sun.target.position).addScaledVector(lightDir, 2.2)
      sun.color.lerpColors(originalColor, street.sun.color, amount)
      sun.intensity = T.MathUtils.lerp(indoorPower, street.sun.intensity, amount)
      sun.shadow.needsUpdate = true
      if (p.y > 0.66) indoorPower = null
    }
  }
  function surroundings(dt: number, frame: StreetFrame) {
    local()
    street.stage.visible = p.z < 1.58
    garden.visible = p.z < 1.72
    ctx.kitchen.visible = p.z > 0.44
    visitors(dt, frame.players)
    pip.update(dt, ctx, frame)
    if (p.z < 1.62) roaches.update(dt, frame.actors)
    if (p.y < 0.6 || indoorPower !== null || lit !== 'kitchen') light()
    if (p.y < 0.24) {
      water.reflection.scissorTest = false
      water.fit()
      path.update(frame.time, p, camera)
    }
  }
  const silk = createSling(scene, hero)
  let clawTime = 0
  function cast() {
    if (weave.hidden || silk.active || player.mode !== 'ground' || net.status !== 'online') return
    silk.begin(player)
    target = null
  }
  function cross(dt: number) {
    silk.step(player, dt, name => audio.play(name))
    local()
    if (!silk.active) {
      player.useGround(path.ground)
      toast('Your first long cast!')
      learn('line')
    }
  }
  function plant(x: number, z: number) {
    player.relocate(path.ground, new V(x, 0.0052, z).add(ORIGIN), ahead)
    street.resetContacts()
    local()
    cameraHeight = startY
    hero.root.position.copy(player.pos)
    hero.root.quaternion.copy(player.orientation)
    hero.plant(player.surface)
  }
  function enter() {
    document.body.classList.add('below')
    document.body.append(ring)
    player.outside = true
    player.useGround(path.ground)
    hero.shadow = shadow
    cameraHeight = player.pos.y
    net.setStreet(true)
    weave.title = 'Cast a silk bridge and climb over the boards'
    checkpoint = 0
    stage = ''
    returning = false
    hp = 3
    immunity = 0
    street.resetContacts()
    book.reach(1)
  }
  function leave() {
    shadow.visible = false
    hero.shadow = null
    ctx.nerve(null)
    audio.route(null)
    player.outside = false
    net.setStreet(false)
    document.body.classList.remove('below')
    ring.remove()
    label.textContent = 'Weave'
    weave.title = oldTitle
    weave.hidden = true
    game.trail = ''
    returning = false
  }
  const lastPhase: RaidPhase[] = []
  function event(e: RaidEvent, ours: boolean) {
    if (e.kind === 'win') {
      if (ours) earn(25, player.pos)
      if (!found && p.z > opening - 0.05 && p.z < 0.17) toast(ours ? 'You chased it off!' : 'A spider chased one off!')
    }
    if (!ours) return
    const d = new V(e.dx, 0, e.dz)
    if (e.kind === 'bump') {
      damage(1, d)
    } else {
      audio.streetEvent('shell')
      if (player.mode === 'air') player.bounce(d.negate())
      if (e.kind === 'hit') toast('One more pounce!')
    }
  }

  const mark = new V(),
    look = new V(),
    lead = new V()
  let stage: Stretch | '' = '',
    target: T.Vector3 | null = null,
    cameraHeight = 0.0052
  function aim(bugs: RoachActor[]) {
    let best = Infinity,
      chosen: RoachActor | null = null
    for (const r of bugs) {
      if (!r.visible || !r.hp) continue
      const dx = r.x - p.x,
        dz = r.z - p.z,
        d = Math.hypot(dx, dz)
      const ahead = (-dx * Math.sin(cam.yaw) - dz * Math.cos(cam.yaw)) / Math.max(0.001, d)
      if (d > 0.132 || (d > 0.038 && ahead < 0.56) || d * (1.6 - ahead) >= best) continue
      best = d * (1.6 - ahead)
      chosen = r
    }
    if (!chosen) return null
    const dx = chosen.x - p.x,
      dz = chosen.z - p.z,
      len = Math.hypot(dx, dz)
    if (len < 0.009) return null
    return mark.set(p.x + dx * clamp(0.097 / len, 0, 1), 0.0052, p.z + dz * clamp(0.097 / len, 0, 1)).add(ORIGIN)
  }

  const closeFoot = {point: new V()} as HitPointInfo
  function floorAt(want: T.Vector3, out: T.Vector3) {
    const hit = path.ground.closestPointToPoint(want, closeFoot, 0, 0.016)
    if (!hit) return false
    out.copy(hit.point)
    return true
  }
  function visitors(dt: number, poses: StreetFrame['players']) {
    for (const [id, s] of friends)
      if (!poses.has(id)) {
        s.root.visible = s.shadow!.visible = false
        pool.push(s)
        friends.delete(id)
      }
    for (const [id, p] of poses) {
      if (!friends.has(id)) {
        const s = pool.pop() || spiderBody(scene, ctx.twin)
        dress(s, p.colour)
        friends.set(id, s)
      }
      const friend = friends.get(id)!
      const riding = silk.visitor(p.riding)
      pose(friend, dt, p.pos, p.q, p.vel, p.flight, p.charge, 0, {
        surface: floorAt,
        riding,
        grounded: !p.flight && !riding,
        roam: true,
      })
    }
  }

  let tread = 0
  const shown = new V(),
    before = new V(),
    pace = new V(),
    turned = new T.Quaternion(),
    facing = new T.Quaternion()
  function glide(dt: number) {
    if (before.distanceToSquared(player.pos) > 0.0004) {
      before.copy(player.pos)
      shown.copy(player.pos)
      turned.copy(player.orientation)
    }
    const k = clamp(accumulator * 120, 0, 1)
    pace.copy(shown)
    shown.lerpVectors(before, player.pos, k)
    facing.slerpQuaternions(turned, player.orientation, k)
    if (player.mode !== 'ground' || silk.active) pace.copy(player.vel)
    else if (dt > 0) pace.subVectors(shown, pace).divideScalar(dt).clampLength(0, player.vel.length())
    else pace.set(0, 0, 0)
  }
  function story(dt: number, time: number) {
    const {x, z} = p
    if (!found && pip.arrived && p.distanceTo(NEST) < 0.061) {
      found = true
      pip.settle()
      book.reach(7)
      game.wave = 1.65
      learn('nest')
      hp = 3
      greeting = 2
      audio.streetEvent('home')
      toast('Pip waved twice. You waved back.')
    }
    if (greeting > 0 && (greeting -= dt) <= 0 && book.gems !== 7)
      toast('A glint in the stones to the right of Pip’s leaf…', false, 3200)
    if (!clue && z < 0.17 && z > -0.31 && x > 0.052) {
      clue = true
      toast('Dodge the rush. Two pounces chase a roach off.', false, 2600)
    }
    collect(p, time)
    if (z > opening) checkpoint = 0
    if (z <= refuge + 0.02 && z >= refuge - 0.08 && player.mode === 'ground') checkpoint = 1
    if (z < 1.635) book.reach(2)
    if (z < 0.485) book.reach(3)
    if (z < 0.11) book.reach(4)
    if (z < opening) book.reach(5)
    if (checkpoint) book.reach(6)
    const [next] = letter(p, found, reunited)
    if (stage !== next) {
      stage = next
      game.trail = next
    }
    weave.hidden = !(Math.hypot(x - 0.036, z - 1.214) < 0.062 && !silk.active)
    if (!weave.hidden) {
      weave.disabled = false
      label.textContent = 'Cast silk'
      weave.querySelector('small')!.hidden = true
    }
    game.wave = Math.max(0, (game.wave || 0) - dt)
  }
  let accumulator = 0,
    arm = 1
  const eye = new V(),
    sample = new V(),
    offset = new V()
  function orbit(dt: number) {
    eye.subVectors(camera.position, ORIGIN)
    offset.subVectors(eye, p)
    let clear = 1
    for (let i = 1; i <= 22; i++) {
      const k = i / 22
      sample.copy(p).addScaledVector(offset, k)
      const x = sample.x,
        z = sample.z
      constrain(sample, p.z + (offset.z * (i - 1)) / 22, shoes, true)
      pip.resolve(sample, true)
      if (Math.abs(sample.x - x) + Math.abs(sample.z - z) + Math.abs(sample.y - p.y - offset.y * k) > 0.00001) {
        clear = (i - 1) / 22
        break
      }
    }
    arm = Math.min(clear, damp(arm, clear, 11, dt))
    if (arm < 1) {
      camera.position.copy(player.pos).addScaledVector(offset, Math.max(0.055, arm))
      camera.position.y += 0.062 * (1 - arm)
      sample.subVectors(camera.position, ORIGIN)
      constrain(sample, p.z, shoes, true)
      pip.resolve(sample, true)
      camera.position.copy(sample).add(ORIGIN)
      look.lerp(player.pos, 1 - arm)
    }
    pipeView(p, camera.position, ORIGIN, dt)
  }
  function update(dt: number) {
    const frame = net.streetView(),
      playing = game.screen === 'play' && net.status === 'online'
    local()
    underfoot()
    const t = frame.time
    if (playing) {
      immunity = Math.max(0, immunity - dt)
      if (!hp && immunity < 1.55) hp = 3
      for (const e of frame.events) if (p.z < 0.16) event(e, e.id === net.me)
      for (let i = 0; i < frame.actors.length; i++) {
        const a = frame.actors[i]
        if (a.phase !== lastPhase[i] && (a.phase === 'windup' || a.phase === 'flee'))
          audio.streetEvent('scuttle', a.x - p.x, a.z - p.z)
        lastPhase[i] = a.phase
      }
      accumulator += dt
      while (accumulator >= 1 / 120) {
        const last = p.z
        before.copy(player.pos)
        turned.copy(player.orientation)
        if (silk.active) cross(1 / 120)
        else {
          target = player.charging ? aim(frame.actors) : null
          if (player.mode === 'ground') player.plan(input, cam.yaw, target)
          player.update(1 / 120, input, cam.yaw)
          const rise = player.pos.y
          constrain(local(), last, shoes)
          resolveRoaches(p, frame.actors, player.leaping)
          pip.resolve(p)
          if (p.y + ORIGIN.y < rise - 0.000001 && player.vel.y > 0) player.vel.y = 0
          if (inDrain(p)) {
            plant(Math.sign(p.x) * 1.4, checkpoint ? refuge : opening)
            skipUntil = t + 0.75
          } else {
            player.pos.copy(p).add(ORIGIN)
            if (
              hemCrossed(p, last) &&
              player.mode === 'ground' &&
              input.y * Math.cos(cam.yaw) + input.x * Math.sin(cam.yaw) < -0.05
            ) {
              returning = true
              accumulator = 0
              break
            }
          }
        }
        accumulator -= 1 / 120
      }
    }
    const angle = cam.yaw,
      pitch = clamp(cam.pitch, 0.06, 1.15)
    const distance = camera.aspect < 1 ? 0.099 : 0.082
    const fov = camera.aspect < 1 ? 73 : 58
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const streetView = smoothstep(-p.z, 0.25, 0.52) * (1 - smoothstep(-p.z, 1.62, 1.79))
    cameraHeight = damp(cameraHeight, player.pos.y, 18, dt)
    lead.set(-Math.sin(angle), 0, -Math.cos(angle))
    const height = pitch + streetView * 0.28
    camera.position
      .set(player.pos.x, cameraHeight, player.pos.z)
      .addScaledVector(lead, -distance * (1 + streetView * 0.53))
    camera.position.y += distance * height * (1 + streetView * 0.9)
    look.set(player.pos.x, cameraHeight, player.pos.z).addScaledVector(lead, 0.034 + streetView * 0.036)
    const overhead = gardenView(p)
    if (overhead) {
      eye.copy(player.pos).addScaledVector(lead, -0.028)
      eye.y += 0.15
      camera.position.lerp(eye, overhead)
      look.lerp(player.pos, overhead)
    }
    orbit(dt)
    camera.lookAt(look)
    camera.updateMatrixWorld()
    surroundings(dt, frame)
    const steppedOn = street.stage.visible && street.update(t, dt, p)
    if (playing && steppedOn && !silk.active && t > skipUntil) {
      damage(2, new V(steppedOn.sign, 0, 0))
    }
    if (playing) story(dt, t)
    ctx.nerve(p.z < 0.22 && p.z > -1.76 ? {most: 3, left: hp, safe: immunity > 0} : null)
    audio.route(p, cam.yaw, playing, t, player.vel.length())
    if (returning) {
      leave()
      return true
    }
    hurt = Math.max(0, hurt - dt)
    const riding = player.streamRide
    const bracing = player.charging ? smoothstep(player.ready, 0, 0.14) : 0
    glide(playing ? dt : 0)
    pose(
      hero,
      playing ? dt : 0,
      shown,
      facing,
      pace,
      player.mode === 'air' ? player.airTime / Math.max(0.02, player.flight) : 0,
      silk.active ? 0 : player.charge,
      !silk.active && game.wave! > 0 ? 1 : 0,
      {
        grounded: !riding && (player.mode === 'ground' || player.mode === 'push'),
        push: player.mode === 'push',
        near: player.near,
        hurt,
        open: player.open,
        surface: player.foothold,
        riding,
        crouch: silk.active ? silk.brace * 0.72 : clamp(Math.max(bracing, player.landing), 0, 1),
        ready: silk.active ? 0 : bracing,
        roam: true,
      },
    )
    tread += dt
    if (hero.stride.taken() && playing && tread > 0.05 && pace.length() > 0.02) {
      tread = 0
      audio.play('step', clamp(pace.length() / 0.19, 0, 1))
    }
    silk.draw(playing ? dt : 0)
    if (playing && riding) {
      clawTime += dt
      if (hero.gait.taken() && clawTime > 0.055) {
        clawTime = 0
        audio.play('claw', 0.5)
      }
    }
    ring.hidden = !player.charging
    if (player.charging) {
      ring.classList.toggle('lock', !!target)
      pin(ring, target || player.aim, camera, target ? 0.011 : 0.001)
    }
  }
  const ready = new Set<T.Texture>()
  scene.traverse((o: Clad) => {
    if (!o.material) return
    for (const m of ([] as Palette[]).concat(o.material))
      for (const t of Object.values(m)) if (t?.isTexture && !t.isRenderTargetTexture) ready.add(t)
  })
  performance.mark?.('way: built')
  let sent = 0
  for (const t of ready) {
    await rest()
    lens.renderer.initTexture(t)
    ;(t.userData as Sent).sent?.()
    onPart(0.7 + (0.05 * ++sent) / ready.size)
  }
  const meshes = [scene, ...pip.parts].flatMap(drawables)
  let drawn = 0
  const kinds = new Map<T.Material, Drawable[]>()
  for (const o of meshes)
    for (const m of ([] as T.Material[]).concat(o.material)) kinds.set(m, [...(kinds.get(m) ?? []), o])
  performance.mark?.('way: pictures')
  const lots = [...kinds.values()].flatMap(list => {
    const cast = list.filter(o => o.castShadow && !Array.isArray(o.material))
    return cast.length ? [list, cast.map(caster)] : [list]
  })
  for (const all = lots.length; lots.length; onPart(0.75 + 0.2 * (1 - lots.length / all))) {
    await lens.warm(compileView(lots.splice(0, hurried() ? 10 : 3).flat()), () => {}, ctx.pause)
    await rest()
  }
  performance.mark?.('way: shaders')
  await lens.rehearse(meshes, [...daylight.lights, ...ctx.lamps.all], scene.background as T.Texture | null, ctx.pause, {
    shadows: true,
    most: () => (hurried() ? 22 : 8),
    tell: () => onPart(0.95 + (0.05 * ++drawn) / meshes.length),
  })
  await rest()
  performance.mark?.('way: drawn')
  water.fit()
  street.stage.visible = garden.visible = false
  for (const part of [street.stage, garden]) {
    const go = part.updateMatrixWorld
    part.updateMatrixWorld = function (force) {
      if (this.visible) go.call(this, force)
    }
  }
  const gap = new V(0, 0.06, 1.68).add(ORIGIN),
    at = new V()
  const seen = () => at.copy(gap).project(camera).z < 1 && Math.abs(at.x) < 1.3 && Math.abs(at.y) < 1.3
  for (let i = 0; i < 600 && !hurried() && seen(); i++) await ctx.pause()
  await rest()
  scene.visible = true
  path.installed(true)
  undo.push(() => path.installed(false))
  pip.arrive(hurried() ? WAIT + 0.24 : 0.3)
  return {
    enter,
    update,
    cast,
    get crossing() {
      return silk.active
    },
    camera,
    scene: world,
    root: scene,
    street,
    reflection: water.reflection,
    ground: path.ground,
    get stage() {
      return stage
    },
    idle(dt: number) {
      surroundings(dt, net.streetView())
    },
    reflect() {
      if (p.y < 0.24) water.reflect(mirrorHidden, path.surfaces, street.stage.visible && street.road.plane.visible)
    },
    exposure() {
      return T.MathUtils.lerp(1.48, 1.04, smoothstep(-p.z, -0.76, -0.22))
    },
    dispose: clear,
  }
}

export type WayDown = Awaited<ReturnType<typeof loadPath>>

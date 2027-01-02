import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {get} from '../fetch.ts'
import {PHONE} from '../phone.ts'
import {createActor} from './actor.ts'
import {fourBones} from './bones.ts'
import {solid} from './plan.ts'
import {createLooks, loadLooks, restoreLooks} from './looks.ts'
import {withMeshopt} from '../world.ts'
import {loadProbes} from './probes.ts'
import {createProp} from './prop.ts'
import {createCast, createShade, createSoles} from './shade.ts'
import type {Shoe} from '../../adventure/travel.ts'
import type {Triple} from '../light.ts'
import type {Actor, Tool} from './actor.ts'
import type {Drawn, Part, Plain} from './bones.ts'
import type {Garment, Looks} from './looks.ts'
import type {Prop} from './prop.ts'
import type {Cast, Shade, Soles} from './shade.ts'

export interface CookOptions {
  scene: T.Scene
  renderer: T.WebGLRenderer
  swatter: Tool
  room?: T.Object3D
  phone?: boolean
  toSun?: Triple
  random?: () => number
  lean?: () => boolean
}
export interface CookView {
  actor: Actor
  prop: Prop
  soles: Soles
  cast: Cast
  group: T.Group
  looks: Looks
  shade: Shade
  skins: [skin: Drawn, joint: string][]
  shown: number
  on?: boolean
}

export const TO_SUN: Triple = [-0.362405, 0.45399, -0.813975]
const breathe = () => new Promise<void>(r => setTimeout(r)),
  CASTS = new Set<Garment>(['arms', 'shirt']),
  REACH: Record<Garment, [joint: string, radius: number]> = {
    arms: ['Spine2', 0.95],
    shirt: ['Spine1', 0.8],
    tee: ['Spine2', 0.4],
    head: ['Head', 0.3],
    hair: ['Head', 0.3],
    trousers: ['Pelvis', 1.05],
    felt: ['Pelvis', 1.3],
    sole: ['Pelvis', 1.3],
    cuff: ['Pelvis', 1.3],
    sock: ['Pelvis', 1.3],
    mug: ['L_Hand', 0.2],
    coffee: ['L_Hand', 0.2],
  }

export function createCook({
  scene,
  renderer,
  swatter,
  room = scene,
  phone = PHONE,
  toSun = TO_SUN,
  random,
  lean = () => phone,
}: CookOptions) {
  let gone = false,
    cook: CookView | null = null,
    textures: Record<string, T.CompressedTexture> | null = null,
    loadingPictures: Promise<void> | null = null,
    restoreTurn = 0,
    restoring: Promise<void> = Promise.resolve()
  const undo: (() => void)[] = []
  let swept = false,
    building = false
  const alive = () => !gone,
    from = 'data/cook/' + (phone ? 'phone/' : ''),
    at = (p: string) => new URL(p, document.baseURI).href
  const sweep = () => {
    swept = true
    textures = null
    while (undo.length)
      try {
        undo.pop()!()
      } catch (e) {
        console.warn(e)
      }
  }
  async function load() {
    const [file, probes] = await Promise.all([
      get(at(from + 'cook.glb'), {priority: 'low'}),
      loadProbes(at('data/cook/probes.bin')).then(p => {
        if (swept) p.dispose()
        else undo.push(p.dispose)
        return p
      }),
    ])
    if (gone) return false
    const gltf = await withMeshopt(() => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file, ''))
    if (gone) return false
    await breathe()
    const loadPictures = loadLooks({renderer, from, alive, breathe})
    loadingPictures = loadPictures.then(
      p => {
        if (!gone) textures = p
      },
      () => {},
    )
    const pictures = await loadPictures
    if (gone) {
      for (const t of Object.values(pictures)) t.dispose()
      return false
    }
    const sun = new T.Vector3(...toSun).normalize(),
      shade = createShade(renderer, sun, phone ? 512 : 1024),
      looks = createLooks(pictures, {toSun: sun, self: shade.uniforms, probes: probes.uniforms})
    undo.push(shade.dispose, looks.dispose)
    const actor = createActor(gltf, swatter, {random}),
      prop = createProp(swatter, looks.tool),
      soles = createSoles(),
      cast = createCast(scene, shade, phone ? 5 : 9),
      group = new T.Group()
    group.name = 'cook'
    undo.push(cast.dispose, soles.dispose, prop.dispose)
    group.add(actor.body.root, prop.group, soles.group, cast.group)
    const skins: CookView['skins'] = []
    const depth = fourBones(new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking}), 'cook depth')
    undo.push(() => depth.dispose())
    let bones: T.Skeleton | null = null
    const same = (a: T.Skeleton, b: T.Skeleton) =>
      a.bones.length === b.bones.length &&
      a.bones.every((x, i) => x === b.bones[i]) &&
      a.boneInverses.every((x, i) => x.equals(b.boneInverses[i]))
    actor.body.root.traverse((o: Part) => {
      if (!o.isMesh) return
      if (o.isSkinnedMesh) {
        bones ??= o.skeleton
        if (o.skeleton !== bones && same(o.skeleton, bones)) {
          o.skeleton.dispose()
          o.skeleton = bones
        }
      }
      const name = LOOK(o.name)
      o.material.dispose?.()
      o.material = looks.materials[name]
      o.receiveShadow = true
      o.castShadow = CASTS.has(name)
      if (o.castShadow && o.isSkinnedMesh) o.customDepthMaterial = depth
      o.boundingSphere = new T.Sphere(new T.Vector3(), REACH[name][1])
      skins.push([o, REACH[name][0]])
      if (name !== 'coffee' && name !== 'hair') shade.add(o)
      undo.push(() => {
        o.geometry.dispose()
        o.skeleton?.dispose()
      })
    })
    for (const o of prop.group.children as Plain[]) shade.add(o)
    cook = {actor, prop, soles, cast, group, looks, shade, skins, shown: 0}
    actor.update(0)
    place()
    const eye = new T.PerspectiveCamera(),
      like = new T.WebGLRenderTarget(4, 4, {type: T.HalfFloatType}),
      was = renderer.getRenderTarget()
    renderer.setRenderTarget(like)
    let built: Promise<T.Object3D>
    building = true
    try {
      built = renderer.compileAsync(group, eye, scene)
    } finally {
      renderer.setRenderTarget(was)
    }
    await built.finally(() => {
      building = false
      like.dispose()
    })
    if (gone) return false
    room.add(group)
    undo.push(() => group.removeFromParent())
    prop.take()
    cook.on = true
    return true
  }
  const LOOK = (name: string) =>
      (Object.keys(REACH) as Garment[]).find(k => name === k || name.startsWith(k + '_')) ?? 'shirt',
    middle = new T.Vector3(),
    v = new T.Vector3()
  function place() {
    const {actor, prop, soles, cast, looks, skins} = cook!
    cast.follow(cook!.shown)
    prop.follow(actor.prop, actor.rise)
    soles.follow(actor.ground.feet, cook!.shown)
    looks.shown.value = cook!.shown
    for (const [o, joint] of skins) o.worldToLocal(actor.body.at(joint, o.boundingSphere!.center))
  }
  let turn = false
  const shoes: Shoe[] = []
  const ready = load().then(
    ok => {
      if (!ok) sweep()
      return ok
    },
    e => {
      sweep()
      cook = null
      if (gone) return false
      throw e
    },
  )
  ready.catch(() => {})
  return {
    ready,
    update(dt: number) {
      if (gone || !cook?.on) return
      cook.actor.update(dt)
      cook.shown = Math.min(1, cook.shown + Math.min(dt, 0.1) * 1.6)
      place()
      cook.group.updateMatrixWorld(true)
      if (!lean() || (turn = !turn) || swatter.phase === 'slam')
        cook.shade.shoot(cook.actor.body.at('Spine1', middle).lerp(cook.actor.body.at('Pelvis', v), 0.5))
    },
    restore(goesOn = () => {}) {
      const mine = ++restoreTurn
      const run = restoring.then(async () => {
        if (gone || mine !== restoreTurn) return
        if (loadingPictures) await loadingPictures
        if (gone || mine !== restoreTurn || !textures) return
        try {
          await restoreLooks({
            renderer,
            from,
            pictures: textures,
            alive: () => !gone && mine === restoreTurn,
            breathe,
            goesOn,
          })
        } catch (e) {
          console.error(e)
        }
      })
      restoring = run
      return run
    },
    dispose() {
      if (gone) return
      gone = true
      restoreTurn++
      if (!building) sweep()
      cook = null
    },
    get shoes() {
      return solid(cook?.on && room.visible ? cook.actor.ground.feet : [], shoes)
    },
    get view() {
      return cook
    },
  }
}

export type Cook = ReturnType<typeof createCook>

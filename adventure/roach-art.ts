// The same CK rig and gait as Cockroach Simulator. Distances below are metres.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {lit} from '../src/light.ts'
import {createGait, SCALE, CENTER} from './roach-gait.ts'
import {contactPatches} from './contact.ts'
import {small} from './picture.ts'
import {withMeshopt} from '../src/world.ts'
import {ownSkin} from './street/walker-skin.ts'
import type {Closable} from './picture.ts'
import type {RoachActor} from './raiders.ts'
import type {Part, Skinned} from './street/skin.ts'

type RoachModel = {scene: T.Group; clip: T.AnimationClip}
type MaterialValue = T.Texture | {isTexture?: undefined} | null | undefined
type Source = {users: number; ready: Promise<RoachModel>}

const sources = new Map<string, Source>()

async function read(url: string): Promise<RoachModel> {
  const loader = small(new GLTFLoader()).setMeshoptDecoder(MeshoptDecoder)
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 60000)
    try {
      const response = await fetch(url, {signal: controller.signal})
      if (!response.ok) throw new Error(`Cockroach model unavailable (${response.status})`)
      const data = await response.arrayBuffer()
      const {scene, animations} = await withMeshopt(() => loader.parseAsync(data, ''))
      return {scene, clip: animations[0]}
    } catch (e) {
      if (attempt) throw e
    } finally {
      clearTimeout(timeout)
    }
  }
}

function borrow(url: string) {
  let source = sources.get(url)
  if (!source) {
    source = {users: 0, ready: read(url)}
    sources.set(url, source)
    source.ready.catch(() => {
      if (sources.get(url) === source) sources.delete(url)
    })
  }
  source.users++
  return {
    ready: source.ready,
    release() {
      if (--source.users) return
      if (sources.get(url) === source) sources.delete(url)
      source.ready.then(
        ({scene}) => {
          scene.traverse((o: Part) => {
            if (!o.isMesh) return
            o.geometry.dispose()
            o.skeleton?.dispose()
            for (const map of new Set(
              (Object.values(o.material) as MaterialValue[]).filter(t => t?.isTexture) as T.Texture[],
            )) {
              map.dispose()
              ;(map.image as Closable)?.close?.()
            }
            o.material.dispose()
          })
        },
        () => {},
      )
    },
  }
}

function shell(source: T.MeshStandardMaterial) {
  const m = source.clone()
  for (const t of [m.map, m.normalMap, m.roughnessMap]) t!.anisotropy = 16
  m.metalness = 0.08
  m.roughness = 0.82
  m.color.setRGB(0.52, 0.88, 0.73)
  m.emissive.setHex(0)
  m.emissiveIntensity = 0
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec3 shell = diffuseColor.rgb;
      diffuseColor.rgb = vec3(shell.r*.69 + shell.g*.11, shell.r*.147 + shell.g*.48, shell.r*.043 + shell.b*.51);
    `,
    )
  }
  lit(m)
  m.customProgramCacheKey = () => 'roach-shell'
  return m
}

function reach(body: Skinned) {
  const box = new T.Box3(),
    corner = new T.Vector3()
  for (let i = 0; i < body.geometry.attributes.position.count; i += 7)
    box.expandByPoint(body.getVertexPosition(i, corner))
  const sphere = box.getBoundingSphere(new T.Sphere())
  sphere.radius *= 1.35
  return sphere
}

function raider({scene, clip}: RoachModel, index: number, stage: T.Object3D) {
  const root = new T.Group(),
    model = clone(scene)
  const body = model.getObjectByProperty('isSkinnedMesh', true) as Skinned
  root.name = 'Crumb raider ' + (index + 1)
  root.visible = false
  model.scale.setScalar(SCALE)
  model.position.z = CENTER * SCALE
  body.material = shell(body.material)
  body.castShadow = body.receiveShadow = true
  const gait = createGait(model, body, clip, index)
  const shadow = contactPatches(stage, 9),
    center = new T.Vector3()
  root.add(model)
  gait.update(0, 0, 0)
  body.boundingSphere = reach(body)
  const skin = ownSkin(body)
  function update(dt: number, actor: RoachActor | undefined, origin: T.Vector3) {
    root.visible = !!actor?.visible && actor.phase !== 'away'
    if (!root.visible) {
      shadow.mesh.visible = false
      gait.reset()
      return
    }
    const {x, y, z, yaw, speed} = actor!
    root.position.set(x, y, z)
    root.rotation.y = yaw
    gait.update(dt, speed, origin.y + y, actor)
    skin.pose()
    shadow.mesh.count = 0
    for (let j = -1; j <= 1; j++) {
      center.set(0, 0, j * 0.0105).applyMatrix4(root.matrix)
      shadow.add(center, 0, j ? 0.0135 : 0.016, 0.8, 0.01, y)
    }
    for (const {pad} of gait.legs) {
      center.copy(pad).sub(origin)
      shadow.add(center, center.y - y, 0.0033, 0.96, 0.0011, y)
    }
    shadow.finish()
  }
  function dispose() {
    root.removeFromParent()
    gait.dispose()
    shadow.dispose()
    skin.dispose()
    body.skeleton.dispose()
  }
  return {root, update, dispose}
}

export function createRoachArt(scene: T.Object3D) {
  const source = borrow(new URL('street/roach.glb', document.baseURI).href),
    actors: ReturnType<typeof raider>[] = []
  const origin = new T.Vector3()
  let disposed = false
  const ready = source.ready.then(model => {
    if (disposed) return
    for (let i = 0; i < 2; i++) {
      const actor = raider(model, i, scene)
      actors.push(actor)
      scene.add(actor.root)
    }
  })
  return {
    ready,
    update(dt: number, poses: RoachActor[]) {
      scene.getWorldPosition(origin)
      for (let i = 0; i < actors.length; i++) actors[i].update(dt, poses[i], origin)
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const actor of actors) actor.dispose()
      actors.length = 0
      source.release()
    },
  }
}

export type RoachArt = ReturnType<typeof createRoachArt>

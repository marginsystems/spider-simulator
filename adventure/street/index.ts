// Adapted from Margin Systems' Cockroach Simulator, 07021e1. See street/credits.txt.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {crowd, shadows} from './crowd.ts'
import {street, wet} from './road.ts'
import {waterFX, dress} from './dressing.ts'
import {tarmac} from './tarmac.ts'
import {loadProbes, lightActors} from './probes.ts'
import {picture, small} from '../picture.ts'
import {withMeshopt} from '../../src/world.ts'
import type {Closable, Rest, Size, Tally} from '../picture.ts'
import type {Place} from '../raiders.ts'
import type {Part} from './skin.ts'

export {lightActors, wet}

type Stage = T.Group & {userData: {step?: (dx: number, dz: number) => void}}
export type Surroundings = T.Object3D &
  Partial<
    Pick<
      T.Scene,
      | 'background'
      | 'backgroundBlurriness'
      | 'backgroundIntensity'
      | 'backgroundRotation'
      | 'environment'
      | 'environmentIntensity'
      | 'environmentRotation'
      | 'fog'
    >
  >

interface StreetOptions {
  scene: Surroundings
  renderer: T.WebGLRenderer
  camera: T.PerspectiveCamera
  reflection: T.WebGLRenderTarget
  hemi?: T.HemisphereLight
  rest?: Rest
  tally?: Tally
}

export function skyCube(renderer: T.WebGLRenderer, panorama: T.Texture) {
  panorama.mapping = T.EquirectangularReflectionMapping
  panorama.colorSpace = T.SRGBColorSpace
  const image = panorama.image as ({height: number} & Closable) | null | undefined
  const cube = new T.WebGLCubeRenderTarget(image!.height, {depthBuffer: false})
  try {
    cube.fromEquirectangularTexture(renderer, panorama)
  } catch (e) {
    cube.dispose()
    throw e
  } finally {
    panorama.dispose()
    image?.close?.()
    panorama.image = null
  }
  return cube
}

function releaseTexture(texture: T.Texture | null | undefined) {
  if (!texture) return
  texture.dispose()
  ;(texture.image as Closable)?.close?.()
  texture.image = null
}

async function loadStreet(tally?: Tally) {
  const asset = (name: string) => new URL('street/' + name, document.baseURI).href
  const gltf = small(new GLTFLoader()).setMeshoptDecoder(MeshoptDecoder)
  const image = (name: string, size?: Size, most?: number) => picture(asset(name), {flip: true, size, most, tally})
  const model = async (name: string) => (await gltf.loadAsync(asset(name), tally?.(name))).scene
  const motion = async () => {
    const response = await fetch(asset('walk.bin'))
    if (!response.ok) throw new Error('Walking motion unavailable')
    return response.arrayBuffer()
  }
  const [probes, ground, sky, hdr, [cast, shoes, props], walk] = await Promise.all([
    loadProbes(asset('crossing.bin')),
    Promise.all(
      ['Diffuse', 'nor_gl', 'arm', 'light'].map(n => image(n + (n === 'arm' || n === 'nor_gl' ? '.avif' : '.webp'))),
    ),
    image('london.webp', [4096, 2048]),
    new HDRLoader().loadAsync(asset('sky.hdr')),
    withMeshopt(() =>
      Promise.all([
        model('civilians.glb'),
        model('footwear.glb'),
        Promise.all(['chips.glb', 'can_rusted.gltf', 'trashbag.gltf', 'street_lamp_01.gltf'].map(model)),
      ]),
    ),
    motion(),
  ])
  return {probes, ground, sky, hdr, cast, shoes, walk, props}
}

export async function createStreet({
  scene,
  renderer,
  camera,
  reflection,
  hemi = new T.HemisphereLight(0xb6d6ff, 0xbba094, 0.59),
  rest = () => {},
  tally,
}: StreetOptions) {
  const asset = (name: string) => new URL('street/' + name, document.baseURI).href
  const loadSky = () => picture(asset('london.webp'), {flip: true, size: [4096, 2048]})
  const {probes, ground, sky, hdr, cast, shoes, walk, props} = await loadStreet(tally)
  let skyTarget: T.WebGLCubeRenderTarget | null = null
  let disposed = false
  try {
    await rest()
    skyTarget = skyCube(renderer, sky)
    hdr.mapping = T.EquirectangularReflectionMapping
    scene.background = skyTarget.texture
    scene.backgroundBlurriness = 0
    scene.environment = hdr
    scene.environmentIntensity = 0.56
    scene.backgroundIntensity = 0.91
    scene.backgroundRotation ??= new T.Euler()
    scene.environmentRotation ??= new T.Euler()
    scene.backgroundRotation.y = scene.environmentRotation.y = 2.58
    scene.fog = new T.FogExp2(0xc8d4db, 0.053)
    const sun = new T.DirectionalLight(0xffdfb2, 2.15)
    const offset = new T.Vector3(-2.9, 3.65, -4.5)
    sun.position.copy(offset)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, {left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.15, far: 11})
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias = 0.00085
    sun.shadow.bias = -0.00014
    sun.shadow.radius = 2
    const stage: Stage = new T.Group()
    stage.name = 'Street'
    scene.add(stage)
    if (!hemi.parent) stage.add(hemi)
    const origin = new T.Vector3()
    const road = street(stage, ground, reflection)
    tarmac(road.plane.material)
    const shadow = shadows(stage)
    const drops = waterFX(stage)
    await rest()
    const litter = dress(stage, props, shadow)
    const fixtures = [...stage.children]
    await rest()
    let clock = 0,
      lastWet = false,
      travel = 0
    const previous = new T.Vector3()
    const fx = {
      step(dx: number, dz: number) {
        stage.userData.step?.(dx, dz)
      },
      splash(x: number, z: number, big: boolean, sign: number, width: number, roll?: boolean) {
        road.splash(x, z, clock, big, Math.PI / 2, width)
        drops.burst(x, z, big, sign, width, roll)
      },
    }
    const walkers = await crowd(stage, cast, walk, shadow, fx, shoes, rest)
    await rest()
    const sightline = {value: new T.Vector4()}
    lightActors(stage, probes, sightline)
    const anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy())
    stage.traverse((o: Part) => {
      if (!o.material?.isMeshStandardMaterial) return
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const) {
        const map = o.material[key]
        if (map) map.anisotropy = anisotropy
      }
    })

    function splash(x: number, z: number, heading = 0) {
      if (!wet(x, z)) return
      road.splash(x, z, clock, false, heading)
      drops.burst(x, z, false)
    }
    function update(time: number, dt: number, p: Place) {
      clock = time
      stage.getWorldPosition(origin)
      hemi.position.set(0, 1, 0)
      if (hemi.parent === stage) hemi.position.sub(origin)
      const hit = walkers.advance(time, p)
      walkers.present(camera)
      sightline.value.set(p.x, p.y + 0.005, p.z, 0.038)
      const touching = p.y < 0.009 && wet(p.x, p.z)
      if (touching) {
        const dx = p.x - previous.x,
          dz = p.z - previous.z
        travel += Math.hypot(dx, dz)
        if (!lastWet || travel >= 0.025) {
          splash(p.x, p.z, Math.atan2(dx, dz))
          travel = 0
        }
      } else travel = 0
      lastWet = touching
      previous.copy(p)
      drops.tick(dt)
      litter(p)
      road.update(clock, renderer.domElement.width, renderer.domElement.height)
      return hit
    }
    async function restoreSky() {
      if (disposed) return null
      const fresh = await loadSky().catch(loadSky)
      if (disposed) {
        releaseTexture(fresh)
        return null
      }
      const next = skyCube(renderer, fresh)
      const old = skyTarget
      skyTarget = next
      scene.background = next.texture
      old?.dispose()
      return {old: old?.texture ?? null, next: next.texture}
    }
    function dispose() {
      if (disposed) return
      disposed = true
      if (skyTarget && scene.background === skyTarget.texture) scene.background = null
      skyTarget?.dispose()
      skyTarget = null
      releaseTexture(road.light)
    }
    return {
      update,
      stage,
      fixtures,
      hemi,
      sun,
      road,
      probes,
      splash,
      restoreSky,
      dispose,
      warning: walkers.warning,
      resetContacts: walkers.resetContacts,
      setGroundVisible(visible: boolean) {
        road.plane.visible = visible
      },
    }
  } catch (e) {
    releaseTexture(sky)
    releaseTexture(ground[3])
    if (skyTarget && scene.background === skyTarget.texture) scene.background = null
    skyTarget?.dispose()
    skyTarget = null
    throw e
  }
}

export type Street = Awaited<ReturnType<typeof createStreet>>

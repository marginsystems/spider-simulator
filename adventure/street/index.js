// Adapted from Margin Systems' Cockroach Simulator, 07021e1. See street/credits.txt.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {crowd, shadows} from './crowd.js'
import {street, wet} from './road.js'
import {waterFX, dress} from './dressing.js'
import {loadProbes, lightActors} from './probes.js'

export {lightActors, wet}

async function loadStreet() {
  const asset = name => new URL('street/' + name, document.baseURI).href
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const images = new T.TextureLoader()
  const model = async name => (await gltf.loadAsync(asset(name))).scene
  const motion = async () => {
    const response = await fetch(asset('walk.bin'))
    if (!response.ok) throw new Error('Walking motion unavailable')
    return response.arrayBuffer()
  }
  const [probes, ground, sky, hdr, cast, shoes, walk, props] = await Promise.all([
    loadProbes(asset('crossing.bin')),
    Promise.all(['Diffuse', 'nor_gl', 'arm', 'light'].map(n => images.loadAsync(asset(n + (n==='arm'||n==='nor_gl'?'.avif':'.webp'))))),
    images.loadAsync(asset('london.webp')),
    new HDRLoader().loadAsync(asset('sky.hdr')),
    model('civilians.glb'), model('footwear.glb'), motion(),
    Promise.all(['chips.glb', 'can_rusted.gltf', 'trashbag.gltf', 'street_lamp_01.gltf'].map(model))
  ])
  if (sky.image.width !== 4096 || sky.image.height !== 2048) throw new Error('Expected 4K Urban Street panorama')
  return {probes, ground, sky, hdr, cast, shoes, walk, props}
}

export async function createStreet({scene, renderer, camera, reflection}) {
  const {probes, ground, sky, hdr, cast, shoes, walk, props} = await loadStreet()
  sky.mapping = hdr.mapping = T.EquirectangularReflectionMapping
  sky.colorSpace = T.SRGBColorSpace
  scene.background = sky
  scene.backgroundBlurriness = 0
  scene.environment = hdr
  scene.environmentIntensity = .56
  scene.backgroundIntensity = .91
  // The continuous route can be a translated Group. Keep the environment
  // settings here so the owning Scene can blend them as it approaches.
  scene.backgroundRotation ??= new T.Euler()
  scene.environmentRotation ??= new T.Euler()
  scene.backgroundRotation.y = scene.environmentRotation.y = 2.58
  scene.fog = new T.FogExp2(0xc8d4db, .053)
  const sun = new T.DirectionalLight(0xffdfb2, 2.15)
  const offset = new T.Vector3(-2.9, 3.65, -4.5)
  sun.position.copy(offset)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: .15, far: 11})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = .00085
  sun.shadow.bias = -.00014
  sun.shadow.radius = 2
  const stage = new T.Group()
  stage.name = 'Street'
  scene.add(stage)
  // Keep the reference sun detached. The kitchen's sun casts across both.
  const hemi = new T.HemisphereLight(0xb6d6ff, 0xbba094, .59)
  stage.add(hemi)
  const origin = new T.Vector3()
  const road = street(stage, ground, reflection)
  const shadow = shadows(stage)
  const drops = waterFX(stage)
  dress(stage, props, shadow)
  let clock = 0, lastWet = false, travel = 0
  const previous = new T.Vector3()
  const fx = {
    step(dx,dz){stage.userData.step?.(dx,dz)},
    splash(x, z, big, sign, width, roll) {
      road.splash(x, z, clock, big, Math.PI / 2, width)
      drops.burst(x, z, big, sign, width, roll)
    }
  }
  const walkers = crowd(stage, cast, walk, shadow, fx, shoes)
  const sightline = {value: new T.Vector4()}
  lightActors(stage, probes, sightline)
  const anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy())
  stage.traverse(o => {
    if (!o.material?.isMeshStandardMaterial) return
    for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
      const map = o.material[key]
      if (map) map.anisotropy = anisotropy
    }
  })

  function splash(x, z, heading = 0) {
    if (!wet(x, z)) return
    road.splash(x, z, clock, false, heading)
    drops.burst(x, z, false)
  }
  function update(time, dt, p) {
    clock = time
    stage.getWorldPosition(origin)
    // Three uses the light's world position as the sky direction.
    hemi.position.set(0,1,0)
    if(hemi.parent===stage)hemi.position.sub(origin)
    const hit = walkers.advance(time, p)
    walkers.present(camera)
    sightline.value.set(p.x, p.y + .005, p.z, .038)
    const touching = p.y < .009 && wet(p.x, p.z)
    if (touching) {
      const dx = p.x - previous.x, dz = p.z - previous.z
      travel += Math.hypot(dx, dz)
      if (!lastWet || travel >= .025) {
        splash(p.x, p.z, Math.atan2(dx, dz))
        travel = 0
      }
    } else travel = 0
    lastWet = touching
    previous.copy(p)
    drops.tick(dt)
    // gl_FragCoord belongs to the main framebuffer, even if the mirror is supersampled.
    road.update(clock, renderer.domElement.width, renderer.domElement.height)
    road.clipMirror(camera)
    return hit
  }
  return {update, stage, hemi, sun, road, probes, splash, warning: walkers.warning,
    resetContacts:walkers.resetContacts,
    setGroundVisible(visible) { road.plane.visible = visible }}
}

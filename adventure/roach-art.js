// The same CK rig and gait as Cockroach Simulator. Distances below are metres.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {lit} from '../src/light.js'
import {createGait, SCALE, CENTER} from './roach-gait.js'
import {contactPatches} from './contact.js'
import {deform} from './street/skin.js'

const sources = new Map()

async function read(url) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController()
    // It shares the line with everything else out there. On a slow one that takes a while.
    const timeout = setTimeout(() => controller.abort(), 60000)
    try {
      const response = await fetch(url, {signal: controller.signal})
      if (!response.ok) throw new Error(`Cockroach model unavailable (${response.status})`)
      const {scene, animations} = await loader.parseAsync(await response.arrayBuffer(), '')
      return {scene, clip: animations[0]}
    } catch (e) {
      if (attempt) throw e
    } finally { clearTimeout(timeout) }
  }
}

// Overlapping room joins share the download and textures. Each live insect
// has its own skeleton, mixer and material. Dispose the source only once.
function borrow(url) {
  let source = sources.get(url)
  if (!source) {
    source = {users: 0, ready: read(url)}
    sources.set(url, source)
    source.ready.catch(() => { if (sources.get(url) === source) sources.delete(url) })
  }
  source.users++
  return {ready: source.ready, release() {
    if (--source.users) return
    if (sources.get(url) === source) sources.delete(url)
    source.ready.then(({scene}) => {
      scene.traverse(o => {
        if (!o.isMesh) return
        o.geometry.dispose()
        o.skeleton?.dispose()
        for (const map of new Set(Object.values(o.material).filter(t => t?.isTexture))) {
          map.dispose()
          map.image?.close?.()
        }
        o.material.dispose()
      })
    }, () => {})
  }}
}

function shell(source) {
  const m = source.clone()
  for (const t of [m.map, m.normalMap, m.roughnessMap]) t.anisotropy = 16 // renderer clamps to hardware
  m.metalness = .08; m.roughness = .82; m.color.setRGB(.52, .88, .73)
  m.emissive.setHex(0); m.emissiveIntensity = 0
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec3 shell = diffuseColor.rgb;
      diffuseColor.rgb = vec3(shell.r*.69 + shell.g*.11, shell.r*.147 + shell.g*.48, shell.r*.043 + shell.b*.51);
    `)
  }
  lit(m)
  m.customProgramCacheKey = () => 'roach-shell'
  return m
}

function raider({scene, clip}, index, stage) {
  const root = new T.Group(), model = clone(scene)
  const body = model.getObjectByProperty('isSkinnedMesh', true)
  root.name = 'Crumb raider ' + (index + 1)
  root.visible = false
  model.scale.setScalar(SCALE)
  model.position.z = CENTER * SCALE
  body.material = shell(body.material)
  body.castShadow = body.receiveShadow = true
  const gait = createGait(model, body, clip, index)
  // Use the walkers' posed mesh for all passes. The original skeleton still
  // drives the gait and jaws, but the renderer receives final local vertices
  // with the street offset applied once by their parent.
  const pose = deform(body)
  const drawn = pose.mesh
  let placed = false
  const shadow = contactPatches(stage, 9), center = new T.Vector3()
  root.add(model)
  function update(dt, actor, origin) {
    root.visible = !!actor?.visible && actor.phase !== 'away'
    if (!root.visible) { shadow.mesh.visible = false; gait.reset(); return }
    const {x, y, z, yaw, speed} = actor
    root.position.set(x, y, z)
    root.rotation.y = yaw
    // IK reads the skinned vertices in world space. Contact patches share
    // the actor's translated parent, so their offsets must stay local.
    gait.update(dt, speed, origin.y + y, actor)
    pose()
    if (!placed) {
      // The loading draw sees empty dynamic buffers. Bound the actual first
      // pose instead, including clearance for the stride and moving antennae.
      drawn.geometry.computeBoundingSphere()
      drawn.geometry.boundingSphere.radius *= 1.35
      placed = true
    }
    shadow.mesh.count = 0
    for (let j = -1; j <= 1; j++) {
      center.set(0, 0, j * .0105).applyMatrix4(root.matrix)
      shadow.add(center, 0, j ? .0135 : .016, .8, .01, y)
    }
    for (const {pad} of gait.legs) {
      center.copy(pad).sub(origin)
      shadow.add(center, center.y - y, .0033, .96, .0011, y)
    }
    shadow.finish()
  }
  function dispose() {
    root.removeFromParent()
    gait.dispose(); shadow.dispose()
    drawn.geometry.dispose()
    body.skeleton.dispose(); body.material.dispose()
  }
  return {root, update, dispose}
}

export function createRoachArt(scene) {
  const source = borrow(new URL('street/roach.glb', document.baseURI).href), actors = []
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
  return {ready, update(dt, poses) {
    scene.getWorldPosition(origin)
    for (let i = 0; i < actors.length; i++) actors[i].update(dt, poses[i], origin)
  }, dispose() {
    if (disposed) return
    disposed = true
    for (const actor of actors) actor.dispose()
    actors.length = 0
    source.release()
  }}
}

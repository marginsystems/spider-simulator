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
  m.emissive.setHex(0xffad64); m.emissiveIntensity = 0
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec3 shell = diffuseColor.rgb;
      diffuseColor.rgb = vec3(shell.r*.69 + shell.g*.11, shell.r*.147 + shell.g*.48, shell.r*.043 + shell.b*.51);
      // Keep the markings visible through a hit, even on the shaded side.
      totalEmissiveRadiance *= .04 + min(1., 3. * shell.r);
    `)
  }
  lit(m)
  m.customProgramCacheKey = () => 'roach-shell'
  return m
}

// A miniature version of the bobbin on the far bank. Turn the bore, warm
// wooden ends and tightly wound silk as a single surface in one draw.
function silkSpool() {
  // Profile in mm, [radius, distance along axle, sRGB].
  const end = [
    [.49, -3.75, 0x472010], [.52, -3.99, 0x88522a], [.67, -4.08, 0xe6b379],
    [1.95, -4.08, 0xcb8d55], [2.18, -4.03, 0xf4c58b], [2.34, -3.90, 0xe2ad73],
    [2.38, -3.78, 0xc58648], [2.38, -3.48, 0xcf8d4b], [2.26, -3.34, 0xf5c283],
    [1.72, -3.30, 0x925124]
  ]
  const profile = [...end]
  const wraps = 12, pitch = 6.6 / wraps
  for (let i = 0; i < wraps; i++) {
    const x = (i - wraps / 2) * pitch
    const r = 1.80 + .12 * (x / 3.3) ** 2
    profile.push([r - .10, x, 0x80162d], [r, x + pitch * .33, 0xb92c43],
      [r, x + pitch * .67, 0xb92c43])
  }
  profile.push([1.82, 3.30, 0x80162d], ...end.reverse().map(([r, x, color]) => [r, -x, color]), profile[0])
  const section = profile.map(([r, x]) => new T.Vector2(r * .001, x * .001))
  const g = new T.LatheGeometry(section, 24).rotateZ(-Math.PI / 2)
  const colors = profile.map(([, , c]) => new T.Color(c))
  const tint = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
  for (let i = 0; i < tint.count; i++) colors[i % colors.length].toArray(tint.array, 3 * i)
  g.setAttribute('color', tint)
  const mesh = new T.Mesh(g, lit(new T.MeshStandardMaterial({vertexColors: true, roughness: .60})))
  mesh.name = 'Crimson silk spool'
  mesh.rotation.y = .15
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

// Only a committed charge paints a direction ahead of the feelers.
function warning(warn) {
  const mat = new T.ShaderMaterial({
    uniforms: {warn}, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 p;
    void main(){
      p = position.xz * 1000.;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
    fragmentShader: `varying vec2 p; uniform float warn;
    void main(){
      float tip = p.y + .68 * abs(p.x);
      float d = max(min(abs(tip-34.), abs(tip-42.))-1.25, abs(p.x)-10.);
      float aa = max(.05, fwidth(d));
      float ink = warn * (1.-smoothstep(-aa, aa, d));
      gl_FragColor = vec4(2., .32, .035, ink);
    }`
  })
  const plane = new T.PlaneGeometry(.025, .022).rotateX(-Math.PI / 2).translate(0, 0, .035)
  const mark = new T.Mesh(plane, mat)
  mark.position.y = .00025
  return mark
}

// Two little seeds float over the shell. Keep them in the scene's depth
// test so they cannot give away a roach behind a kerb or a shoe.
function seeds(state) {
  const mesh = new T.Mesh(new T.PlaneGeometry(.014, .007), new T.ShaderMaterial({
    uniforms: {state}, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 p;
    void main(){
      p = position.xy * 1000.;
      gl_Position = projectionMatrix * (modelViewMatrix[3] + vec4(position.xy, 0., 0.));
    }`,
    fragmentShader: `varying vec2 p; uniform vec3 state;
    void main(){
      float d = length(vec2(abs(p.x)-3., p.y));
      float aa = max(.06, fwidth(d));
      float full = step(p.x < 0. ? .5 : 1.5, state.x);
      vec3 live = mix(vec3(1.6,.84,.18), vec3(.3,1.7,1.35), state.y);
      vec3 c = mix(vec3(.045,.018,.009), live + state.z, full * (1.-smoothstep(1.55-aa, 1.55+aa, d)));
      gl_FragColor = vec4(c, 1.-smoothstep(2.35-aa, 2.35+aa, d));
    }`
  }))
  mesh.position.y = .018
  return mesh
}

function raider({scene, clip}, index, stage) {
  const root = new T.Group(), model = clone(scene)
  const body = model.getObjectByProperty('isSkinnedMesh', true), mouth = model.getObjectByName('head_e_02')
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
  const warn = {value: 0}, state = {value: new T.Vector3()}
  const arrow = warning(warn), health = seeds(state)
  const thread = silkSpool()
  root.add(model, arrow, health, thread)
  function update(dt, actor, origin) {
    root.visible = !!actor?.visible && actor.phase !== 'away'
    if (!root.visible) { shadow.mesh.visible = false; return }
    const {x, y, z, yaw, hp, phase, progress, speed, flash} = actor
    root.position.set(x, y, z)
    root.rotation.y = yaw
    const dazed = phase === 'dazed', fleeing = phase === 'flee'
    // IK reads the skinned vertices in world space. Contact patches share
    // the actor's translated parent, so their offsets must stay local.
    gait.update(dt, speed, origin.y + y)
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
    body.material.emissiveIntensity = .18 * flash * flash
    warn.value = phase === 'windup' ? .45 + .55 * progress : phase === 'charge' ? .9 : 0
    arrow.visible = warn.value > 0
    health.visible = !fleeing && hp > 0
    state.value.set(hp, dazed ? 1 : 0, flash)
    health.position.x = dazed ? .004 * Math.sin(progress * Math.PI * 6) : 0
    thread.visible = actor.thread !== false && !fleeing
    if (thread.visible) {
      root.worldToLocal(mouth.getWorldPosition(thread.position))
      // The jaw holds the near side of the winding. Clear the street even
      // when the insect dips its head during the alternating tripod gait.
      thread.position.z += .00135
      thread.position.y = Math.max(.00250, thread.position.y)
    }
  }
  function dispose() {
    root.removeFromParent()
    gait.dispose(); shadow.dispose()
    drawn.geometry.dispose()
    body.skeleton.dispose(); body.material.dispose()
    for (const mesh of [health, arrow, thread]) { mesh.geometry.dispose(); mesh.material.dispose() }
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

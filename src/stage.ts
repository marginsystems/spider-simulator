import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {field, lit, noise} from './light.ts'

type Painted = T.Object3D & {geometry?: T.BufferGeometry; material?: T.Material}
type Phase = 'dark' | 'close' | 'open' | 'day'
interface Backdrop {
  environmentIntensity: number
  backgroundIntensity: number
  userData: {sky?: number}
}
interface Sun {
  intensity: number
  shadow: {intensity: number}
}

export const GLOW = 3
const {smoothstep, damp, clamp} = T.MathUtils

export function createStage(scene: Pick<T.Object3D, 'add' | 'remove'>, at: Pick<T.Vector3, 'x' | 'z'>) {
  const group = new T.Group(),
    fade = {value: 1}
  const wood = lit(
    new T.MeshStandardMaterial({
      color: 0x4a2412,
      roughness: 0.82,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    {still: true},
  )
  wood.onBeforeCompile = (before =>
    function (this: T.Material, shader: T.WebGLProgramParametersWithUniforms, renderer: T.WebGLRenderer) {
      before.call(this, shader, renderer)
      shader.uniforms.fade = fade
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSpot;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position.xz;')
      shader.fragmentShader =
        'uniform float fade; varying vec2 vSpot;\n' +
        noise +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
      { vec2 g = vSpot * 1000.; float px = length(fwidth(g)), fibre = grain(vec2(g.x * .16, g.y * 1.5)), fine = grain(vec2(g.x * .5, g.y * 5.)), band = grain(vec2(g.x * .02 + 3., g.y * .22));
        diffuseColor.rgb *= .45 + .5 * band + .45 * fibre + .4 * (fine - .5) * seen(px * 5.); }`,
          )
          .replace(
            '#include <opaque_fragment>',
            `#include <opaque_fragment>
      gl_FragColor.a = fade; gl_FragColor.rgb *= pow(smoothstep(.15, .012, length(vSpot)), 1.7);`,
          )
    })(wood.onBeforeCompile)
  wood.customProgramCacheKey = () => 'stage'
  const floor = new T.Mesh(new T.CircleGeometry(0.6, 48).rotateX(-Math.PI / 2), wood)
  floor.position.set(at.x, 0.00002, at.z)
  floor.receiveShadow = true
  floor.renderOrder = 2
  group.add(floor)
  const pane = (w: number, h: number, x: number, y: number, z: number, colour: T.Color) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: colour, side: T.DoubleSide}))
    m.position.set(at.x + x, y, at.z + z)
    m.lookAt(at.x, 0.02, at.z)
    m.layers.set(GLOW)
    group.add(m)
  }
  const day = new T.Color(5.2, 4.3, 3.1),
    lamp = new T.Color(2.2, 1.15, 0.42),
    sky = new T.Color(1.1, 1.35, 1.8)
  for (const [x, y] of [
    [-0.2, 0.72],
    [0.12, 0.72],
    [-0.2, 1.1],
    [0.12, 1.1],
  ])
    pane(0.28, 0.34, x - 0.75, y, 1.35, day)
  pane(0.24, 0.7, 1.2, 0.5, 0.9, lamp)
  pane(1.3, 0.3, 0.2, 1.1, -1.1, sky)
  scene.add(group)
  return {
    group,
    fade,
    remove() {
      scene.remove(group)
      group.traverse((o: Painted) => {
        o.geometry?.dispose()
        o.material?.dispose()
      })
    },
  }
}
export function levelGround() {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array([-3, 0, -3, -3, 0, 3, 3, 0, 3, -3, 0, -3, 3, 0, 3, 3, 0, -3]), 3),
  )
  return new MeshBVH(g)
}

export function createDawn(scene: Backdrop, sun: Sun, stage: {fade: {value: number}; remove(): void}) {
  let light = 0,
    settled = 0,
    glint = 1,
    phase: Phase = 'dark',
    shut: (() => void) | null = null,
    closingAt = 0
  const full = sun.intensity
  field.settled.value = 0
  sun.shadow.intensity = 0
  function apply() {
    const s = smoothstep(settled, 0, 1)
    field.settled.value = s
    field.glint.value = scene.environmentIntensity = glint
    sun.shadow.intensity = s
    stage.fade.value = 1 - s
    scene.backgroundIntensity = (scene.userData.sky || 0) * s
    sun.intensity = full * (0.16 + 0.84 * light)
  }
  apply()
  return {
    get settled() {
      return settled
    },
    get done() {
      return phase === 'day'
    },
    close() {
      phase = 'close'
      closingAt = performance.now()
      return new Promise<void>(r => {
        shut = r
      })
    },
    open() {
      phase = 'open'
    },
    step(dt: number, load: number) {
      if (phase === 'day') return
      light = phase === 'dark' ? damp(light, clamp(load, 0, 1), 1.6, dt) : Math.min(1, light + dt * 1.2)
      if (phase === 'close') {
        glint = Math.max(0, 1 - (performance.now() - closingAt) / 280)
        if (!glint) {
          shut?.()
          shut = null
        }
      }
      if (phase === 'open') {
        settled = Math.min(1, settled + dt / 2.1)
        glint = Math.min(1, glint + dt / 0.9)
        if (settled === 1 && light === 1) {
          phase = 'day'
          stage.remove()
        }
      }
      apply()
    },
  }
}

export type Stage = ReturnType<typeof createStage>
export type Dawn = ReturnType<typeof createDawn>

import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lit} from './light.ts'
import {marked, threadGLSL, threadUniforms} from './thread.ts'
import {DRAWN} from './sway.ts'
import type {Sway} from './sway.ts'

const V = T.Vector3,
  {smoothstep} = T.MathUtils,
  TAU = Math.PI * 2
const LINES = 16,
  POINTS = DRAWN + 4,
  SIDES = 8,
  RING = SIDES + 1
const radius = 0.00018,
  WIDEST = 0.0038,
  up = new V(0, 1, 0)

export type DrawnLine = {
  sway?: Pick<Sway, 'drawn'>
  points?: T.Vector3[]
  normals?: T.Vector3[] | null
  age: number
  left: number
  local?: boolean
  grip?: T.Vector3 | null
  glow?: number
  at?: T.Vector3
}

function silkMaterial() {
  const m = lit(new T.MeshStandardMaterial({roughness: 0.32, ...marked, alphaTest: 0.025}))
  const before = m.onBeforeCompile
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    Object.assign(shader.uniforms, threadUniforms)
    const vary = 'varying vec2 thread; varying vec4 sheen;\n'
    shader.vertexShader =
      vary +
      threadGLSL +
      'attribute vec4 ply;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float zSilk = -(modelViewMatrix * vec4(position,1.)).z;
        float pixel = pixelAt(zSilk);
        transformed += normal * (max(pixel * .76, thinned(${radius}, zSilk, ${WIDEST / 2})) - ${radius});
        thread = uv;
        sheen = ply;
        sheen.a *= smoothstep(.005,.014,zSilk) * (.32 + .68 * min(1., .00032 / max(pixel,1e-6)));
      `,
      )
    shader.fragmentShader =
      vary +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        float twist = thread.x * 3. - thread.y * .91;
        float ridge = cos(twist * 6.2831853) * (1. - smoothstep(.15,.66,fwidth(twist)));
        float pearl = .5 + .5 * cos(thread.y * .12 - sheen.x * 2.8);
        float glint = pearl * pearl * pearl * pearl;
        vec3 tint = mix(vec3(.84,.86,1.),vec3(.78,1.,.94),sheen.y);
        diffuseColor *= vec4(tint * (.83 + .16 * ridge), sheen.a);
        totalEmissiveRadiance += (tint * (.085 + .31 * glint) + vec3(1.,.8,.42) * .95 * sheen.z * sheen.z) * (1. + .28 * ridge);
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor += .075 * (1. - ridge) - .09 * glint;
      `,
        )
  }
  m.customProgramCacheKey = () => 'litSilk'
  return m
}

function anchors() {
  const spiral = new (T.Curve as new () => T.Curve<T.Vector3>)()
  spiral.getPoint = (t: number, p = new V()) => {
    const a = t * TAU * 2,
      r = (0.00084 - 0.00036 * Math.cos(a * 7)) * (1 - 0.77 * t)
    return p.set(r * Math.cos(a), 0.000065 + 0.00021 * t * t, r * Math.sin(a))
  }
  const coil = new T.TubeGeometry(spiral, 112, 0.00006, 5)
  const bead = new T.SphereGeometry(0.0004, 12, 8).scale(1, 0.78, 1).translate(0, 0.00012, 0)
  const g = mergeGeometries([coil, bead])
  coil.dispose()
  bead.dispose()
  const m = lit(new T.MeshStandardMaterial({color: 0xf0fbff, roughness: 0.27, emissive: 0x1b2123}))
  const pins = new T.InstancedMesh(g, m, LINES * 2)
  pins.instanceMatrix.setUsage(T.DynamicDrawUsage)
  g.addEventListener('dispose', () => pins.dispose())
  pins.castShadow = true
  pins.count = 0
  return pins
}

export function createLines(scene: T.Object3D) {
  const g = new T.BufferGeometry()
  const field = (name: string, size: number) => {
    const a = new T.BufferAttribute(new Float32Array(LINES * POINTS * RING * size), size).setUsage(T.DynamicDrawUsage)
    g.setAttribute(name, a)
    return a
  }
  const position = field('position', 3),
    normal = field('normal', 3),
    uv = field('uv', 2),
    ply = field('ply', 4)
  const index = new T.BufferAttribute(new Uint16Array(LINES * (POINTS - 1) * SIDES * 6), 1).setUsage(T.DynamicDrawUsage)
  g.setIndex(index)
  const cords = new T.Mesh(g, silkMaterial()),
    pins = anchors()
  for (const o of [cords, pins]) {
    o.receiveShadow = true
    o.frustumCulled = o.visible = false
    scene.add(o)
  }
  cords.renderOrder = 1

  const frame = new T.Object3D(),
    tangent = new V(),
    x = new V(),
    y = new V(),
    n = new V()
  const ring = Array.from(
    {length: RING},
    (_, i) => new T.Vector2(Math.cos((TAU * i) / SIDES), Math.sin((TAU * i) / SIDES)),
  )
  function pin(at: T.Vector3, toward: T.Vector3, surface: T.Vector3 | null | undefined, fade: number) {
    if (surface) n.copy(surface)
    else n.subVectors(toward, at)
    frame.quaternion.setFromUnitVectors(up, n.normalize())
    frame.position.copy(at)
    if (surface) frame.position.addScaledVector(n, -0.0004 * fade)
    frame.scale.setScalar(fade)
    frame.updateMatrix()
    pins.setMatrixAt(pins.count++, frame.matrix)
  }

  function upload(a: T.BufferAttribute, count: number) {
    a.clearUpdateRanges()
    a.addUpdateRange(0, count * a.itemSize)
    a.needsUpdate = true
  }
  return function lines(list: DrawnLine[]) {
    let vertices = 0,
      indices = 0
    pins.count = 0
    for (const {sway, normals, age, left, local, grip, glow = 0, at, ...one} of list) {
      if (pins.count >= LINES * 2) break
      const points = sway?.drawn() || one.points!,
        last = points.length - 1,
        fade = smoothstep(age, 0, 0.13) * (grip ? 1 : smoothstep(left, 0, 1.15))
      if (last < 1 || last >= POINTS || !fade) continue
      let mm = 0
      for (let i = 0; i <= last; i++) {
        const p = points[i]
        if (i) mm += p.distanceTo(points[i - 1]) * 1000
        tangent.subVectors(points[Math.min(i + 1, last)], points[Math.max(i - 1, 0)])
        if (!tangent.lengthSq()) tangent.subVectors(p, points[i - 1] || p)
        if (!tangent.lengthSq()) tangent.copy(up)
        tangent.normalize()
        if (!i || Math.abs(x.dot(tangent)) > 0.99) {
          if (Math.abs(tangent.y) < 0.94) x.copy(up)
          else x.set(1, 0, 0)
        }
        y.crossVectors(tangent, x).normalize()
        x.crossVectors(y, tangent)
        const load = Math.max(
          grip ? 0.55 * (1 - smoothstep(grip.distanceTo(p), 0, 0.021)) : 0,
          glow > 0.01 ? glow * (1 - smoothstep(at!.distanceTo(p), 0.004, 0.03)) : 0,
        )
        for (let k = 0; k < RING; k++) {
          const j = vertices++,
            v = ring[k]
          n.copy(x).multiplyScalar(v.x).addScaledVector(y, v.y)
          position.setXYZ(j, p.x + radius * n.x, p.y + radius * n.y, p.z + radius * n.z)
          normal.setXYZ(j, n.x, n.y, n.z)
          uv.setXY(j, k / SIDES, mm)
          ply.setXYZW(j, age, local ? 1 : 0, load, fade)
          if (!i || !k) continue
          const a = j - RING
          index.setXYZ(indices, a - 1, a, j - 1)
          index.setXYZ(indices + 3, j - 1, a, j)
          indices += 6
        }
      }
      pin(points[0], points[1], normals?.[0], fade)
      pin(points[last], points[last - 1], normals?.[1], fade)
    }
    cords.visible = pins.visible = indices > 0
    g.setDrawRange(0, indices)
    if (indices) {
      upload(position, vertices)
      upload(normal, vertices)
      upload(uv, vertices)
      upload(ply, vertices)
      upload(index, indices)
      upload(pins.instanceMatrix, pins.count)
    }
  }
}

export type Lines = ReturnType<typeof createLines>

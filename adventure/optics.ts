import * as T from 'three'
import {ORIGIN} from './world.ts'
import {puddles} from './street/remix.config.ts'
import {leaks} from './leaks.ts'
import type {Lens} from '../src/lens.ts'

type Counts = Pick<Int32Array, 'includes'>
type WaterContext = {
  readonly RENDERBUFFER: number
  readonly RGBA16F: number
  readonly DEPTH_COMPONENT24: number
  readonly SAMPLES: number
  getInternalformatParameter(target: number, internalformat: number, pname: number): unknown
}
type WaterLens = {
  renderer: Pick<T.WebGLRenderer, 'getRenderTarget' | 'setRenderTarget' | 'render' | 'shadowMap'> & {
    getContext(): WebGLRenderingContext | WebGL2RenderingContext | WaterContext
  }
  size: Lens['size']
}

export function smoothing(look: {samples: number; phone: boolean}, color: Counts, depth: Counts) {
  const common = (n: number) => color.includes(n) && depth.includes(n)
  if (common(look.samples)) return {samples: look.samples, scale: 1, fxaa: false}
  if (look.phone) return {samples: common(2) ? 2 : 0, scale: 1, fxaa: true}
  return {samples: 0, scale: 2, fxaa: false}
}

export function reflectCamera(camera: T.PerspectiveCamera, mirror: T.PerspectiveCamera, dir: T.Vector3, height = 0) {
  mirror.copy(camera)
  mirror.position.y = 2 * height - camera.position.y
  camera.getWorldDirection(dir)
  dir.y *= -1
  mirror.up.setFromMatrixColumn(camera.matrixWorld, 1)
  mirror.up.x *= -1
  mirror.up.z *= -1
  mirror.lookAt(dir.add(mirror.position))
}

type Patch = [left: number, right: number, back: number, front: number]
export interface Pane {
  left: number
  right: number
  bottom: number
  top: number
}

const CURB = {back: -2.26, front: -2.12, top: 0.068, half: 1.62},
  WALLS = [
    {z: 0.49, deep: 0.06, half: 1.6, top: 0.39, door: 0.25},
    {z: 1.674, deep: 0.04, half: 0.65, top: 0.6, door: 0.07},
  ]

export const pools: Patch[] = puddles.map(([x, z, w, h]) => [x - 1.21 * w, x + 1.21 * w, z - 1.21 * h, z + 1.21 * h])
export const sheets: Record<string, Patch[]> = {
  spill: [[-0.31, 0.31, 1.84, 2.09]],
  channel: [[0.093, 0.229, 0.515, 1.665]],
  seep: leaks.map(({x, z}) => [x - 0.057, x + 0.021, z - 0.036, z + 0.072]),
}

function crossing(eye: T.Vector3Like, [left, right, back, front]: Patch, z: number) {
  let low = Infinity,
    high = -Infinity,
    top = 0
  for (const x of [left, right])
    for (const at of [back, front]) {
      const k = (z - eye.z) / (at - eye.z),
        u = eye.x + (x - eye.x) * k
      low = Math.min(low, u)
      high = Math.max(high, u)
      top = Math.max(top, eye.y * (1 - k))
    }
  return {low, high, top}
}
const apart = (eye: T.Vector3Like, patch: Patch, z: number, deep: number) =>
  (eye.z > z + deep && patch[3] < z - deep) || (eye.z < z - deep && patch[2] > z + deep)

export function walled(eye: T.Vector3Like, patch: Patch) {
  if (eye.z > CURB.front && patch[3] < CURB.back)
    for (const z of [CURB.front, CURB.back]) {
      const {low, high, top} = crossing(eye, patch, z)
      if (low > -CURB.half && high < CURB.half && top < CURB.top) return true
    }
  for (const wall of WALLS) {
    if (!apart(eye, patch, wall.z, wall.deep)) continue
    const {low, high, top} = crossing(eye, patch, wall.z)
    if (low < -wall.half || high > wall.half || top > wall.top) continue
    if (low > wall.door || high < -wall.door) return true
  }
  return false
}

const NEAR = 0.004,
  corners = [0, 1, 2, 3].map(() => new T.Vector4())
function take(x: number, y: number, w: number, into: Pane) {
  into.left = Math.min(into.left, x / w)
  into.right = Math.max(into.right, x / w)
  into.bottom = Math.min(into.bottom, y / w)
  into.top = Math.max(into.top, y / w)
}
export function pane([left, right, back, front]: Patch, matrix: T.Matrix4, into: Pane) {
  corners[0].set(left, 0, back, 1)
  corners[1].set(right, 0, back, 1)
  corners[2].set(right, 0, front, 1)
  corners[3].set(left, 0, front, 1)
  for (const c of corners) {
    c.x += ORIGIN.x
    c.y += ORIGIN.y
    c.z += ORIGIN.z
    c.applyMatrix4(matrix)
  }
  for (let i = 0; i < 4; i++) {
    const a = corners[i],
      b = corners[(i + 1) % 4]
    if (a.w >= NEAR) take(a.x, a.y, a.w, into)
    if (a.w >= NEAR !== b.w >= NEAR) {
      const k = (NEAR - a.w) / (b.w - a.w)
      take(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, NEAR, into)
    }
  }
  return into
}

export function narrowTo({left, right, bottom, top}: Pane, out: T.Matrix4) {
  const sx = 2 / (right - left),
    sy = 2 / (top - bottom)
  return out.set(sx, 0, 0, (-(right + left) / 2) * sx, 0, sy, 0, (-(top + bottom) / 2) * sy, 0, 0, 1, 0, 0, 0, 0, 1)
}

export function cull(root: T.Object3D, frustum: T.Frustum, out: T.Object3D[]) {
  if (!root.visible) return out
  const mesh = root as T.Mesh
  if (mesh.isMesh && mesh.frustumCulled && !mesh.children.length && !frustum.intersectsObject(mesh)) {
    mesh.visible = false
    out.push(mesh)
    return out
  }
  for (const child of root.children) cull(child, frustum, out)
  return out
}

const boxOf = ([left, right, back, front]: Patch) =>
  new T.Box3(new T.Vector3(left, -0.003, back).add(ORIGIN), new T.Vector3(right, 0.002, front).add(ORIGIN))

export function createSight() {
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    eye = new T.Vector3(),
    seen: Pane = {left: 1, right: -1, bottom: 1, top: -1},
    found = {nearby: false, wet: false},
    make = (list: Patch[]) => list.map(patch => ({patch, box: boxOf(patch)})),
    road = make(pools),
    inside = new Map(Object.entries(sheets).map(([name, list]) => [name, make(list)]))
  const look = (list: ReturnType<typeof make>) => {
    let any = false
    for (const {patch, box} of list)
      if (frustum.intersectsBox(box) && !walled(eye, patch)) {
        pane(patch, matrix, seen)
        any = true
      }
    return any
  }
  return {
    seen,
    find(camera: T.Camera, surfaces: T.Object3D[], street: boolean) {
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      eye.setFromMatrixPosition(camera.matrixWorld).sub(ORIGIN)
      seen.left = seen.bottom = 1
      seen.right = seen.top = -1
      let nearby = false
      for (const o of surfaces) {
        if (!o.visible) continue
        const list = inside.get(o.name)
        if (list) nearby = look(list) || nearby
        else if (frustum.intersectsObject(o)) {
          nearby = true
          seen.left = seen.bottom = -1
          seen.right = seen.top = 1
        }
      }
      const wet = street && look(road)
      found.nearby = nearby
      found.wet = wet
      return found
    },
  }
}

export function waterView(lens: WaterLens, scene: T.Scene, camera: T.PerspectiveCamera, phone: boolean) {
  const {renderer} = lens,
    gl = renderer.getContext() as WaterContext
  const counts = (format: number) => gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) as Int32Array
  const {samples, scale} = smoothing({samples: 4, phone}, counts(gl.RGBA16F), counts(gl.DEPTH_COMPONENT24))
  const mirror = camera.clone(),
    dir = new T.Vector3()
  const reflection = new T.WebGLRenderTarget(1, 1, {samples, type: T.HalfFloatType})
  reflection.resolveDepthBuffer = false
  function fit() {
    const [w, h] = lens.size()
    reflection.setSize(w * scale, h * scale)
  }
  function shrink() {
    if (reflection.width > 1 || reflection.height > 1) {
      reflection.scissorTest = false
      reflection.setSize(1, 1)
    }
  }
  const sight = createSight()
  const part: Pane = {left: -1, right: 1, bottom: -1, top: 1},
    narrow = new T.Frustum(),
    cut = new T.Matrix4(),
    culled: T.Object3D[] = []
  function crop(margin: number) {
    const {width, height} = reflection,
      {left, right, bottom, top} = sight.seen,
      edge = (v: number, size: number, by: number) =>
        T.MathUtils.clamp(Math.round((v * 0.5 + 0.5 + by) * size) + Math.sign(by) * 4, 0, size)
    const x0 = edge(left, width, -margin),
      x1 = edge(right, width, margin),
      y0 = edge(-top, height, -margin),
      y1 = edge(-bottom, height, margin)
    reflection.scissorTest = true
    reflection.scissor.set(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0))
    part.left = (x0 / width) * 2 - 1
    part.right = (Math.max(x0 + 1, x1) / width) * 2 - 1
    part.bottom = (y0 / height) * 2 - 1
    part.top = (Math.max(y0 + 1, y1) / height) * 2 - 1
    return (x1 - x0) * (y1 - y0) < width * height * 0.8
  }
  function reflect(hidden: T.Object3D[], surfaces: T.Object3D[], road: boolean, margin = 1, within?: T.Object3D) {
    const {nearby, wet} = sight.find(camera, surfaces, road)
    if (!nearby && !wet) return false
    const some = crop(Math.max(wet ? margin : 0, nearby ? 0.1 : 0))
    reflectCamera(camera, mirror, dir, ORIGIN.y)
    const shown = hidden.filter(o => o.visible)
    const old = renderer.getRenderTarget(),
      auto = renderer.shadowMap.autoUpdate
    for (const o of shown) o.visible = false
    scene.updateMatrixWorld()
    scene.matrixWorldAutoUpdate = false
    try {
      if (some && within) {
        mirror.updateMatrixWorld()
        narrowTo(part, cut).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse)
        cull(within, narrow.setFromProjectionMatrix(cut), culled)
      }
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(reflection)
      renderer.render(scene, mirror)
    } finally {
      scene.matrixWorldAutoUpdate = true
      renderer.setRenderTarget(old)
      renderer.shadowMap.autoUpdate = auto
      for (const o of culled) o.visible = true
      culled.length = 0
      for (const o of shown) o.visible = true
    }
    return true
  }
  return {reflection, reflect, fit, shrink, dispose: () => reflection.dispose()}
}

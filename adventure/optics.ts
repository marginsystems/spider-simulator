import * as T from 'three'
import {ORIGIN} from './world.ts'
import {puddles} from './street/remix.config.ts'
import type {Lens} from '../src/lens.ts'

type Counts = Pick<Int32Array, 'includes'>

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

export function waterView(
  lens: Pick<Lens, 'renderer' | 'size'>,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  phone: boolean,
) {
  const {renderer} = lens,
    gl = renderer.getContext() as WebGL2RenderingContext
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
  const patches = puddles.map(
    ([x, z, w, h]) =>
      new T.Box3(
        new T.Vector3(x - 1.21 * w, -0.001, z - 1.21 * h).add(ORIGIN),
        new T.Vector3(x + 1.21 * w, 0.001, z + 1.21 * h).add(ORIGIN),
      ),
  )
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4()
  function reflect(hidden: T.Object3D[], surfaces: T.Object3D[], road: boolean) {
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const nearby = surfaces.some(o => o.visible && frustum.intersectsObject(o))
    if (!nearby && (!road || !patches.some(b => frustum.intersectsBox(b)))) return
    if (nearby) reflection.scissorTest = false
    reflectCamera(camera, mirror, dir, ORIGIN.y)
    const shown = hidden.filter(o => o.visible)
    const old = renderer.getRenderTarget(),
      auto = renderer.shadowMap.autoUpdate
    for (const o of shown) o.visible = false
    try {
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(reflection)
      renderer.render(scene, mirror)
    } finally {
      renderer.setRenderTarget(old)
      renderer.shadowMap.autoUpdate = auto
      for (const o of shown) o.visible = true
    }
  }
  return {reflection, reflect, fit, dispose: () => reflection.dispose()}
}

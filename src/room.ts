import * as T from 'three'
import {litUp} from './light.ts'
import {GLOW} from './stage.ts'
import {LOOK} from './phone.ts'

export interface Shot {
  texture: T.Texture
  dispose(): void
}
type Shoot = (renderer: T.WebGLRenderer, scene: T.Scene) => Shot

function film(renderer: T.WebGLRenderer, scene: T.Scene) {
  const probe = new T.WebGLCubeRenderTarget(LOOK.film, {
      type: T.HalfFloatType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    }),
    eye = new T.CubeCamera(0.01, 12, probe),
    pm = new T.PMREMGenerator(renderer)
  eye.position.set(0.08, 0.16, -0.02)
  eye.layers.enable(GLOW)
  scene.add(eye)
  eye.update(renderer, scene)
  scene.remove(eye)
  const shot = pm.fromCubemap(probe.texture)
  probe.dispose()
  pm.dispose()
  return shot
}

export function createRoom(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  sun: T.DirectionalLight,
  shoot: Shoot = film,
  fixed = scene.children,
) {
  const room = new Set(fixed)
  let shot: Shot | null = null,
    disposed = false
  sun.shadow.autoUpdate = false
  function picture() {
    if (disposed) return
    const moving = scene.children.filter(o => o.visible && !room.has(o)),
      old = shot
    for (const o of moving) o.visible = false
    const glint = scene.environmentIntensity
    scene.environmentIntensity = 0
    sun.shadow.needsUpdate = true
    try {
      shot = litUp(scene, () => shoot(renderer, scene))
      scene.environment = shot.texture
    } finally {
      scene.environmentIntensity = glint
      for (const o of moving) o.visible = true
    }
    old?.dispose()
  }
  picture()
  return {
    picture,
    dispose() {
      if (disposed) return
      disposed = true
      const current = shot
      shot = null
      if (current && scene.environment === current.texture) scene.environment = null
      current?.dispose()
    },
  }
}

export type Room = ReturnType<typeof createRoom>

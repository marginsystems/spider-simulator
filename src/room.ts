import * as T from 'three'
import {litUp} from './light.ts'
import {GLOW} from './stage.ts'
import {LOOK} from './phone.ts'

export interface Shot {
  texture: T.Texture
  dispose(): void
}
export interface Film {
  step(): Shot | null
  drop(): void
}
type Shoot = (renderer: T.WebGLRenderer, scene: T.Scene) => Film

const SIDES = 6

function film(renderer: T.WebGLRenderer, scene: T.Scene): Film {
  const probe = new T.WebGLCubeRenderTarget(LOOK.film, {
      type: T.HalfFloatType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    }),
    eye = new T.CubeCamera(0.01, 12, probe),
    pm = new T.PMREMGenerator(renderer)
  eye.position.set(0.08, 0.16, -0.02)
  eye.layers.enable(GLOW)
  eye.coordinateSystem = renderer.coordinateSystem
  eye.updateCoordinateSystem()
  eye.updateMatrixWorld(true)
  let side = 0
  return {
    step() {
      if (side === SIDES) return pm.fromCubemap(probe.texture)
      const target = renderer.getRenderTarget()
      probe.texture.generateMipmaps = side === SIDES - 1
      renderer.setRenderTarget(probe, side)
      renderer.render(scene, eye.children[side] as T.Camera)
      renderer.setRenderTarget(target)
      side++
      return null
    },
    drop() {
      probe.dispose()
      pm.dispose()
    },
  }
}

export function createRoom(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  sun: T.DirectionalLight,
  shoot: Shoot = film,
  fixed = scene.children,
) {
  let room = new Set(fixed),
    shot: Shot | null = null,
    disposed = false,
    turn = 0
  sun.shadow.autoUpdate = false
  function step(film: Film) {
    const moving = scene.children.filter(o => o.visible && !room.has(o)),
      glint = scene.environmentIntensity
    for (const o of moving) o.visible = false
    scene.environmentIntensity = 0
    try {
      return litUp(scene, () => film.step())
    } finally {
      scene.environmentIntensity = glint
      for (const o of moving) o.visible = true
    }
  }
  function hang(fresh: Shot) {
    const old = shot
    shot = fresh
    scene.environment = fresh.texture
    old?.dispose()
  }
  function start() {
    turn++
    sun.shadow.needsUpdate = true
    return shoot(renderer, scene)
  }
  function picture() {
    if (disposed) return
    const film = start()
    try {
      let fresh = step(film)
      while (!fresh) fresh = step(film)
      hang(fresh)
    } finally {
      film.drop()
    }
  }
  async function furnish(furniture: T.Object3D[], pause: () => Promise<void>) {
    if (disposed) return
    room = new Set(furniture)
    const film = start(),
      mine = turn
    try {
      for (;;) {
        const fresh = step(film)
        if (fresh) return hang(fresh)
        await pause()
        if (disposed || mine !== turn) return
      }
    } finally {
      film.drop()
    }
  }
  picture()
  return {
    picture,
    furnish,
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

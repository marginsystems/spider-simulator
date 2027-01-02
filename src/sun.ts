import {DirectionalLight, Vector3} from 'three'
import {CLOSE} from './light.ts'
import {castSize} from './hair.ts'
import {REMIX} from './remix.config.ts'
import type {Vector3Tuple} from 'three'

const UP = new Vector3(0, 1, 0),
  at = new Vector3()
export function createSun() {
  const sun = new DirectionalLight(0xffffff, 1),
    close = new DirectionalLight(0x000000, 1),
    dir = new Vector3(),
    home = new Vector3(),
    side = new Vector3(),
    top = new Vector3()
  let half = 0,
    texel = 0
  function reach(to: number) {
    if (half === to) return
    half = to
    texel = (half * 2) / close.shadow.mapSize.x
    Object.assign(close.shadow.camera, {left: -half, right: half, top: half, bottom: -half})
    close.shadow.camera.updateProjectionMatrix()
    close.shadow.intensity = CLOSE.soft(half)
    close.shadow.normalBias = half * 0.0009
  }
  function aim(towards: Vector3) {
    dir.copy(towards)
    side.crossVectors(UP, dir).normalize()
    top.crossVectors(dir, side)
  }
  return {
    sun,
    close,
    lights: [sun, sun.target, close, close.target],
    rise(towards: Vector3, energy: number, look: {sun: number; close: number}) {
      home.copy(towards)
      aim(towards)
      sun.color.setRGB(...(REMIX.light.sun as Vector3Tuple))
      sun.intensity = energy
      sun.castShadow = close.castShadow = true
      sun.position
        .copy(dir)
        .multiplyScalar(2.2)
        .add(at.set(0, 0.1, 0))
      sun.target.position.set(0, 0.1, 0)
      sun.shadow.mapSize.set(look.sun, look.sun)
      Object.assign(sun.shadow.camera, {left: -1.3, right: 1.3, top: 1, bottom: -1, near: -0.05, far: 5.2})
      sun.shadow.bias = -0.000094
      sun.shadow.normalBias = 0.0012
      sun.shadow.radius = 1.4
      close.shadow.mapSize.set(look.close, look.close)
      castSize.value.setScalar(look.close)
      Object.assign(close.shadow.camera, {near: CLOSE.near, far: CLOSE.far})
      close.shadow.bias = -0.0004
      reach(0.055)
    },
    turn(towards: Vector3 | null) {
      const want = towards ?? home
      if (!dir.equals(want)) aim(want)
    },
    follow(point: Vector3, to: number) {
      reach(to)
      at.copy(point)
      for (const axis of [side, top]) {
        const d = at.dot(axis)
        at.addScaledVector(axis, Math.round(d / texel) * texel - d)
      }
      close.target.position.copy(at)
      close.position.copy(at).addScaledVector(dir, 0.5)
      close.target.updateMatrixWorld()
      close.updateMatrixWorld()
    },
  }
}

export type Sun = ReturnType<typeof createSun>

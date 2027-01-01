import {MathUtils, Vector3} from 'three'
import type {Camera} from 'three'

export interface Edge {
  x: number
  y: number
  held: boolean
  low: boolean
}
export interface Pin extends Edge {
  far: number
  up: number
  to: number
  fresh: boolean
  shown?: boolean
}

const HUNG = -0.03,
  FLOOR = -0.7,
  GAP = 44,
  WIDE = 150,
  MOST = 3
const level = (y: number) => (y > HUNG ? 0 : y > FLOOR ? 1 : 2),
  c = new Vector3()
export const beyond = (mine: number, theirs: number, far: number) =>
  (mine <= HUNG || theirs <= HUNG) && (level(mine) !== level(theirs) || far > 0.3)

export function edge<Out extends Edge>(camera: Camera, at: Vector3, w: number, h: number, coarse: boolean, out: Out) {
  c.copy(at).applyMatrix4(camera.matrixWorldInverse)
  const p = camera.projectionMatrix.elements,
    ahead = c.z < 0,
    depth = Math.max(0.001, Math.abs(c.z))
  let x = (((c.x * p[0]) / depth) * w) / 2,
    y = (((-c.y * p[5]) / depth) * h) / 2
  const wide = w / 2 - Math.min(90, w * 0.2)
  if (!ahead && Math.hypot(x, y) < 1) {
    x = 0
    y = 1
  }
  const high = h / 2 - (y > 0 ? (coarse ? Math.max(22, h * 0.11) : 30) : coarse ? h * 0.26 : Math.min(112, h * 0.17)),
    out1 = Math.hypot(x / wide, y / high)
  out.held = !ahead || out1 > 1
  if (out.held) {
    x /= out1
    y /= out1
  }
  out.x = w / 2 + x
  out.y = h / 2 + y
  out.low = y > 0
  if (coarse)
    out.x -=
      x *
      0.94 *
      (h > w ? MathUtils.smoothstep(out.y, h * 0.68, h * 0.78) : MathUtils.smoothstep(out.y, h * 0.5, h * 0.72))
  return out
}

export function stack(held: {pin: Pin}[], dt: number) {
  held.sort((a, b) => a.pin.far - b.pin.far)
  let n = 0
  for (const r of held) {
    const {pin} = r
    pin.shown = !pin.held || n < MOST
    let up = 0
    if (pin.held && pin.shown) {
      n++
      for (const other of held) {
        if (other === r) break
        if (
          other.pin.shown &&
          other.pin.held &&
          Math.abs(other.pin.x - pin.x) < WIDE &&
          Math.abs(other.pin.y - other.pin.to - (pin.y - up)) < GAP
        )
          up = other.pin.to + (pin.low ? GAP : -GAP) + pin.y - other.pin.y
      }
    }
    pin.to = up
    pin.up = pin.fresh ? up : pin.up + (up - pin.up) * (1 - Math.exp(-dt * 11))
    pin.fresh = false
  }
}

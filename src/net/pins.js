import {MathUtils, Vector3} from 'three'

// The table is in the way of whoever is on the towel, on the floor or on the
// street, and they are hardly ever in the picture. So their names stay in it:
// at its edge, on the side they are on, for as long as they are out of sight.
const HUNG = -.03, FLOOR = -.7, GAP = 44, WIDE = 150, MOST = 3 // m, and px between two names, and how many wait there at once
const level = y => y > HUNG ? 0 : y > FLOOR ? 1 : 2, c = new Vector3()
export const beyond = (mine, theirs, far) => (mine <= HUNG || theirs <= HUNG) && (level(mine) !== level(theirs) || far > .3)

// Where the name goes, in CSS pixels. An oval keeps it clear of the corners, where the score, the list and the sticks are.
export function edge(camera, at, w, h, coarse, out) {
  c.copy(at).applyMatrix4(camera.matrixWorldInverse)
  const p = camera.projectionMatrix.elements, ahead = c.z < 0, depth = Math.max(.001, Math.abs(c.z))
  let x = c.x * p[0] / depth * w / 2, y = -c.y * p[5] / depth * h / 2
  const wide = w / 2 - Math.min(90, w * .2)
  // Straight behind there is no side. Then it is the lower edge.
  if (!ahead && Math.hypot(x, y) < 1) { x = 0; y = 1 }
  // Lower down it goes below the player's own spider, which stands in the middle there.
  const high = h / 2 - (y > 0 ? coarse ? Math.max(22, h * .11) : 30 : coarse ? h * .26 : Math.min(112, h * .17)), out1 = Math.hypot(x / wide, y / high)
  out.held = !ahead || out1 > 1
  if (out.held) { x /= out1; y /= out1 }
  out.x = w / 2 + x; out.y = h / 2 + y; out.low = y > 0
  // On a phone the lowest part belongs to the thumbs. There it goes between them.
  if (coarse) out.x -= x * .94 * (h > w ? MathUtils.smoothstep(out.y, h * .68, h * .78) : MathUtils.smoothstep(out.y, h * .5, h * .72))
  return out
}

// The nearest first. Those who are down there together get their names one above the other, and nobody's name jumps.
export function stack(held, dt) {
  held.sort((a, b) => a.pin.far - b.pin.far)
  let n = 0
  for (const r of held) {
    const {pin} = r; pin.shown = !pin.held || n < MOST
    let up = 0
    if (pin.held && pin.shown) {
      n++
      for (const other of held) {
        if (other === r) break
        if (other.pin.shown && other.pin.held && Math.abs(other.pin.x - pin.x) < WIDE && Math.abs(other.pin.y - other.pin.to - (pin.y - up)) < GAP) up = other.pin.to + (pin.low ? GAP : -GAP) + pin.y - other.pin.y
      }
    }
    pin.to = up; pin.up = pin.fresh ? up : pin.up + (up - pin.up) * (1 - Math.exp(-dt * 11)); pin.fresh = false
  }
}

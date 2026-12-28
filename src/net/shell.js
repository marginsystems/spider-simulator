// One articulated shell follows the animated abdomen, in its local millimetres.
// A rival uses a fused mesh, so follow the same joint in world space for both.
import * as T from 'three'
import {lit} from '../light.js'

const {cos, sin, sqrt, PI} = Math, {smootherstep: ease, smoothstep} = T.MathUtils
const gold = new T.Color(0xffbc57), blue = new T.Color(0x138b89), edge = new T.Color(0x163950), inset = new T.Color(0x061b2c)
const bands = [.72, .33, -.07, -.47, -.83]

// Sample the tapered tail with room for the guard hairs. Bend each plate
// into a chevron, bevel the rim, then inlay two flush light guides.
function plate(row) {
  const front = bands[row], rear = bands[row + 1], hinge = new T.Vector3()
  function surface(u, v, lift, p) {
    const a = .055 + u * (row === 3 ? 1.26 : 1.44)
    const w = rear + (front - rear) * v + .073 * sin(u * PI) - .048 * u
    const k = sqrt(1 - w * w), back = smoothstep(-w, -.3, 1)
    const x = 4.35 * (1 - .3 * back * back - .1 * smoothstep(w, .2, 1))
    const y = 3.7 * (1 - .28 * back)
    return p.set((x + 1.18 + lift) * k * sin(a), .5 + (y + 1.18 + lift) * k * cos(a), -5.6 + (7.08 + lift) * w)
  }
  surface(0, .5, 0, hinge)
  const p = new T.Vector3()
  function build(patches) {
    const xyz = [], colors = [], indices = []
    for (const [left, right, stops, height, tint] of patches) {
      let previous
      for (let n = 0; n < stops.length; n++) {
        const start = xyz.length / 3
        for (let i = 0; i <= 22; i++) {
          const x = i / 22, u = left + (right - left) * x
          const chamfer = Math.max(0, 1 - Math.min(u, 1 - u) * 11)
          const v = .5 + (stops[n] - .5) * (1 - chamfer * .26)
          surface(u, v, height[n], p).sub(hinge)
          xyz.push(p.x, p.y, p.z)
          const c = tint[n]
          colors.push(c.r, c.g, c.b)
          if (n && i) {
            const b = previous + i, d = start + i
            indices.push(b - 1, d - 1, b, b, d - 1, d)
          }
        }
        previous = start
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setIndex(indices); g.computeVertexNormals()
    return g
  }
  const body = build([
    [0, 1, [.02, .02, .065, .11, .17, .29, .66, .78, .83, .95, .98, .98],
      [-.25, .04, .12, .14, .12, .17, .2, .18, .14, .08, 0, -.25],
      [inset, edge, gold, gold, edge, blue, blue, edge, inset, edge, edge, inset]],
    [.055, .11, [.2, .25, .71, .74], [.17, .26, .28, .2], [edge, gold, gold, edge]],
    [.79, .94, [.25, .33, .56, .62], [.18, .24, .26, .23], [inset, edge, edge, gold]]
  ])
  const light = new T.Color(1, 1, 1)
  const strip = (a, b, c, d) => [a, b, [c, d], [.235, .235], [light, light]]
  const rails = build([strip(.15, .65, .30, .363), strip(.68, .746, .30, .363), strip(.012, .045, .27, .72)])
  return {hinge, body, rails}
}

export function createShell(scene, layer = 0) {
  const root = new T.Group(), pairs = []
  root.name = 'Bionic shell'
  root.matrixAutoUpdate = false; root.visible = false; scene.add(root)
  const metal = lit(new T.MeshStandardMaterial({vertexColors: true, metalness: .57, roughness: .28, emissive: 0x027271, side: T.DoubleSide}))
  const light = new T.MeshBasicMaterial({side: T.DoubleSide})
  for (let i = 0; i < bands.length - 1; i++) {
    const {hinge, body, rails} = plate(i), pivot = new T.Group()
    const lid = new T.Mesh(body, metal), line = new T.Mesh(rails, light)
    lid.castShadow = lid.receiveShadow = true
    pivot.position.copy(hinge); pivot.add(lid, line)
    const left = pivot.clone()
    left.position.x *= -1
    root.add(pivot, left); pairs.push({pivot, left, hinge, body, rails})
  }
  root.traverse(o => o.layers.set(layer))
  let progress = 0, seconds = 0
  function update(dt, tail, armed, visible) {
    progress = T.MathUtils.clamp(progress + dt * (armed ? 1 / .98 : -1 / .43), 0, 1)
    root.visible = visible && progress > 0
    if (!root.visible) return
    seconds += dt
    root.matrix.copy(tail.matrixWorld)
    root.matrixWorldNeedsUpdate = true
    // Front to back, a short lift, then easing down against the coat. The
    // reverse sweep when spent starts exactly at the current pose.
    for (let i = 0; i < pairs.length; i++) {
      const {pivot, left, hinge} = pairs[i]
      const k = ease(progress, .135 * i, .59 + .135 * i)
      const lift = sin(k * PI)
      pivot.visible = left.visible = k > .001
      pivot.position.y = left.position.y = hinge.y + lift * .75
      pivot.rotation.z = 1.12 * (1 - k) - .05 * sin(PI * k * 2)
      left.rotation.z = -pivot.rotation.z
      pivot.scale.setScalar(k); left.scale.set(-k, k, k)
    }
    const pulse = .5 + .5 * cos(seconds * 3.2), surge = sin(progress * PI)
    light.color.setRGB(.35, 2.7, 2.14).multiplyScalar(1 + .44 * pulse + 1.5 * surge)
    metal.emissiveIntensity = .09 + .1 * pulse + .6 * surge
  }
  function dispose() {
    root.removeFromParent()
    for (const {body, rails} of pairs) { body.dispose(); rails.dispose() }
    metal.dispose(); light.dispose()
  }
  return {update, dispose}
}

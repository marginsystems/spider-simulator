// The swatter people see. Its net and neck are the game's own meshes, in the game's own place. The wire is bent so that a fist fits
// round its end, and there is a handle to hold. The real one stays in charge of everything and is only not drawn.
import * as T from 'three'
import {FROM, GRIP, bend} from './plan.js'
const ROWS = 30, RING = 10, WIRE = .0023, START = .062, END = GRIP - .03
export function createProp(swatter, look = m => m) {
  const g = swatter.g, own = g.children.filter(o => o.isMesh), [head, neck, rod] = own, was = own.map(o => o.visible), group = new T.Group(), plastic = look(head.material), metal = look(rod.material); group.name = 'cook swatter'
  const mesh = (geometry, material, like) => { const o = new T.Mesh(geometry, material); if (like) { o.position.copy(like.position); o.quaternion.copy(like.quaternion); o.scale.copy(like.scale) } o.castShadow = o.receiveShadow = true; o.frustumCulled = false; group.add(o); return o }
  mesh(head.geometry, plastic, head); mesh(neck.geometry, plastic, neck)
  const wire = new T.BufferGeometry(), at = new Float32Array(ROWS * RING * 3), out = new Float32Array(ROWS * RING * 3), index = []
  for (let r = 0; r < ROWS - 1; r++) for (let i = 0; i < RING; i++) { const a = r * RING + i, b = r * RING + (i + 1) % RING; index.push(a, a + RING, b, b, a + RING, b + RING) }
  wire.setAttribute('position', new T.BufferAttribute(at, 3)); wire.setAttribute('normal', new T.BufferAttribute(out, 3)); wire.setIndex(index); mesh(wire, metal)
  // A slim handle, thicker in the middle, with a round end.
  const line = [[.0001, -.070], [.0042, -.0695], [.0062, -.067], [.0074, -.060], [.0085, -.040], [.0095, -.012], [.0096, .012], [.0090, .040], [.0086, .062], [.0088, .072], [.0078, .079], [.0050, .0825], [.0001, .0835]].map(p => new T.Vector2(...p)), handle = mesh(new T.LatheGeometry(new T.SplineCurve(line).getPoints(48).map(p => new T.Vector2(Math.max(p.x, .0001), p.y)), 20).rotateX(Math.PI / 2), plastic)
  let shape = -1
  function form(rise) {
    if (Math.abs(rise - shape) < 1e-4) return
    shape = rise
    for (let r = 0; r < ROWS; r++) {
      const z = START + (END - START) * r / (ROWS - 1), slope = rise * (bend(z + .002) - bend(z - .002)) / .004, k = 1 / Math.hypot(1, slope), y = .002 + rise * bend(z)
      for (let i = 0; i < RING; i++) { const a = i / RING * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), n = (r * RING + i) * 3; out[n] = c; out[n + 1] = s * k; out[n + 2] = -s * slope * k; at[n] = c * WIRE; at[n + 1] = y + out[n + 1] * WIRE; at[n + 2] = z + out[n + 2] * WIRE }
    }
    wire.attributes.position.needsUpdate = wire.attributes.normal.needsUpdate = true; handle.position.set(0, .002 + rise, GRIP)
  }
  form(.068)
  return {
    group, form,
    take() { for (const o of own) o.visible = false },
    follow({at, turn}, rise) { form(rise); group.position.copy(at); group.quaternion.copy(turn) },
    dispose() { own.forEach((o, i) => { o.visible = was[i] }); wire.dispose(); handle.geometry.dispose(); group.removeFromParent() }
  }
}
export {FROM}

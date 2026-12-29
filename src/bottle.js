// A green bottle fly, Lucilia sericata, about 10 mm long. Like the spider it is made
// here from shapes, with no model file. One unit is 1.85 mm. +Z is forward, +Y is up.
// Its proportions were read off close-up footage of living ones: a boxy thorax with a groove across it, an abdomen of
// four plates, a silver face between two dark eyes, and legs longer than the body is wide.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lit} from './light.js'
import {REMIX} from './remix.config.js'

const V = T.Vector3, {smoothstep, lerp} = T.MathUtils
export const UNIT = .00185 * REMIX.flies.size, FLOOR = -2
// Every corner of `g` moves with this part. The other two numbers are for the wings.
const follow = (g, part, b = 0, c = 0) => { const {count} = g.attributes.position, own = new Uint8Array(count * 4); for (let i = 0; i < count; i++) own.set([part, b, c], i * 4); return g.setAttribute('skinIndex', new T.BufferAttribute(own, 4)) }
const seeded = seed => () => ((seed = Math.imul(seed ^ seed >>> 15, 1 | seed)), (seed ^= seed + Math.imul(seed ^ seed >>> 7, 61 | seed)), ((seed ^ seed >>> 14) >>> 0) / 4294967296)

const GREEN = new T.Color(...REMIX.flies.body), COPPER = new T.Color(...REMIX.flies.shine), BLUE = new T.Color(...REMIX.flies.belly), BLACK = new T.Color(.012, .011, .012)
const SILVER = new T.Color(.2, .2, .185), EYE = new T.Color(...REMIX.flies.eyes), PALE = new T.Color(.2, .165, .105), BROWN = new T.Color(.05, .026, .013), SOOT = new T.Color(.03, .029, .03)

// The parts that move. A leg has four: thigh, shin, and the foot in two halves. Every point belongs to exactly one part and
// is written down in the frame of that part, so a fly is one shape and one draw, however it stands. See fly-pose.js.
export const BODY = 0, HEAD = 1, ROSTRUM = 2, HAUSTELLUM = 3, ABDOMEN = 4, LEGS = 5, WINGS = 29, BEAT = 31, PARTS = 32
// Where they are joined, for the right side. Legs from front to back: hip, and the length of each part.
export const JOINTS = {
  neck: new V(0, .06, 1.1), mouth: new V(0, -.5, .44), snout: .5, waist: new V(0, -.02, -.98), wing: new V(.7, .44, -.38),
  legs: [{hip: new V(.42, -.98, .9), bone: [1.25, 1.12, .58, .62]}, {hip: new V(.6, -.96, .04), bone: [1.42, 1.32, .68, .7]}, {hip: new V(.52, -.96, -.62), bone: [1.58, 1.52, .74, .74]}]
}

// Every part carries its own metalness, roughness and a mark for faceted eyes.
export function finish(g, paint, metal, rough, facet = 0) {
  g = g.index ? g : mergeVerticesSafe(g); g.deleteAttribute('uv')
  const p = g.attributes.position, n = g.attributes.normal, colour = new Float32Array(p.count * 3), surf = new Float32Array(p.count * 3), c = new T.Color(), a = new V(), b = new V()
  for (let i = 0; i < p.count; i++) {
    if (paint.isColor) c.copy(paint); else paint(a.fromBufferAttribute(p, i), b.fromBufferAttribute(n, i), c)
    colour.set([c.r, c.g, c.b], i * 3); surf.set([metal, rough, facet], i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(colour, 3)); g.setAttribute('surf', new T.BufferAttribute(surf, 3))
  return g
}
const mergeVerticesSafe = g => { g.setIndex([...Array(g.attributes.position.count).keys()]); return g }
export function blob([x, y, z], [rx, ry, rz], shape, w = 28, h = 20) {
  const g = new T.SphereGeometry(1, w, h), p = g.attributes.position, d = new V()
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i); const k = shape ? shape(d) : 1; p.setXYZ(i, x + d.x * rx * k, y + d.y * ry * k, z + d.z * rz) }
  g.computeVertexNormals(); return g
}
const up = new V(0, 1, 0), turn = new T.Quaternion(), way = new V()
export function rod(from, to, r0, r1, sides = 7) {
  way.subVectors(to, from); const length = way.length(), g = new T.CylinderGeometry(r1, r0, length, sides, 1)
  g.applyQuaternion(turn.setFromUnitVectors(up, way.normalize())); g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
  return g
}
// A hair: three sides, bent once, down to a point.
function hair(list, at, dir, length, width = .02, bend = .25, paint = BLACK) {
  const side = new V(dir.y, dir.z, -dir.x).cross(dir).normalize(), over = new V().crossVectors(dir, side), p = [], mid = at.clone().addScaledVector(dir, length * .5), tip = at.clone().addScaledVector(dir, length); tip.z -= bend * length; tip.y -= bend * length * .3
  for (const [c, w] of [[at, width], [mid, width * .62]]) for (let i = 0; i < 3; i++) { const a = i * 2.0944; p.push(c.x + (side.x * Math.cos(a) + over.x * Math.sin(a)) * w, c.y + (side.y * Math.cos(a) + over.y * Math.sin(a)) * w, c.z + (side.z * Math.cos(a) + over.z * Math.sin(a)) * w) }
  p.push(tip.x, tip.y, tip.z); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(14), 2))
  g.setIndex([0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 2, 0, 3, 2, 3, 5, 3, 4, 6, 4, 5, 6, 5, 3, 6]); g.computeVertexNormals(); list.push(finish(g, paint, 1, .75, .25)) // black all through, so that it does not glitter
}
// A closed shape round the Z axis. `at` says where the point in direction d of a ball ends up.
function hull(at, w, h) {
  const g = new T.SphereGeometry(1, w, h).rotateX(Math.PI / 2), p = g.attributes.position, d = new V(), o = new V()
  for (let i = 0; i < p.count; i++) { at(d.fromBufferAttribute(p, i).normalize(), o); p.setXYZ(i, o.x, o.y, o.z) }
  g.computeVertexNormals()
  // Where the ball was cut open both edges take the same normal, or a line shows.
  const n = g.attributes.normal; for (let y = 0; y <= h; y++) { const i = y * (w + 1), j = i + w; d.fromBufferAttribute(n, i).add(o.fromBufferAttribute(n, j)).normalize(); n.setXYZ(i, d.x, d.y, d.z); n.setXYZ(j, d.x, d.y, d.z) }
  return g
}
const steep = (at, d, out) => { const a = at(d, new V()), u = new V(d.y, d.z, -d.x).cross(d).normalize(), w = new V().crossVectors(d, u), b = at(u.multiplyScalar(.02).add(d).normalize(), new V()).sub(a), c = at(w.multiplyScalar(.02).add(d).normalize(), new V()).sub(a); out.crossVectors(b, c).normalize(); return out.dot(d) < 0 ? out.negate() : out }
// A tube along +Z through these rings: [z, radius].
function tube(rings, sides, flat = 1) {
  const p = [], uv = [], index = [], n = rings.length
  rings.forEach(([z, r]) => { for (let i = 0; i < sides; i++) { const a = i / sides * Math.PI * 2; p.push(Math.cos(a) * r * flat, Math.sin(a) * r, z); uv.push(0, 0) } })
  for (let k = 0; k < n - 1; k++) for (let i = 0; i < sides; i++) { const a = k * sides + i, b = k * sides + (i + 1) % sides; index.push(a, b, a + sides, b, b + sides, a + sides) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return g
}

const box = (x, y, p) => { const r = Math.hypot(x, y) || 1; return ((Math.abs(x) / r) ** p + (Math.abs(y) / r) ** p) ** (-1 / p) }, bump = (v, at, wide) => Math.exp(-(((v - at) / wide) ** 2))
// The thorax: square in the shoulders, a groove across the back that stops short of the middle, and seams down the sides.
function thorax(d, o) {
  const blunt = Math.min(1.5, (1 - Math.abs(d.z) ** 3) ** .42 / Math.max(.05, Math.sqrt(1 - d.z * d.z))), k = lerp(1, box(d.x, d.y, 2.7), .75) * blunt, z = d.z * 1.2, top = smoothstep(d.y, .05, .5), side = smoothstep(Math.abs(d.x), .12, .4)
  const seam = .085 * bump(z, .1, .06) * top * (.25 + .75 * side) + .035 * bump(z, -.82, .05) * top + .035 * bump(z, .3, .05) * (1 - top) + .035 * bump(z, -.35, .05) * (1 - top), knob = .07 * bump(z, .8, .2) * bump(Math.abs(d.x), .68, .2) * bump(d.y, .5, .25)
  const s = k * (1 - seam + knob); return o.set(d.x * .93 * s, d.y * (d.y > 0 ? .9 : .84) * s, z)
}
// The abdomen: four plates, each edge standing over the next plate. In the frame of the waist.
const EDGES = [0, .3, .54, .77, 1.01], plate = s => { let i = 0; while (s > EDGES[i + 1]) i++; return [i, (s - EDGES[i]) / (EDGES[i + 1] - EDGES[i])] }
function abdomen(d, o) {
  const s = (1 - d.z) / 2, [, t] = plate(s), k = (.945 + .055 * smoothstep(t, 0, .75)) * lerp(1, box(d.x, d.y, 2.3), .5) * (1 + .06 * Math.sin(s * 3.1) - .13 * s * s * s); return o.set(d.x * .98 * k, d.y * .84 * k - .06 - .2 * s * s, -1.08 + d.z * 1.2)
}
// Green that turns to copper where it faces up and to blue below, darker in every seam.
const metal = (p, n, c) => { c.copy(GREEN).lerp(BLUE, .85 * smoothstep(-n.y, -.35, .7)).lerp(COPPER, .7 * smoothstep(n.y, .5, .95) * (.55 + .45 * Math.sin(p.z * 4.2 + 1.2)) + .1 * Math.sin(p.x * 3 + p.z * 2)).multiplyScalar(1 - .75 * smoothstep(-n.y, .55, .95)) }
const back = (p, n, c) => { metal(p, n, c); const z = p.z, top = smoothstep(n.y, .1, .6); c.multiplyScalar(1 - .6 * bump(z, .1, .05) * top * smoothstep(Math.abs(p.x), .1, .35) - .5 * bump(z, -.82, .05) * top - .45 * (bump(z, .3, .05) + bump(z, -.35, .05)) * (1 - top)) }
const banded = (p, n, c) => { const [i, t] = plate((1 - (p.z + 1.08) / 1.2) / 2); metal(p, n, c); if (!i) c.lerp(BLACK, .55); c.lerp(COPPER, .4 * smoothstep(n.y, .2, .8) * bump(t, .45, .3)); c.multiplyScalar(1 - .7 * smoothstep(t, .87, .96) * (i < 3 ? 1 : .4)) }

export function bottleFly() {
  const random = seeded(11), all = [], d = new V(), n = new V(), at = new V()
  // Everything in `parts` moves with `bone`.
  const on = (bone, parts) => { all.push(follow(mergeGeometries(parts), bone)) }
  const bristle = (list, on, dir, length, width, lean = -.85, lift = .12) => { d.copy(dir).normalize(); on(d, at); steep(on, d, n).add(new V(0, lift, lean)).normalize(); hair(list, at.clone(), n.clone(), length, width) }

  const body = [finish(hull(thorax, 40, 34), back, 1, .25), finish(blob([0, .47, -1.04], [.6, .27, .42], null, 18, 12), metal, 1, .27)], up = (x, z) => new V(x / .93, Math.sqrt(Math.max(.02, 1 - (x / .93) ** 2 - (z / 1.2) ** 2)), z / 1.2)
  // The long bristles stand in rows, front to back. Between them lies a short pile.
  for (const s of [-1, 1]) {
    for (const [x, ...row] of [[.12, .72, .4, -.12, -.42, -.7], [.36, .66, .36, -.1, -.4, -.68], [.64, .62, .28, -.2, -.55], [.8, .5, .05, -.35]]) for (const z of row) bristle(body, thorax, up(x * s, z), .3 + .22 * smoothstep(-z, -.6, .7) + random() * .06, .017)
    for (const [x, z, long] of [[.18, -1.42, .62], [.36, -1.3, .56], [.46, -1.12, .42]]) hair(body, new V(x * s, .56, z), new V(.25 * s, .42, -1).normalize(), long, .018)
    // Hip joints, the pale scales behind the wing root, and the knobs that steer: what is left of the second pair of wings.
    ;[[.3, -.5, .7, .2], [.36, -.62, .02, .22], [.32, -.6, -.52, .21]].forEach(([x, y, z, r], i) => { const {hip} = JOINTS.legs[i], end = new V(hip.x * s, hip.y, hip.z); body.push(finish(rod(new V(x * s, y, z), end, r, .125, 10), SOOT, .3, .42), finish(blob(end.toArray(), [.125, .125, .125], null, 10, 8), SOOT, .3, .42)); for (let k = 0; k < 4; k++) hair(body, new V(lerp(x, hip.x, .5 + k * .12) * s + .1 * s, lerp(y, hip.y, .5 + k * .12), z + (random() - .5) * .2), new V(.5 * s, -.7, .3 - random() * .6).normalize(), .26, .014) })
    for (const [x, y, z, a, b, tip] of [[.72, .24, -.92, .34, .36, .75], [.7, .36, -.66, .26, .26, .4]]) { const scale = blob([0, 0, 0], [a, .06, b], null, 14, 8); scale.rotateX(-.18); scale.rotateZ(-tip * s); scale.translate(x * s, y, z); body.push(finish(scale, (p, n, c) => c.copy(PALE).lerp(BROWN, .35 * smoothstep(Math.hypot(p.x - x * s, p.z - z), a * .6, a)), 0, .5)) }
    const root = new V(.78 * s, .02, -.78), knob = new V(1.02 * s, -.04, -.96); body.push(finish(rod(root, knob, .022, .018, 5), PALE, 0, .5), finish(blob(knob.toArray(), [.055, .05, .065], null, 8, 6), PALE, 0, .5), finish(blob([.74 * s, .4, -.34], [.16, .1, .16], null, 10, 8), BROWN, 0, .5))
  }
  for (let i = 0; i < 150; i++) { const a = random() * 6.283, y = .12 + .86 * random(), r = Math.sqrt(1 - y * y); bristle(body, thorax, d.set(Math.cos(a) * r, y, Math.sin(a) * r).clone(), .09 + random() * .08, .009) }
  on(BODY, body)

  // Head, in the frame of the neck: black behind, silver in front and round the eyes, a black stripe between them.
  const face = []; face.push(finish(blob([0, .02, .3], [.94, .78, .4], p => lerp(1, box(p.x, p.y, 2.4), .6), 28, 18), (p, n, c) => c.copy(SOOT).lerp(SILVER, .7 * smoothstep(p.z, .4, .56) + .4 * smoothstep(-p.y, .4, .7)), .1, .6))
  face.push(finish(blob([0, -.16, .56], [.33, .5, .3], null, 26, 20), (p, n, c) => c.copy(SILVER).lerp(BLACK, .8 * bump(p.x, 0, .1) * smoothstep(p.y, -.35, -.05)).multiplyScalar(1 - .5 * bump(Math.abs(p.x), .2, .035)), .25, .45))
  face.push(finish(blob([0, .42, .47], [.17, .36, .3], null, 14, 10), BLACK, 0, .55), finish(blob([0, -.5, .56], [.3, .13, .24], null, 14, 8), SOOT, 0, .5))
  for (const s of [-1, 1]) {
    // The eye is a cap that wraps round the side of the head, in a silver rim.
    const place = g => g.rotateZ(.08 * s).rotateY(.3 * s).translate(.58 * s, .1, .42), square = p => lerp(1, box(p.x, p.y, 2.2), .5), rim = new T.TorusGeometry(1, .5, 5, 36), p = rim.attributes.position
    for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i); const r = Math.hypot(d.x, d.y), c = d.x / r, e = d.y / r, k = square({x: c * .45, y: e * .71}); p.setXYZ(i, c * (.45 * k + (r - 1) * .055), e * (.71 * k + (r - 1) * .055), d.z * .1 - .13) } rim.computeVertexNormals()
    const eye = blob([0, 0, 0], [.46, .72, .58], square, 34, 26), q = eye.attributes.position; for (let i = 0; i < q.count; i++) if (q.getZ(i) < 0) q.setZ(i, q.getZ(i) * .35) // round in front, flat where it sits on the head
    eye.computeVertexNormals()
    face.push(finish(place(eye), EYE, .05, .33, 1), finish(place(rim), SILVER, .2, .6), finish(blob([.44 * s, -.5, .42], [.32, .22, .3], null, 14, 10), SILVER, .15, .5))
    // Feelers: two short joints, then a long one that hangs down, with a feathered bristle.
    const root = new V(.07 * s, .2, .8), joint = new V(.09 * s, .06, .9), hang = blob([0, 0, 0], [.062, .19, .07], null, 10, 10).rotateX(-.18).translate(.1 * s, -.13, .92), plume = new V(.72 * s, .25, .62).normalize(), from = new V(.12 * s, -.02, .96)
    face.push(finish(rod(root, joint, .045, .055, 7), SOOT, 0, .6), finish(hang, SOOT, 0, .75)); hair(face, from, plume, .52, .013, 0); for (let i = 0; i < 7; i++) for (const way of [-1, 1]) hair(face, from.clone().addScaledVector(plume, .08 + i * .055), new V(plume.x * .5 - .5 * way * s, plume.y + way * .75, plume.z * .5).normalize(), .15 - i * .012, .006, 0)
    for (let i = 0; i < 7; i++) hair(face, new V((.15 + .012 * i) * s, .3 + i * .075, .76 - i * i * .009), new V(-.3 * s, .55, .75 - i * .18).normalize(), .2 + i * .02, .014, .1)
    for (const [x, y, z, l] of [[.2, -.44, .8, .42], [.24, -.52, .76, .24], [.3, -.6, .64, .2], [.38, -.66, .5, .2], [.46, -.68, .36, .18]]) hair(face, new V(x * s, y, z), new V(.25 * s, -.35, .8).normalize(), l, .015, 0)
    for (let i = 0; i < 9; i++) { const a = .5 + i * .24; hair(face, new V(Math.cos(a) * .9 * s, Math.sin(a) * .74 * (i < 7 ? 1 : .9), .1), new V(Math.cos(a) * .5 * s, Math.sin(a) * .5, -.5).normalize(), .13, .01, 0) }
    hair(face, new V(.14 * s, .74, .3), new V(.25 * s, .8, .1).normalize(), .34, .016, .1)
  }
  for (const [x, z] of [[0, .5], [-.06, .4], [.06, .4]]) face.push(finish(blob([x, .765, z], [.034, .03, .034], null, 7, 5), BROWN, 0, .15))
  on(HEAD, face)

  // The mouth folds away under the head. First part and second part, both along +Z, then the two soft lips that dab and drink.
  const first = [finish(tube([[-.08, .15], [.1, .2], [.36, .15], [.5, .1]], 10), SOOT, .1, .5)], second = [finish(tube([[-.04, .09], [.1, .115], [.34, .1], [.5, .075], [.56, .09]], 10), BLACK, .1, .3)]
  for (const s of [-1, 1]) { first.push(finish(rod(new V(.12 * s, -.08, .26), new V(.17 * s, -.2, .5), .028, .042, 6), BROWN, 0, .6)); second.push(finish(blob([.085 * s, 0, .63], [.115, .17, .085], null, 12, 10), (p, n, c) => c.copy(BROWN).lerp(PALE, .3 * smoothstep(p.z, .63, .72)).multiplyScalar(.75 + .25 * Math.sin(p.y * 90)), 0, .32)); for (let i = 0; i < 5; i++) hair(second, new V(.17 * s, -.1 + i * .05, .62), new V(s, -.4 + i * .2, .5).normalize(), .1, .007, 0) }
  on(ROSTRUM, first); on(HAUSTELLUM, second)

  // Abdomen: a fringe of bristles along the end of each plate, longer towards the tip.
  const bag = [finish(hull(abdomen, 36, 42), banded, 1, .24)]
  for (let i = 1; i < 4; i++) { const z = 1 - 2 * (EDGES[i] - .012), r = Math.sqrt(1 - z * z), many = 15 + i; for (let k = 0; k < many; k++) { const a = -.5 + 4.14 * (k + .3 * random()) / (many - 1); bristle(bag, abdomen, d.set(Math.cos(a) * r, Math.sin(a) * r, z).clone(), .17 + i * .065 + random() * .05, .013 + i * .0015, -1.1, 0) } }
  for (let i = 0; i < 46; i++) { const z = -.7 - .27 * random(), r = Math.sqrt(1 - z * z), a = random() * 6.283; bristle(bag, abdomen, d.set(Math.cos(a) * r, Math.sin(a) * r, z).clone(), .26 + random() * .2, .015, -.5, 0) }
  for (let i = 0; i < 130; i++) { const z = .5 - 1.35 * random(), r = Math.sqrt(1 - z * z), a = random() * 6.283; bristle(bag, abdomen, d.set(Math.cos(a) * r, Math.sin(a) * r, z).clone(), .09 + random() * .07, .009, -1.3, 0) }
  on(ABDOMEN, bag)

  // Legs, each part along +Z with its outer side up.
  JOINTS.legs.forEach(({bone: [a, b, c, e]}, pair) => {
    for (let side = 0; side < 2; side++) {
      const bone = LEGS + (pair * 2 + side) * 4, thick = [.95, .84, .88][pair], thigh = [finish(tube([[-.05, .07], [.05, .1 * thick], [a * .3, .15 * thick], [a * .62, .135 * thick], [a * .9, .088], [a, .08]], 10, .82), (p, n, c) => c.copy(BLACK).lerp(GREEN, .16), .5, .4), finish(blob([0, 0, a], [.078, .078, .078], null, 8, 6), BLACK, 0, .4)]
      const shin = [finish(tube([[0, .066], [b * .12, .07], [b * .6, .064], [b * .94, .06], [b, .045]], 8), (p, n, c) => c.copy(BLACK).lerp(BROWN, .3), 0, .5)], heel = [finish(tube([[0, .043], [.05, .05], [c * .92, .044], [c, .028]], 7), BLACK, 0, .5)], foot = []
      for (let i = 0; i < 13; i++) { const t = .15 + .8 * i / 13, under = i % 3; hair(thigh, new V((random() - .5) * .1, (under ? -.11 : .11) * thick, a * t), new V((random() - .5) * .8, under ? -.9 : .8, .55).normalize(), .15 + random() * .15, .011, 0) }
      for (let i = 0; i < 18; i++) { const strong = i % 4 === 0, w = random() * 6.283; hair(shin, new V(Math.cos(w) * .055, Math.sin(w) * .055, b * (.1 + .86 * i / 18)), new V(Math.cos(w) * .75, Math.sin(w) * .75, .7).normalize(), strong ? .26 : .11 + random() * .05, strong ? .015 : .009, 0) }
      for (let i = 0; i < 10; i++) { const w = random() * 6.283; hair(heel, new V(Math.cos(w) * .04, Math.sin(w) * .04, c * (.1 + .085 * i)), new V(Math.cos(w) * .6, Math.sin(w) * .6, .8).normalize(), .08, .008, 0) }
      // Four short joints, two claws and the two pale pads that hold on to glass.
      const short = (e - .06) / 4; for (let i = 0; i < 4; i++) { foot.push(finish(tube([[i * short, .028], [i * short + short * .75, .047], [(i + 1) * short, .036]], 6), BLACK, 0, .5)); for (const s of [-1, 1]) hair(foot, new V(.03 * s, -.02, (i + .7) * short), new V(.6 * s, -.3, .8).normalize(), .075, .008, 0) }
      for (const s of [-1, 1]) { hair(foot, new V(.022 * s, .01, e - .07), new V(.42 * s, .35, .85).normalize(), .15, .016, 0); foot.push(finish(blob([.045 * s, -.022, e + .01], [.036, .014, .058], null, 7, 5), (p, n, c) => c.copy(PALE).lerp(BROWN, .55), 0, .8)) }
      ;[thigh, shin, heel, foot].forEach((g, i) => on(bone + i, g))
    }
  })
  // The hairs come last in the list, so that a fly can be drawn without them: `solid` is where they begin.
  const whole = mergeGeometries(all), {index, attributes: {surf}} = whole, bare = [], fur = []; for (let i = 0; i < index.count; i += 3) (surf.getZ(index.getX(i)) === .25 ? fur : bare).push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
  whole.setIndex([...bare, ...fur]); return {body: whole, solid: bare.length, jointed: true, wings: true}
}

// What REMIX.md asks for is simpler: one body, and two front legs that swing. It becomes a shape of the same kind.
export function rigid({body, fronts = [], hips = [], wings = true}) {
  // A model from a file may have no colours, a texture instead, and numbers packed in its own way. All pieces get the same kind: plain ones.
  const pieces = [body, ...fronts], named = ['position', 'normal', 'uv', 'color', 'surf'].filter(k => k !== 'uv' || pieces.some(p => p.attributes.uv))
  const all = pieces.map((from, i) => {
    const count = from.attributes.position.count, g = new T.BufferGeometry().setIndex(from.index ? [...from.index.array] : Array.from({length: count}, (_, n) => n))
    for (const k of named) { const a = from.attributes[k], size = k === 'uv' ? 2 : 3; g.setAttribute(k, new T.Float32BufferAttribute(Float32Array.from({length: count * size}, (_, n) => a ? a.getComponent(Math.floor(n / size), n % size) : k === 'color' ? 1 : 0), size)) }
    if (!from.attributes.normal) g.computeVertexNormals(); return follow(g, i ? LEGS + (i - 1) * 4 : BODY)
  })
  return {body: mergeGeometries(all), hips, wings}
}

// Each point follows one part, so one matrix is read for it and not four that are then blended.
const ONE = {
  skinbase_vertex: 'mat4 bone=getBoneMatrix(skinIndex.x);',
  skinnormal_vertex: 'objectNormal=mat3(bone)*objectNormal;',
  skinning_vertex: 'transformed=(bone*vec4(transformed,1.)).xyz;'
}
const follows = (s, how = ONE) => { for (const k in how) s.vertexShader = s.vertexShader.replace(`#include <${k}>`, `#ifdef USE_SKINNING\n${how[k]}\n#endif`) }
// Makes any material follow the parts of a fly, also one of a remix.
export function jointed(m) {
  const before = m.onBeforeCompile, was = m.customProgramCacheKey(); m.onBeforeCompile = function (s, r) { before.call(this, s, r); follows(s) }; m.customProgramCacheKey = () => 'jointed ' + was; return m
}
export function bottleShadow() {
  const m = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking}); m.onBeforeCompile = s => follows(s); m.customProgramCacheKey = () => 'bottle shadow'; return m
}

export function bottleSkin() {
  const m = lit(new T.MeshPhysicalMaterial({color: 0xffffff, vertexColors: true, metalness: 1, roughness: 1, iridescence: .4, iridescenceIOR: 1.6, iridescenceThicknessRange: [260, 420], envMapIntensity: 1.25})), before = m.onBeforeCompile
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r)
    s.vertexShader = 'attribute vec3 surf;varying vec3 vSurf,vSpot,vWay;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf=surf;vSpot=position;vWay=normal;')
    s.fragmentShader = `varying vec3 vSurf,vSpot,vWay;
      float cell(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
      float grain(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(cell(i),cell(i+vec3(1,0,0)),f.x),mix(cell(i+vec3(0,1,0)),cell(i+vec3(1,1,0)),f.x),f.y),mix(mix(cell(i+vec3(0,0,1)),cell(i+vec3(1,0,1)),f.x),mix(cell(i+vec3(0,1,1)),cell(i+vec3(1,1,1)),f.x),f.y),f.z);}
      // Distance to the edge of a hexagonal cell: one lens of a compound eye.
      float lens(vec2 p){vec2 s=vec2(1.,1.732),a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5,g=dot(a,a)<dot(b,b)?a:b;g=abs(g);return .5-max(dot(g,s*.5),g.x);}
      ` + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vSurf.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSurf.x;')
      .replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      {
        float relief=0.,size;
        if(vSurf.z>.5){vec3 w=normalize(vWay);vec2 q=vec2(atan(w.x,w.z),asin(clamp(w.y,-1.,1.)))*15.;size=length(fwidth(q));float e=smoothstep(.0,.22,lens(q))*(1.-smoothstep(.16,.4,size));relief=e*.0045;diffuseColor.rgb*=mix(.5+.7*e,1.,smoothstep(.16,.4,size));}
        else if(vSurf.x>.8&&vSurf.z<.1){size=length(fwidth(vSpot))*22.;float fade=1.-smoothstep(.4,1.2,size);float g=grain(vSpot*22.);relief=(g*.6+grain(vSpot*47.)*.4)*.006*fade;diffuseColor.rgb*=.72+.5*grain(vSpot*9.);roughnessFactor+=.05+.12*g*fade+.06*(1.-fade);}
        vec3 px=dFdx(vViewPosition),py=dFdy(vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);
        // Relief is in fly units, positions are in metres.
        vec3 slope=sign(det)*(dFdx(relief)*r1+dFdy(relief)*r2)*${UNIT};normal=normalize(abs(det)*normal+slope);
      }`).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.iridescence*=step(.8,vSurf.x)*step(vSurf.z,.1);')
  }
  m.customProgramCacheKey = () => 'bottle'
  return m
}

// The wing, drawn once: a clear membrane, brown veins and a slightly smoky root.
function wingPicture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')
  const outline = () => { g.beginPath(); g.moveTo(8, 226); g.bezierCurveTo(180, 96, 520, 40, 800, 92); g.bezierCurveTo(960, 124, 1020, 196, 1012, 262); g.bezierCurveTo(1000, 380, 800, 470, 560, 474); g.bezierCurveTo(380, 474, 250, 430, 170, 360); g.bezierCurveTo(110, 322, 40, 290, 8, 226) }
  outline(); g.save(); g.clip()
  const haze = g.createLinearGradient(0, 0, 1024, 0); haze.addColorStop(0, 'rgba(70,46,24,.55)'); haze.addColorStop(.2, 'rgba(110,100,86,.1)'); haze.addColorStop(1, 'rgba(120,118,112,.06)'); g.fillStyle = haze; g.fillRect(0, 0, 1024, 512)
  g.strokeStyle = 'rgba(38,24,14,.92)'; g.lineCap = 'round'
  const vein = (w, ...p) => { g.lineWidth = w * 1.5; g.beginPath(); g.moveTo(p[0], p[1]); g.bezierCurveTo(...p.slice(2)); g.stroke() }
  vein(11, 8, 224, 180, 100, 520, 44, 800, 96); vein(7, 30, 226, 200, 140, 400, 92, 560, 62); vein(6, 60, 228, 260, 170, 560, 112, 850, 108); vein(6, 60, 230, 300, 200, 640, 168, 985, 190)
  vein(6, 60, 234, 300, 250, 560, 262, 760, 262); vein(6, 760, 262, 850, 262, 860, 214, 976, 182) // the elbow vein that marks a blow fly
  vein(5, 70, 240, 260, 290, 480, 350, 690, 452); vein(5, 70, 244, 200, 310, 300, 380, 380, 462); vein(5, 470, 178, 474, 206, 470, 230, 462, 256); vein(5, 700, 262, 670, 300, 650, 350, 610, 416)
  g.restore(); g.lineWidth = 4; g.strokeStyle = 'rgba(48,32,20,.7)'; outline(); g.stroke()
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t
}
// Both wings are one shape. While they beat, a second one takes over: nine of each, spread over the part of the beat that
// passes while the picture is taken. Together they are the soft fan one sees behind a flying fly, and in slow motion they
// close up into two wings again. How far along the beat is, and how much of it, is written down next to the parts of the fly.
const GHOSTS = 9, OF_BEAT = {
  skinbase_vertex: `mat4 bone=getBoneMatrix(0.),beat=getBoneMatrix(${BEAT}.);
    float left=skinIndex.z>.5?-1.:1.,turned=beat[0][1]+((skinIndex.y+.5)/${GHOSTS}.-.5)*beat[0][2],fx=cos(turned)*.5,fz=.25+sin(turned)*.95,fy=.12;
    mat3 flap=mat3(cos(fy),0.,-sin(fy),0.,1.,0.,sin(fy),0.,cos(fy))*mat3(1.,0.,0.,0.,cos(fx),sin(fx),0.,-sin(fx),cos(fx))*mat3(cos(fz),sin(fz),0.,-sin(fz),cos(fz),0.,0.,0.,1.);
    vFade=beat[0][0]*.38;`,
  skinnormal_vertex: 'objectNormal=flap*objectNormal;objectNormal.x*=left;objectNormal=mat3(bone)*objectNormal;',
  skinning_vertex: `transformed=flap*transformed+vec3(${JOINTS.wing.toArray().map(x => x.toFixed(3))});transformed.x*=left;transformed=(bone*vec4(transformed,1.)).xyz;`
}
const FOLDED = {...ONE, skinbase_vertex: ONE.skinbase_vertex + `vFade=1.-getBoneMatrix(${BEAT}.)[0][0];`}
export function bottleWing() {
  const wing = (w, h) => { const g = new T.PlaneGeometry(3.5, 1.75, w, h), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 1.75, y = p.getY(i); p.setXYZ(i, x, .07 * Math.sin(x * 1.1) + .025 * Math.sin(y * 9) * Math.min(1, x), y) } g.computeVertexNormals(); return g }
  const mirrored = g => { const p = g.attributes.position, n = g.attributes.normal, i = g.index; for (let k = 0; k < p.count; k++) { p.setX(k, -p.getX(k)); n.setX(k, -n.getX(k)) } for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a) } return g }
  // One sees through a wing, so its far side is drawn first and then the near one. three.js does that for a material with
  // two sides as well, but then it looks up the shader for each side of every wing in every frame. Two materials know theirs.
  const map = wingPicture(), film = (side, how, name) => {
    const m = lit(new T.MeshPhysicalMaterial({map, transparent: true, side, forceSinglePass: true, depthWrite: false, roughness: .22, iridescence: .35, iridescenceIOR: 1.35, iridescenceThicknessRange: [220, 520], specularIntensity: 1})), before = m.onBeforeCompile
    m.onBeforeCompile = function (s, r) {
      before.call(this, s, r); follows(s, how); s.vertexShader = 'varying float vFade;\n' + s.vertexShader
      // A clear film still shines, and its colour follows its thickness.
      s.fragmentShader = 'varying float vFade;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
        { float edge=1.-abs(dot(normalize(vViewPosition),normal)),film=vMapUv.x*5.+sin(vMapUv.y*7.+vMapUv.x*4.)*1.3+edge*3.;
          vec3 sheen=.5+.5*cos(6.2832*(film*.5+vec3(0.,.33,.67))),shine=reflectedLight.indirectSpecular+reflectedLight.directSpecular;
          float inside=step(.02,diffuseColor.a),glow=max(shine.r,max(shine.g,shine.b));
          outgoingLight=(outgoingLight-shine)*diffuseColor.a+shine*mix(vec3(1.),sheen*1.5,.32)*inside;diffuseColor.a=clamp(diffuseColor.a+glow*.12*inside,0.,1.);outgoingLight/=max(diffuseColor.a,.02);diffuseColor.a*=vFade; }
        #include <opaque_fragment>`)
    }
    m.customProgramCacheKey = () => name
    return m
  }
  const ghosts = Array.from({length: GHOSTS * 2}, (_, i) => follow(wing(6, 2), BODY, i >> 1, i & 1))
  return {geometry: mergeGeometries([follow(wing(14, 6), WINGS), follow(mirrored(wing(14, 6)), WINGS + 1)]), sides: [T.BackSide, T.FrontSide].map(side => film(side, FOLDED, 'wing')), beat: {geometry: mergeGeometries(ghosts), material: film(T.DoubleSide, OF_BEAT, 'beat')}}
}

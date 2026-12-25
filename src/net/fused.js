// The other spiders in few strokes. The way it is built, a spider is 88 meshes and throws 26 shadows, and each of them is an
// order of its own to the graphics card. Here they are fused: all skin is one mesh and all hair another. Every corner and
// every hair brings the number of the part it belongs to, and where the parts are stands in a small picture, one for each
// spider. The shapes are made once and shared by everybody. Of its own a spider has that picture and its colours.
import * as T from 'three'
import {fusedLook} from '../hair.js'

// three.js mixes four bones in every corner. Here a corner has one, which is a quarter of the work, and its normal is
// turned the way three.js turns that of an instance, so that it is also right on a part that is pressed flat.
Object.assign(T.ShaderChunk, {
  skinbase_vertex: '#ifdef USE_SKINNING\n  mat4 bone = getBoneMatrix( skinIndex.x );\n#endif',
  skinnormal_vertex: '#ifdef USE_SKINNING\n  mat3 way = mat3( bone );\n  objectNormal = way * ( objectNormal / max( vec3( dot( way[ 0 ], way[ 0 ] ), dot( way[ 1 ], way[ 1 ] ), dot( way[ 2 ], way[ 2 ] ) ), 1e-20 ) );\n#endif',
  skinning_vertex: '#ifdef USE_SKINNING\n  transformed = ( bone * vec4( transformed, 1. ) ).xyz;\n#endif'
})

const deep = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking}) // for the shadow. The one three.js uses for everybody would change its shader back and forth.
const M4 = T.Matrix4, V = T.Vector3, BODY = 26 // parts that are drawn from any distance: head, abdomen and three for every leg. After them come feelers and jaws.
const numbered = s => [s.head, s.tail, ...s.legs.flatMap(l => l.bones), ...s.palps.flatMap(p => p.bones), ...s.jaws]

// Several shapes as one. `at` says where each of them sits on its part, `n` is the number of that part.
function weld(list, more = []) {
  const shapes = list.map(({mesh, at}) => new T.BufferGeometry().copy(mesh.geometry).applyMatrix4(at)), out = new T.BufferGeometry(), index = [], count = g => g.attributes.position.count; let from = 0
  for (const g of shapes) { for (const i of g.index.array) index.push(i + from); from += count(g) }
  const gather = (size, Kind, fill) => { const all = new Kind(from * size); let i = 0; shapes.forEach((g, k) => { fill(all, i, g, k); i += count(g) * size }); return new T.BufferAttribute(all, size) }
  for (const k of ['position', 'normal', ...more]) out.setAttribute(k, gather(shapes[0].attributes[k].itemSize, Float32Array, (all, i, g) => all.set(g.attributes[k].array, i)))
  if (list[0].n >= 0) out.setAttribute('skinIndex', gather(4, Uint8Array, (all, i, g, k) => all.fill(list[k].n, i, i + count(g) * 4)))
  out.setIndex(index); return out
}
// All hairs of several coats in one row. In each coat they are shuffled, so that any first part of it is a whole coat, only
// thinner. Hair i of n takes its place at i / n: then a first part of the row is that same part of every coat in it.
function comb(list, coats) {
  const row = list.flatMap(({mesh, n}) => { const g = mesh.geometry, m = g.userData.lots.length, from = coats.indexOf(g); return Array.from({length: m}, (_, i) => ({g, n, i, from, at: i / m, by: mesh.position})) }).sort((a, b) => a.at - b.at)
  const own = {root: 3, normalDir: 3, lean: 3, shape: 4}, all = Object.fromEntries(Object.entries(own).map(([k, size]) => [k, new Float32Array(row.length * size)])), v = new V()
  row.forEach(({g, n, i, by}, to) => {
    for (const k in own) all[k].set(g.attributes[k].array.subarray(i * 3, i * 3 + 3), to * own[k])
    v.fromArray(all.root, to * 3).add(by).toArray(all.root, to * 3); all.shape[to * 4 + 3] = n
  })
  return {hairs: Object.fromEntries(Object.entries(own).map(([k, size]) => [k, new T.InstancedBufferAttribute(all[k], size)])), strand: list[0].mesh.geometry, from: Uint8Array.from(row, h => h.from), i: Uint32Array.from(row, h => h.i), at: Float64Array.from(row, h => h.at)}
}
// What all spiders with the same coat share. `coats` are the hairs of one of them, each once: a left and a right leg wear the same.
function melt(spider, parts, coats) {
  const found = {skin: [], pale: [], body: [], fine: [], rims: [], jaws: [], fangs: [], lenses: []}, {head} = spider
  const add = (to, mesh, n, on) => { mesh.updateMatrix(); found[to].push({mesh, n, at: on ? new M4().multiplyMatrices(on.matrix, mesh.matrix) : mesh.matrix}) }, hairy = o => !!o.geometry?.isInstancedBufferGeometry
  parts.forEach((part, n) => { for (const o of part.children) if (hairy(o)) add(n < BODY ? 'body' : 'fine', o, n); else if (o.material === spider.hide) add('skin', o, n); else if (o.material === spider.pale) add('pale', o, n) })
  // Eyes and jaws do not move on the head.
  for (const jaw of spider.jaws) { add('jaws', jaw, -1); for (const o of jaw.children) if (!hairy(o)) add('fangs', o, -1, jaw) }
  for (const eye of head.children) if (eye.children.some(o => o.material === spider.eyes)) { eye.updateMatrix(); for (const o of eye.children) add(o.material === spider.eyes ? 'lenses' : 'rims', o, -1, eye) }
  // A lens is a ball of its own size, all of them one ball in many places. The two big ones come first: those are seen from afar.
  const ball = new T.SphereGeometry(1, 40, 28), places = new Float32Array(found.lenses.length * 16), size = ({mesh}) => mesh.geometry.attributes.position.getY(0) // the first corner of a ball is its pole
  found.lenses.sort((a, b) => size(b) - size(a)).forEach((lens, i) => new M4().copy(lens.at).scale(new V().setScalar(size(lens))).toArray(places, i * 16))
  return {skin: weld(found.skin), pale: weld(found.pale), jaws: weld(found.jaws, ['uv', 'color']), rims: weld(found.rims), fangs: weld(found.fangs), ball, places: new T.InstancedBufferAttribute(places, 16), body: comb(found.body, coats), fine: comb(found.fine, coats), rim: found.rims[0].mesh.material, fang: found.fangs[0].mesh.material, eyes: spider.eyes}
}

// `mould` keeps what is shared. `reach` is how far a spider ever gets from its middle, hair and all, in metres.
export function fuse(spider, mould, coats, reach = .03) {
  const {head, tail} = spider, parts = numbered(spider), all = mould.fused ??= melt(spider, parts, coats), group = new T.Group(), near = [], around = new T.Sphere(new V(), reach)
  const skeleton = new T.Skeleton(parts, parts.map(() => new M4())).computeBoneTexture(), {boneMatrices: places, boneTexture: picture} = skeleton, look = fusedLook(picture), none = () => {}
  skeleton.update = none; group.updateMatrixWorld = none // pose() does that, once, when there is something new
  const add = (o, shadow = true) => { o.receiveShadow = shadow; group.add(o); return o }
  const solid = (g, material) => { const o = add(new T.SkinnedMesh(g, material)); o.bind(skeleton, new M4()); o.boundingSphere = around; return o }
  const fixed = o => { o.matrixWorld = head.matrixWorld; return o } // the very same matrix
  const strands = ({hairs, strand, i}) => {
    const g = new T.InstancedBufferGeometry(); g.setIndex(strand.index); g.setAttribute('position', strand.attributes.position); for (const k in hairs) g.setAttribute(k, hairs[k])
    g.setAttribute('tint', new T.InstancedBufferAttribute(new Float32Array(i.length * 3), 3)); const o = add(new T.Mesh(g, look)); o.boundingSphere = around; return o
  }
  const skin = solid(all.skin, spider.hide), coat = strands(all.body), lenses = add(fixed(new T.InstancedMesh(all.ball, all.eyes, 0)), false), fuzz = strands(all.fine), furs = [[coat, all.body], [fuzz, all.fine]]
  skin.castShadow = true; skin.customDepthMaterial = deep; lenses.instanceMatrix = all.places; lenses.count = all.places.count; lenses.computeBoundingSphere()
  near.push(fuzz, solid(all.pale, spider.pale), ...[[all.rims, all.rim], [all.jaws, spider.jaw], [all.fangs, all.fang]].map(([g, m]) => add(fixed(new T.Mesh(g, m)))))
  // Pressed flat the abdomen changes its shape, and only that of this one spider. Then its own two meshes are drawn instead.
  // They stay on the abdomen, which moves them, and are listed here as well, which draws them.
  const bag = [...tail.children]; bag[1].castShadow = false; for (const part of parts) if (part !== tail) for (const o of [...part.children]) if (!parts.includes(o)) part.remove(o)
  group.children.push(...bag); let flat = false
  function squash(on) { flat = on; for (const o of bag) o.visible = on }
  squash(false)
  return {
    group, squash,
    // The parts are where they should be: tell the graphics card.
    pose() { parts.forEach((p, i) => p.matrixWorld.toArray(places, i * 16)); if (flat) places.fill(0, 16, 32); picture.needsUpdate = true; around.center.setFromMatrixPosition(spider.root.matrixWorld) },
    // The colours of the coats have changed.
    dye() {
      const tints = coats.map(g => g.attributes.tint.array)
      for (const [{geometry}, {from, i}] of furs) { const {tint} = geometry.attributes, to = tint.array; for (let k = 0; k < i.length; k++) { const own = tints[from[k]], a = i[k] * 3, b = k * 3; to[b] = own[a]; to[b + 1] = own[a + 1]; to[b + 2] = own[a + 2] } tint.needsUpdate = true }
    },
    // How much of the coat is drawn, and whether what is too small to be seen from afar.
    show(part, close) {
      for (const [{geometry}, {at}] of furs) { let a = 0, b = at.length; while (a < b) { const m = a + b >> 1; if (at[m] < part) a = m + 1; else b = m } geometry.instanceCount = a }
      for (const o of near) o.visible = close; lenses.count = close ? all.places.count : 2; const g = bag[1].geometry; g.instanceCount = Math.ceil(g.userData.lots.length * part)
    }
  }
}

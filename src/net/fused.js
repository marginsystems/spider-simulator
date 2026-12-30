// The other spiders in few strokes. The way it is built, a spider is 88 meshes and throws 26 shadows, and each of them is an
// order of its own to the graphics card. Here they are fused: all skin is one mesh and all hair another. Every corner and
// every hair brings the number of the part it belongs to, and where the parts are stands in a small picture, one for each
// spider. The shapes and the materials are made once and shared by everybody: changing the material between two draws is what
// costs most of all. Of its own a spider has that picture, which also holds its colours, and the tint of its hairs.
import * as T from 'three'
import {fusedLook, fusedCast, plainLook, shaded} from '../hair.js'

export const LAYER = 4 // the camera sees it, the small camera that films what the eyes reflect does not

// three.js mixes four bones in every corner. Here a corner has one, which is a quarter of the work, and its normal is
// turned the way three.js turns that of an instance, so that it is also right on a part that is pressed flat.
Object.assign(T.ShaderChunk, {
  skinbase_vertex: '#ifdef USE_SKINNING\n  mat4 bone = getBoneMatrix( skinIndex.x );\n#endif',
  skinnormal_vertex: '#ifdef USE_SKINNING\n  mat3 way = mat3( bone );\n  objectNormal = way * ( objectNormal / max( vec3( dot( way[ 0 ], way[ 0 ] ), dot( way[ 1 ], way[ 1 ] ), dot( way[ 2 ], way[ 2 ] ) ), 1e-20 ) );\n#endif',
  skinning_vertex: '#ifdef USE_SKINNING\n  transformed = ( bone * vec4( transformed, 1. ) ).xyz;\n#endif'
})

const deep = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking}) // for the shadow. The one three.js uses for everybody would change its shader back and forth.
const M4 = T.Matrix4, V = T.Vector3, BODY = 26 // parts that are drawn from any distance: head, abdomen and three for every leg. After them come feelers and jaws.
// What would be the matrix of one more part are the colours: skin, feelers and jaws, a column each with their roughness, and
// in the last column how much like metal they are.
const COLOURS = 32, wears = s => [s.hide, s.pale, s.jaw]
function dressed(from, n) {
  const m = new from.constructor().copy(from), before = from.onBeforeCompile, more = '\nflat varying vec4 vWorn; flat varying float vMetal;\n'
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r)
    s.vertexShader = s.vertexShader.replace('#include <skinning_pars_vertex>', '#include <skinning_pars_vertex>' + more).replace('#include <begin_vertex>', `#include <begin_vertex>\n  mat4 worn = getBoneMatrix( ${COLOURS}. ); vWorn = worn[ ${n} ]; vMetal = worn[ 3 ][ ${n} ];`)
    s.fragmentShader = more + s.fragmentShader.replace('vec4( diffuse, opacity )', 'vec4( vWorn.rgb, opacity )').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vWorn.a;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMetal;')
  }
  m.customProgramCacheKey = () => 'worn' + n + from.customProgramCacheKey()
  return m
}
// From afar, and in the shadow, every second line of a net and every second corner of a line will do. They stand behind the
// others in the same list, so choosing is a matter of where to begin. `line` is how many corners a line of the net has.
const half = n => { const list = []; for (let i = 0; i < n - 1; i += 2) list.push(i); return [...list, n - 1] }
function sparse({index, attributes: {position, normal}, userData: {line}}) {
  const out = [], down = half(position.count / line), along = half(line), [a, b, c, n] = [new V(), new V(), new V(), new V()]
  const put = (...three) => {
    ;[a, b, c].forEach((v, i) => v.fromBufferAttribute(position, three[i])); if (b.sub(a).cross(c.sub(a)).lengthSq() < 1e-14) return // at a pole they are all one
    n.set(0, 0, 0); for (const i of three) n.add(c.fromBufferAttribute(normal, i)); out.push(...b.dot(n) < 0 ? three.reverse() : three)
  }
  for (let j = 1; j < down.length; j++) for (let i = 1; i < along.length; i++) { const p = down[j - 1] * line, q = down[j] * line, l = along[i - 1], r = along[i]; put(p + l, p + r, q + l); put(q + l, p + r, q + r) }
  return out
}
// `few` as well as all: a mesh of `g` says before it is drawn which of them it shows.
const both = (g, few) => { const all = [...g.index.array]; g.setIndex([...all, ...few]); g.userData = {all: all.length, few: few.length}; return g }
const choose = ({geometry: g}, few) => few ? g.setDrawRange(g.userData.all, g.userData.few) : g.setDrawRange(0, g.userData.all)
const numbered = s => [s.head, s.tail, ...s.legs.flatMap(l => l.bones), ...s.palps.flatMap(p => p.bones), ...s.jaws]

// Several shapes as one. `at` says where each of them sits on its part, `n` is the number of that part.
function weld(list, more = []) {
  const shapes = list.map(({mesh, at}) => new T.BufferGeometry().copy(mesh.geometry).applyMatrix4(at)), out = new T.BufferGeometry(), index = [], few = [], count = g => g.attributes.position.count; let from = 0
  for (const g of shapes) { for (const i of g.index.array) index.push(i + from); for (const i of sparse(g)) few.push(i + from); from += count(g) }
  const gather = (size, Kind, fill) => { const all = new Kind(from * size); let i = 0; shapes.forEach((g, k) => { fill(all, i, g, k); i += count(g) * size }); return new T.BufferAttribute(all, size) }
  for (const k of ['position', 'normal', ...more]) out.setAttribute(k, gather(shapes[0].attributes[k].itemSize, Float32Array, (all, i, g) => all.set(g.attributes[k].array, i)))
  if (list[0].n >= 0) out.setAttribute('skinIndex', gather(4, Uint8Array, (all, i, g, k) => all.fill(list[k].n, i, i + count(g) * 4)))
  return both(out.setIndex(index), few)
}
// All hairs of several coats in one row. In each coat they are shuffled, so that any first part of it is a whole coat, only
// thinner. Hair i of n takes its place at i / n: then a first part of the row is that same part of every coat in it.
function comb(list, coats) {
  // Sorted as plain numbers, the place in the list behind each: sixty thousand hairs take a few milliseconds.
  const M = 2 ** 20, pieces = list.map(({mesh: {geometry: g, position}, n}) => ({g, n, by: position, m: g.userData.lots.length, from: coats.indexOf(g)})), most = pieces.reduce((n, p) => n + p.m, 0)
  const order = new Float64Array(most), whose = new Uint8Array(most), place = new Uint32Array(most); let next = 0
  pieces.forEach(({m}, l) => { for (let i = 0; i < m; i++) { order[next] = Math.floor(i / m * 2 ** 26) * M + next; whose[next] = l; place[next++] = i } }); order.sort()
  const own = {root: 3, normalDir: 3, lean: 3, under: 3, shape: 4}, all = Object.fromEntries(Object.entries(own).map(([k, size]) => [k, new Float32Array(most * size)])), from = new Uint8Array(most), nth = new Uint32Array(most), at = new Float64Array(most)
  for (let to = 0; to < most; to++) { const k = order[to] % M, p = pieces[whose[k]]; nth[to] = place[k]; from[to] = p.from; at[to] = nth[to] / p.m; order[to] = whose[k] }
  for (const k in own) { const size = own[k], out = all[k], arrays = pieces.map(p => p.g.attributes[k].array); for (let to = 0; to < most; to++) { const a = arrays[order[to]], i = nth[to] * 3, o = to * size; out[o] = a[i]; out[o + 1] = a[i + 1]; out[o + 2] = a[i + 2] } }
  for (let to = 0; to < most; to++) { const {n, by} = pieces[order[to]], o = to * 3; all.root[o] += by.x; all.root[o + 1] += by.y; all.root[o + 2] += by.z; all.shape[to * 4 + 3] = n }
  return {hairs: Object.fromEntries(Object.entries(own).map(([k, size]) => [k, new T.InstancedBufferAttribute(all[k], size)])), strand: list[0].mesh.geometry, from, i: nth, at}
}
// What all spiders with the same coat share. `coats` are the hairs of one of them, each once: a left and a right leg wear the same.
function melt(spider, parts, coats) {
  const found = {skin: [], pale: [], body: [], fine: [], rims: [], jaws: [], fangs: [], lenses: []}, {head} = spider
  const add = (to, mesh, n, on) => { mesh.updateMatrix(); found[to].push({mesh, n, at: on ? new M4().multiplyMatrices(on.matrix, mesh.matrix) : mesh.matrix}) }, hairy = o => !!o.geometry?.isInstancedBufferGeometry
  parts.forEach((part, n) => { for (const o of part.children) if (hairy(o)) add(n < BODY ? 'body' : 'fine', o, n); else if (o.material === spider.hide) add('skin', o, n); else if (o.material === spider.pale) add('pale', o, n) })
  // Eyes and jaws do not move on the head.
  for (const jaw of spider.jaws) { add('jaws', jaw, 0); for (const o of jaw.children) if (!hairy(o)) add('fangs', o, -1, jaw) }
  for (const eye of head.children) if (eye.children.some(o => o.material === spider.eyes)) { eye.updateMatrix(); for (const o of eye.children) add(o.material === spider.eyes ? 'lenses' : 'rims', o, -1, eye) }
  // A lens is a ball of its own size, all of them one ball in many places. The two big ones come first: those are seen from afar.
  const ball = new T.SphereGeometry(1, 40, 28); ball.userData.line = 41; both(ball, sparse(ball)); const places = new Float32Array(found.lenses.length * 16), size = ({mesh}) => mesh.geometry.attributes.position.getY(0) // the first corner of a ball is its pole
  found.lenses.sort((a, b) => size(b) - size(a)).forEach((lens, i) => new M4().copy(lens.at).scale(new V().setScalar(size(lens))).toArray(places, i * 16))
  return {skin: weld(found.skin), pale: weld(found.pale), jaws: weld(found.jaws, ['uv', 'color']), rims: weld(found.rims), fangs: weld(found.fangs), ball, places: new T.InstancedBufferAttribute(places, 16), body: comb(found.body, coats), fine: comb(found.fine, coats), rim: found.rims[0].mesh.material, fang: found.fangs[0].mesh.material, eyes: spider.eyes, worn: wears(spider).map(dressed)}
}

// The player's own spider in few strokes. main.js lets it stand in for the made one on a phone, as long as somebody hunts.
export function stand(spider) {
  const coats = new Set(); spider.root.traverse(o => { if (o.geometry?.isInstancedBufferGeometry) coats.add(o.geometry) })
  const drawn = fuse(spider, {}, [...coats], .03, true); drawn.group.traverse(o => { o.layers.set(LAYER) }); return drawn
}
// `mould` keeps what is shared. `reach` is how far a spider ever gets from its middle, hair and all, in metres. The player's `own`
// is drawn whole, hairs in the shadow and all, and keeps the meshes it is made of, for when somebody looks closely: see own().
export function fuse(spider, mould, coats, reach = .03, own = false) {
  const {head, tail} = spider, parts = numbered(spider), all = mould.fused ??= melt(spider, parts, coats), group = new T.Group(), near = [], around = new T.Sphere(new V(), reach)
  if (parts.length !== COLOURS) throw new Error('A spider has ' + parts.length + ' parts')
  const bones = [...parts, new T.Object3D(), new T.Object3D()], skeleton = new T.Skeleton(bones, bones.map(() => new M4())).computeBoneTexture(), {boneMatrices: places, boneTexture: picture} = skeleton, none = () => {}
  skeleton.update = none; group.updateMatrixWorld = none // pose() does that, once, when there is something new
  const add = (o, shadow = true) => { o.receiveShadow = shadow; group.add(o); return o }
  const net = o => { o.onBeforeRender = () => choose(o, rough); o.onBeforeShadow = () => choose(o, !own); return o }; let rough = false
  const limp = (g, material) => { const o = add(new T.SkinnedMesh(g, material)); o.bind(skeleton, new M4()); o.boundingSphere = around; return o }, solid = (g, material) => net(limp(g, material)), [hide, pale, jaw] = all.worn
  const fixed = o => { o.matrixWorld = head.matrixWorld; return o } // the very same matrix
  const strands = ({hairs, strand, i}) => {
    const g = new T.InstancedBufferGeometry(); g.setIndex(strand.index); g.setAttribute('position', strand.attributes.position); for (const k in hairs) g.setAttribute(k, hairs[k])
    g.setAttribute('tint', new T.InstancedBufferAttribute(new Float32Array(i.length * 3), 3)); return limp(g, fusedLook(COLOURS))
  }
  const skin = solid(all.skin, hide), coat = strands(all.body), lenses = net(add(fixed(new T.InstancedMesh(all.ball, all.eyes, 0)), false)), fuzz = strands(all.fine), furs = [[coat, all.body], [fuzz, all.fine]]
  const THICK = COLOURS * 16 + 15, GEAR = COLOURS * 16 + 16; places[THICK] = 1; skin.castShadow = true; skin.customDepthMaterial = deep; lenses.instanceMatrix = all.places; lenses.count = all.places.count; lenses.computeBoundingSphere()
  near.push(fuzz, solid(all.pale, pale), solid(all.jaws, jaw), ...[[all.rims, all.rim], [all.fangs, all.fang]].map(([g, m]) => net(add(fixed(new T.Mesh(g, m))))))
  const pose = () => { parts.forEach((p, i) => p.matrixWorld.toArray(places, i * 16)); spider.gear.toArray(places, GEAR); picture.needsUpdate = true; around.center.setFromMatrixPosition(spider.root.matrixWorld) }
  const dye = () => {
    wears(spider).forEach((m, n) => { const at = COLOURS * 16; m.color.toArray(places, at + n * 4); places[at + n * 4 + 3] = m.roughness; places[at + 12 + n] = m.metalness }); picture.needsUpdate = true
    const tints = coats.map(g => g.attributes.tint.array)
    for (const [{geometry}, {from, i}] of furs) { const {tint} = geometry.attributes, to = tint.array; for (let k = 0; k < i.length; k++) { const own = tints[from[k]], a = i[k] * 3, b = k * 3; to[b] = own[a]; to[b + 1] = own[a + 1]; to[b + 2] = own[a + 2] } tint.needsUpdate = true }
  }
  if (own) {
    for (const o of near) if (o.isSkinnedMesh && o !== fuzz) { o.castShadow = true; o.customDepthMaterial = deep }
    for (const [mesh, {at}] of furs) {
      const g = mesh.geometry; mesh.castShadow = true; mesh.customDepthMaterial = fusedCast(COLOURS); g.instanceCount = at.length
      // Hairs too fine for the shadow are the last ones of every piece, and so of the row.
      mesh.onBeforeShadow = (renderer, object, camera, sun) => { const share = coats.reduce((most, c) => Math.max(most, shaded(c, head.matrixWorld, sun) / c.userData.lots.length), 0); let a = 0, b = at.length; while (a < b) { const m = a + b >> 1; if (at[m] < share) a = m + 1; else b = m } g.instanceCount = a }
      mesh.onAfterShadow = () => { g.instanceCount = at.length }
    }
    const made = [...parts.flatMap(p => p.children.filter(o => !parts.includes(o))), ...spider.jaws]; let on = null, worn = null; group.visible = false
    // `coat` is the one it wears: another one, and it is dyed again. Both ways look the same, so nobody sees it change.
    return {group, own(now, coat = 0) { if (now && worn !== coat) { worn = coat; dye() } if (now !== on) { on = now; group.visible = now; for (const o of made) o.visible = !now } if (now) pose() }}
  }
  // Pressed flat the abdomen changes its shape, and only that of this one spider. Then its own two meshes are drawn instead.
  // They stay on the abdomen, which moves them, and are listed here as well, which draws them.
  const bag = [...tail.children]; bag[1].castShadow = false; bag[1].material = plainLook(); for (const part of parts) if (part !== tail) for (const o of [...part.children]) if (!parts.includes(o)) part.remove(o)
  group.children.push(...bag); let flat = false
  function squash(on) { flat = on; for (const o of bag) o.visible = on }
  squash(false)
  return {
    group, squash,
    // The parts are where they should be: tell the graphics card.
    pose() { pose(); if (flat) places.fill(0, 16, 32) },
    // Its colours have changed.
    dye,
    // How much of it is drawn, see detail() in rivals.js, and whether what is too small to be seen from afar. Says how many hairs that is.
    show({share, thick, simple}, close) {
      rough = simple; places[THICK] = thick
      for (const [{geometry}, {at}] of furs) { let a = 0, b = at.length; while (a < b) { const m = a + b >> 1; if (at[m] < share) a = m + 1; else b = m } geometry.instanceCount = a }
      for (const o of near) o.visible = close; lenses.count = close ? all.places.count : 2
      const g = bag[1].geometry; g.instanceCount = Math.ceil(g.userData.lots.length * Math.min(1, share * thick)) // these cannot be drawn thicker, so there are more of them
      return coat.geometry.instanceCount + (close ? fuzz.geometry.instanceCount : 0) + (flat ? g.instanceCount : 0)
    }
  }
}

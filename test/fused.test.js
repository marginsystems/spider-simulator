// The other spiders are drawn fused: a few meshes instead of 88. Here both ways are worked out corner by corner and hair by
// hair, the way the graphics card does it, and they have to end up in the same places. Lengths in metres.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSpider, RIDE} from '../src/spider.js'
import {createRival} from '../src/net/rivals.js'
import {fuse} from '../src/net/fused.js'

const V = T.Vector3, M4 = T.Matrix4, ground = (p, out) => out.copy(p).setY(0), hairy = o => !!o.geometry?.isInstancedBufferGeometry
let s = 5; const random = () => (s = s * 16807 % 2147483647) / 2147483647, far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
// Every mesh of a spider as it is built, and what says where it is.
function taken(spider) { const list = []; spider.root.traverse(o => { if (o.isMesh) { const chain = []; for (let p = o; p; p = p.parent) chain.push(p); list.push({o, kind: hairy(o) ? 'hair' : o.material, where: () => chain.reduceRight((m, p) => { if (p.matrixAutoUpdate) p.updateMatrix(); return m.multiply(p.matrix) }, new M4())}) } }); return list }
function pose(spider, i) {
  const {root} = spider; root.position.set(random() - .5, .1 * random(), random() - .5); root.quaternion.set(random() - .5, random() - .5, random() - .5, 1).normalize(); root.scale.setScalar(.001 * (i % 3 ? 1 : .02 + .98 * random())); spider.whole(); spider.plant(ground)
  const how = {grounded: !!(i % 4), velocity: new V(random() * .2, 0, random() * .2), surface: ground, flight: random(), near: random(), wave: +(random() > .5), threat: +(random() > .5), hurt: +(random() > .7), beaten: +(random() > .7), crouch: random()}
  for (let k = 0; k < 14; k++) spider.update(1 / 60, how); root.updateMatrixWorld(true)
}
const part = (mesh, n, m) => m.fromArray(mesh.skeleton.boneMatrices, n * 16)

const density = .02, spider = createSpider({density}), before = taken(spider), hairs = [...new Set(before.filter(m => m.kind === 'hair').map(m => m.o.geometry))], drawn = fuse(spider, {}, hairs), meshes = drawn.group.children, of = m => meshes.filter(o => o.material === m && !o.parent?.parent)
drawn.dye()

test('fused, a spider is a few meshes, and one of them throws the shadow', () => {
  assert.equal(before.length, 88); drawn.show(1, true); const seen = () => meshes.filter(o => o.visible)
  assert.equal(seen().length, 8); assert.equal(seen().filter(o => o.castShadow).length, 1)
  drawn.show(1, false); assert.equal(seen().length, 3); assert.equal(meshes.find(o => o.isInstancedMesh).count, 2, 'from afar only the two big eyes'); drawn.show(1, true); assert.equal(meshes.find(o => o.isInstancedMesh).count, 8)
  let left = 0; spider.root.traverse(o => { left++ }); assert.ok(left < 40, left + ' things are still moved for every spider')
})
test('every corner of every shape is where it was, and faces the same way', () => {
  const p = new V(), q = new V(), n = new V(), m = new M4(), turn = new T.Matrix3(), was = new T.Matrix3(), count = {}
  for (let i = 0; i < 12; i++) {
    pose(spider, i); drawn.pose()
    for (const material of new Set(before.filter(m => m.kind !== 'hair' && m.kind !== spider.eyes).map(m => m.kind))) {
      const mesh = of(material)[0], {position, normal, skinIndex, uv, color} = mesh.geometry.attributes, corners = mesh.geometry.index.count; let at = 0, all = 0
      for (const {o, where} of before.filter(m => m.kind === material)) {
        const world = where(), {position: P, normal: N, uv: U, color: C} = o.geometry.attributes; all += o.geometry.index.count; was.getNormalMatrix(world)
        for (let k = 0; k < P.count; k += 7) {
          const to = at + k, bone = mesh.isSkinnedMesh ? part(mesh, skinIndex.getX(to), m) : m.copy(mesh.matrixWorld)
          assert.ok(far(q.fromBufferAttribute(P, k).applyMatrix4(world), p.fromBufferAttribute(position, to).applyMatrix4(bone)) < 1e-7); turn.getNormalMatrix(bone)
          q.fromBufferAttribute(N, k); n.fromBufferAttribute(normal, to); if (q.length() < 1e-6) { assert.ok(n.length() < 1e-6); continue } // at a pole there is none
          assert.ok(q.applyMatrix3(was).normalize().dot(n.applyMatrix3(turn).normalize()) > .99999)
          if (color) { assert.equal(color.getY(to), C.getY(k)); assert.equal(uv.getX(to), U.getX(k)) }
        }
        at += P.count
      }
      assert.equal(at, position.count); assert.equal(corners, all); count[mesh.type] = (count[mesh.type] || 0) + 1
    }
  }
  assert.deepEqual(count, {SkinnedMesh: 24, Mesh: 36}) // skin and feelers; rims, jaws and fangs
})
test('the lenses are the same balls, the two big ones first', () => {
  const lens = meshes.find(o => o.isInstancedMesh), p = new V(), q = new V(), m = new M4(), old = before.filter(m => m.kind === spider.eyes); pose(spider, 1); drawn.pose(); assert.equal(old.length, 8)
  old.forEach(({o, where}, i) => {
    const world = where(), P = o.geometry.attributes.position, now = lens.geometry.attributes.position; lens.getMatrixAt(i, m); m.premultiply(lens.matrixWorld); assert.equal(o.geometry.parameters.radius > 1, i < 2); assert.equal(P.count, now.count)
    for (let k = 0; k < P.count; k += 11) assert.ok(far(p.fromBufferAttribute(P, k).applyMatrix4(world), q.fromBufferAttribute(now, k).applyMatrix4(m)) < 1e-7)
  })
})
// One row of hairs as the shader sees it: where each of them grows, which way, how long, and its colour.
const strands = (g, m, count, to) => { const {root, normalDir, lean, shape, tint} = g.attributes, p = new V(), n = new V(), l = new V(); for (let i = 0; i < count; i++) { const at = m(i); p.fromBufferAttribute(root, i).applyMatrix4(at); n.fromBufferAttribute(normalDir, i).transformDirection(at); l.fromBufferAttribute(lean, i).transformDirection(at); to.push([shape.getZ(i), shape.getX(i), shape.getY(i), tint.getX(i), tint.getY(i), tint.getZ(i), ...p, ...n, ...l]) } return to }
const sorted = list => list.sort((a, b) => a[0] - b[0] || a[6] - b[6])
test('every hair grows where it did, and a part of the coat is the same part of it', () => {
  const coats = meshes.filter(o => hairy(o) && o.parent === drawn.group), m = new M4()
  for (let i = 0; i < 6; i++) {
    pose(spider, i); drawn.pose()
    for (const share of [1, .61, .2]) {
      drawn.show(share, true); const now = [], old = []
      for (const {geometry: g} of coats) strands(g, i => part(meshes[0], g.attributes.shape.getW(i), m), g.instanceCount, now)
      for (const {o, where} of before.filter(m => m.kind === 'hair')) { const world = where(); strands(o.geometry, () => world, Math.ceil(o.geometry.userData.lots.length * share), old) }
      assert.equal(now.length, old.length); assert.ok(now.length > 500 * share); sorted(old); sorted(now).forEach((h, k) => h.forEach((v, c) => assert.ok(Math.abs(v - old[k][c]) < 2e-6, `${c} of a hair: ${v} and ${old[k][c]}`)))
    }
  }
})
test('no hair and no corner is further away than what decides if it is drawn', () => {
  const sphere = meshes[0].boundingSphere, m = new M4(), p = new V(); let most = 0
  for (let i = 1; i < 60; i++) {
    pose(spider, i); drawn.pose(); assert.ok(far(sphere.center, spider.root.position) < 1e-9)
    for (const mesh of meshes) if (mesh.boundingSphere === sphere) { const g = mesh.geometry, at = g.attributes.root || g.attributes.position, whose = g.attributes.shape || g.attributes.skinIndex; for (let k = 0; k < at.count; k += 5) most = Math.max(most, far(sphere.center, p.fromBufferAttribute(at, k).applyMatrix4(part(meshes[0], g.attributes.shape ? whose.getW(k) : whose.getX(k), m)))) }
  }
  assert.ok(most + .0021 < sphere.radius, `${most} m from its middle`); assert.ok(most > .015)
})

// ---------- the way rivals.js uses it ----------
const eye = new V(0, .02, .1), all = {intersectsSphere: () => true}, state = more => ({here: true, at: [0, RIDE * .001, 0], q: [0, 0, 0, 1], mode: 'ground', vel: [0, 0, 0], flight: 0, crouch: 0, ready: 0, ...more})
function rival(id, colour = 1) { const r = createRival({scene: new T.Group(), bvh: null, id, colour}), real = r.spider.update; r.spider.plant = () => {}; r.spider.update = (dt, o) => real(dt, {...o, surface: ground, open: null}); r.show = (more, n = 1, from = eye) => { r.track = {at: () => state(more)}; for (let i = 0; i < n; i++) r.update(1 / 60, 0, all, from) }; return r }
const [skin, coat] = [r => r.drawn.children.find(o => o.castShadow && o.isSkinnedMesh), r => r.drawn.children.find(o => hairy(o))], places = r => [...skin(r).skeleton.boneMatrices.slice(16, 32)], own = r => r.spider.tail.children, colours = r => coat(r).geometry.attributes.tint

test('flat, one shows its own abdomen instead, and nobody else gets a flat coat', () => {
  const a = rival(1), b = rival(2, 3); for (const r of [a, b]) r.show({}); const fur = own(b)[1].geometry.attributes.root.array.slice(), skin = own(a)[0].geometry.attributes.position.array.slice(), shared = coat(a).geometry.attributes.root.array.slice()
  assert.ok(own(a).every(o => !o.visible && a.drawn.children.includes(o))); assert.ok(places(a).some(v => v))
  a.show({flat: true}, 20); assert.ok(own(a).every(o => o.visible)); assert.ok(places(a).every(v => v === 0), 'its abdomen is drawn twice'); assert.ok(own(a)[0].castShadow && !own(a)[1].castShadow)
  assert.ok(own(a)[0].geometry.attributes.position.array.some((v, i) => Math.abs(v - skin[i]) > .5), 'it is not pressed flat'); assert.ok(far(new V().setFromMatrixPosition(own(a)[0].matrixWorld), new V(0, 0, 1).applyMatrix4(a.spider.tail.matrixWorld)) < 1e-9)
  assert.deepEqual(own(b)[1].geometry.attributes.root.array, fur, 'the coat of another one did not stay as it was'); assert.deepEqual(coat(b).geometry.attributes.root.array, shared)
  const c = rival(3); assert.deepEqual(own(c)[1].geometry.attributes.root.array, fur, 'one that is made meanwhile starts with a flat coat')
  b.show({flat: true}, 20); a.show({}); assert.ok(own(a).every(o => !o.visible)); assert.ok(places(a).some(v => v)); assert.deepEqual(own(a)[0].geometry.attributes.position.array, skin); assert.ok(own(b)[1].geometry.attributes.root.array.some((v, i) => Math.abs(v - fur[i]) > .5), 'the coat of a flat one stands up when another one does')
  b.rest(); assert.ok(own(b).every(o => !o.visible)); assert.deepEqual(own(b)[1].geometry.attributes.root.array, fur); assert.ok(!b.drawn.visible && !b.shown)
})
test('paint reaches every hair that is drawn, and only those of the one that is painted', () => {
  const a = rival(4, 1), b = rival(5, 1), was = colours(a).array.slice(); assert.deepEqual(colours(b).array, was); assert.notEqual(colours(a), colours(b)); const {version} = colours(b); b.paint(7)
  assert.ok(colours(b).version > version); assert.deepEqual(colours(a).array, was); let same = 0; for (let i = 0; i < was.length; i++) if (colours(b).array[i] === was[i]) same++; assert.ok(same < was.length * .02, same + ' of ' + was.length)
  const sum = l => l.reduce((n, t) => n + t.reduce((n, v) => n + v, 0), 0), tints = (...parts) => sum(b.hairs.filter(g => parts.includes(g.userData.part.is)).map(g => g.attributes.tint.array))
  assert.ok(Math.abs(sum([colours(b).array]) - tints('head', 'tail') - 2 * tints('leg')) < .5); assert.ok(Math.abs(sum([b.drawn.children.filter(hairy)[1].geometry.attributes.tint.array]) - tints('palp', 'jaw')) < .5)
  b.paint(1); assert.deepEqual(colours(b).array, was)
})
test('from afar it wears less of its coat, and the next one all of it', () => {
  const a = rival(6), b = rival(7), n = r => coat(r).geometry.instanceCount; a.show({}); b.show({}); const full = n(a); assert.equal(n(b), full); assert.equal(full, colours(a).count)
  a.hide(); a.show({}, 1, new V(0, .3, .9)); assert.ok(Math.abs(n(a) - full * .2) < 40, n(a) + ' of ' + full); assert.equal(n(b), full); assert.equal(a.drawn.children.filter(o => o.visible).length, 3); assert.equal(b.drawn.children.filter(o => o.visible).length, 8)
})
test('it grows, shrinks and goes as one piece', () => {
  const a = rival(8), size = () => new V().fromArray(skin(a).skeleton.boneMatrices).length(); a.show({}); const whole = size(); a.size = .5; a.show({}); assert.ok(Math.abs(size() - whole / 2) < 1e-9); a.size = 0; a.show({}); assert.equal(a.drawn.visible, false)
  a.size = 1; a.show({}); assert.ok(a.drawn.visible); a.show({here: false}); assert.ok(!a.drawn.visible); assert.equal(a.drawn.parent.children.length, 1, 'more of it is in the scene')
})

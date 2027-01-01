import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSpider, RIDE} from '../src/spider.ts'
import {createRival, createSpace, detail, HAIRS} from '../src/net/rivals.ts'
import {fuse, stand, LAYER} from '../src/net/fused.ts'
import {castSize} from '../src/hair.ts'
import type {FurGeometry, FurPart} from '../src/hair.ts'
import type {Mould} from '../src/net/fused.ts'
import type {Footage, Look, Rival} from '../src/net/rivals.ts'
import type {Spider, Surface} from '../src/spider.ts'

interface Hooks {
  onBeforeRender(): void
  onBeforeShadow(): void
  onBeforeShadow(renderer: null, object: T.Object3D, camera: null, sun: T.Camera): void
  onAfterShadow(): void
}
interface Made extends FurGeometry {
  index: T.BufferAttribute
  parameters: {radius: number}
}
interface Woven extends T.BufferGeometry {
  attributes: Record<string, T.BufferAttribute>
  index: T.BufferAttribute
  userData: {all: number; few: number}
  instanceCount: number
}
type Hairy = T.Mesh<FurGeometry, T.ShaderMaterial>
type Part = T.Mesh<Woven, T.Material> &
  Hooks &
  Partial<Pick<T.SkinnedMesh, 'isSkinnedMesh' | 'skeleton' | 'boundingSphere'>> &
  Partial<Pick<T.InstancedMesh, 'isInstancedMesh' | 'count' | 'getMatrixAt'>>
type Skin = Part & Pick<T.SkinnedMesh, 'skeleton'>
interface Taken {
  o: T.Mesh<Made, T.Material> & Hooks
  kind: 'hair' | T.Material
  where: () => T.Matrix4
}
interface Shown extends Rival {
  show(more: Partial<Look>, n?: number, from?: T.Vector3): void
}

const V = T.Vector3,
  M4 = T.Matrix4,
  ground: Surface = (p, out) => out.copy(p).setY(0),
  hairy = (o: T.Object3D): o is Hairy => !!(o as Partial<Hairy>).geometry?.isInstancedBufferGeometry
let s = 5
const random = () => (s = (s * 16807) % 2147483647) / 2147483647,
  far = (a: T.Vector3, b: T.Vector3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
function taken(spider: Spider) {
  const list: Taken[] = []
  spider.root.traverse(o => {
    if ((o as Partial<T.Mesh>).isMesh) {
      const chain: T.Object3D[] = []
      for (let p: T.Object3D | null = o; p; p = p.parent) chain.push(p)
      list.push({
        o,
        kind: hairy(o) ? 'hair' : (o as Taken['o']).material,
        where: () =>
          chain.reduceRight((m, p) => {
            if (p.matrixAutoUpdate) p.updateMatrix()
            return m.multiply(p.matrix)
          }, new M4()),
      } as Taken)
    }
  })
  return list
}
function pose(spider: Spider, i: number) {
  const {root} = spider
  root.position.set(random() - 0.5, 0.1 * random(), random() - 0.5)
  root.quaternion.set(random() - 0.5, random() - 0.5, random() - 0.5, 1).normalize()
  root.scale.setScalar(0.001 * (i % 3 ? 1 : 0.02 + 0.98 * random()))
  spider.whole()
  spider.plant(ground)
  const how = {
    grounded: !!(i % 4),
    velocity: new V(random() * 0.2, 0, random() * 0.2),
    surface: ground,
    flight: random(),
    near: random(),
    wave: +(random() > 0.5),
    threat: +(random() > 0.5),
    hurt: +(random() > 0.7),
    beaten: +(random() > 0.7),
    crouch: random(),
  }
  for (let k = 0; k < 14; k++) spider.update(1 / 60, how)
  root.updateMatrixWorld(true)
}
const whole = {share: 1, thick: 1, simple: false},
  part = (mesh: Part, n: number, m: T.Matrix4) => m.fromArray(mesh.skeleton!.boneMatrices, n * 16)

const density = 0.02,
  spider = createSpider({density}),
  before = taken(spider),
  hairs = [...new Set(before.filter(m => m.kind === 'hair').map(m => m.o.geometry))],
  mould: Mould = {},
  drawn = fuse(spider, mould, hairs),
  meshes = drawn.group.children as Part[],
  dressed: T.Material[] = [spider.hide, spider.pale, spider.jaw],
  of = (m: T.Material) =>
    meshes.filter(o => o.material === (mould.fused!.worn[dressed.indexOf(m)] || m) && !o.parent?.parent)
drawn.dye()

test('fused, a spider is a few meshes, and one of them throws the shadow', () => {
  assert.equal(before.length, 88)
  drawn.show(whole, true)
  const seen = () => meshes.filter(o => o.visible)
  assert.equal(seen().length, 8)
  assert.equal(seen().filter(o => o.castShadow).length, 1)
  drawn.show(whole, false)
  assert.equal(seen().length, 3)
  assert.equal(meshes.find(o => o.isInstancedMesh)!.count, 2, 'from afar only the two big eyes')
  drawn.show(whole, true)
  assert.equal(meshes.find(o => o.isInstancedMesh)!.count, 8)
  let left = 0
  spider.root.traverse(() => {
    left++
  })
  assert.ok(left < 40, left + ' things are still moved for every spider')
})
test('every corner of every shape is where it was, and faces the same way', () => {
  const p = new V(),
    q = new V(),
    n = new V(),
    m = new M4(),
    turn = new T.Matrix3(),
    was = new T.Matrix3(),
    count: Record<string, number> = {}
  for (let i = 0; i < 12; i++) {
    pose(spider, i)
    drawn.pose()
    for (const material of new Set(before.filter(m => m.kind !== 'hair' && m.kind !== spider.eyes).map(m => m.kind))) {
      const mesh = of(material as T.Material)[0],
        {position, normal, skinIndex, uv, color} = mesh.geometry.attributes,
        corners = mesh.geometry.userData.all
      let at = 0,
        all = 0
      for (const {o, where} of before.filter(m => m.kind === material)) {
        const world = where(),
          {position: P, normal: N, uv: U, color: C} = o.geometry.attributes
        all += o.geometry.index.count
        was.getNormalMatrix(world)
        for (let k = 0; k < P.count; k += 7) {
          const to = at + k,
            bone = mesh.isSkinnedMesh ? part(mesh, skinIndex.getX(to), m) : m.copy(mesh.matrixWorld)
          assert.ok(
            far(
              q.fromBufferAttribute(P, k).applyMatrix4(world),
              p.fromBufferAttribute(position, to).applyMatrix4(bone),
            ) < 1e-7,
          )
          turn.getNormalMatrix(bone)
          q.fromBufferAttribute(N, k)
          n.fromBufferAttribute(normal, to)
          if (q.length() < 1e-6) {
            assert.ok(n.length() < 1e-6)
            continue
          }
          assert.ok(q.applyMatrix3(was).normalize().dot(n.applyMatrix3(turn).normalize()) > 0.99999)
          if (color) {
            assert.equal(color.getY(to), C.getY(k))
            assert.equal(uv.getX(to), U.getX(k))
          }
        }
        at += P.count
      }
      assert.equal(at, position.count)
      assert.equal(corners, all)
      count[mesh.type] = (count[mesh.type] || 0) + 1
    }
  }
  assert.deepEqual(count, {SkinnedMesh: 36, Mesh: 24})
})
test('the lenses are the same balls, the two big ones first', () => {
  const lens = meshes.find(o => o.isInstancedMesh)!,
    p = new V(),
    q = new V(),
    m = new M4(),
    old = before.filter(m => m.kind === spider.eyes)
  pose(spider, 1)
  drawn.pose()
  assert.equal(old.length, 8)
  old.forEach(({o, where}, i) => {
    const world = where(),
      P = o.geometry.attributes.position,
      now = lens.geometry.attributes.position
    lens.getMatrixAt!(i, m)
    m.premultiply(lens.matrixWorld)
    assert.equal(o.geometry.parameters.radius > 1, i < 2)
    assert.equal(P.count, now.count)
    for (let k = 0; k < P.count; k += 11)
      assert.ok(
        far(p.fromBufferAttribute(P, k).applyMatrix4(world), q.fromBufferAttribute(now, k).applyMatrix4(m)) < 1e-7,
      )
  })
})
const strands = (
  g: {attributes: Record<string, T.BufferAttribute>},
  m: (i: number) => T.Matrix4,
  count: number,
  to: number[][],
) => {
  const {root, normalDir, lean, shape, tint} = g.attributes,
    p = new V(),
    n = new V(),
    l = new V()
  for (let i = 0; i < count; i++) {
    const at = m(i)
    p.fromBufferAttribute(root, i).applyMatrix4(at)
    n.fromBufferAttribute(normalDir, i).transformDirection(at)
    l.fromBufferAttribute(lean, i).transformDirection(at)
    to.push([shape.getZ(i), shape.getX(i), shape.getY(i), tint.getX(i), tint.getY(i), tint.getZ(i), ...p, ...n, ...l])
  }
  return to
}
const sorted = (list: number[][]) => list.sort((a, b) => a[0] - b[0] || a[6] - b[6])
test('every hair grows where it did, and a part of the coat is the same part of it', () => {
  const coats = meshes.filter(o => hairy(o) && o.parent === drawn.group),
    m = new M4()
  for (let i = 0; i < 6; i++) {
    pose(spider, i)
    drawn.pose()
    for (const share of [1, 0.61, 0.2]) {
      const count = drawn.show({...whole, share}, true),
        now: number[][] = [],
        old: number[][] = []
      for (const {geometry: g} of coats)
        strands(g, i => part(meshes[0], g.attributes.shape.getW(i), m), g.instanceCount, now)
      for (const {o, where} of before.filter(m => m.kind === 'hair')) {
        const world = where()
        strands(o.geometry, () => world, Math.ceil(o.geometry.userData.lots.length * share), old)
      }
      assert.equal(now.length, old.length)
      assert.equal(count, now.length)
      assert.ok(now.length > 500 * share)
      sorted(old)
      sorted(now).forEach((h, k) =>
        h.forEach((v, c) => assert.ok(Math.abs(v - old[k][c]) < 2e-6, `${c} of a hair: ${v} and ${old[k][c]}`)),
      )
    }
  }
})
test('from afar a shape is every second line of itself: it faces the same way and is as big', () => {
  const [a, b, c, n, m] = [new V(), new V(), new V(), new V(), new V()],
    nets = [...new Set(meshes.filter(o => !hairy(o) && o.parent === drawn.group).map(o => o.geometry))]
  assert.equal(nets.length, 6)
  for (const g of nets) {
    const {
        index,
        userData: {all, few},
        attributes: {position, normal},
      } = g,
      size = (from: number, count: number) => {
        let sum = 0
        for (let i = from; i < from + count; i += 3) {
          ;[a, b, c].forEach((v, k) => v.fromBufferAttribute(position, index.getX(i + k)))
          sum += b.sub(a).cross(c.sub(a)).length() / 2
        }
        return sum
      }
    assert.equal(all + few, index.count)
    assert.ok(few < all * 0.32 && few > all * 0.2, few + ' of ' + all)
    const [whole, simple] = [size(0, all), size(all, few)]
    assert.ok(simple > whole * 0.9 && simple <= whole, `${simple} of ${whole} mm2 of skin`)
    for (let i = all; i < all + few; i += 3) {
      const on = [0, 1, 2].map(k => index.getX(i + k))
      if (g.attributes.skinIndex)
        assert.equal(new Set(on.map(k => g.attributes.skinIndex.getX(k))).size, 1, 'it ties two parts together')
      n.set(0, 0, 0)
      for (const k of on) n.add(m.fromBufferAttribute(normal, k))
      ;[a, b, c].forEach((v, k) => v.fromBufferAttribute(position, on[k]))
      assert.ok(b.sub(a).cross(c.sub(a)).dot(n) > 0, 'inside out')
    }
  }
})
test('no hair and no corner is further away than what decides if it is drawn', () => {
  const sphere = meshes[0].boundingSphere!,
    m = new M4(),
    p = new V()
  let most = 0
  for (let i = 1; i < 60; i++) {
    pose(spider, i)
    drawn.pose()
    assert.ok(far(sphere.center, spider.root.position) < 1e-9)
    for (const mesh of meshes)
      if (mesh.boundingSphere === sphere) {
        const g = mesh.geometry,
          at = g.attributes.root || g.attributes.position,
          whose = g.attributes.shape || g.attributes.skinIndex
        for (let k = 0; k < at.count; k += 5)
          most = Math.max(
            most,
            far(
              sphere.center,
              p
                .fromBufferAttribute(at, k)
                .applyMatrix4(part(meshes[0], g.attributes.shape ? whose.getW(k) : whose.getX(k), m)),
            ),
          )
      }
  }
  assert.ok(most + 0.0021 < sphere.radius, `${most} m from its middle`)
  assert.ok(most > 0.015)
})

const eye = new V(0, 0.02, 0.1),
  all = {intersectsSphere: () => true},
  state = (more: Partial<Look>) =>
    ({
      here: true,
      at: [0, RIDE * 0.001, 0],
      q: [0, 0, 0, 1],
      mode: 'ground',
      vel: [0, 0, 0],
      flight: 0,
      crouch: 0,
      ready: 0,
      ...more,
    }) as Look
function rival(id: number, colour = 1) {
  const r = createRival({scene: new T.Group(), bvh: null, id, colour}) as Shown,
    real = r.spider.update
  r.spider.plant = () => {}
  r.spider.update = (dt, o) => {
    assert.ok(o.sparing)
    real(dt, {...o, surface: ground, open: null})
  }
  r.show = (more, n = 1, from = eye) => {
    r.track = {at: (() => state(more)) as Footage['at']} as Footage
    for (let i = 0; i < n; i++) r.update(1 / 60, 0, all, from)
  }
  return r
}
const [skin, coat] = [
    (r: Shown) => (r.drawn.children as Part[]).find(o => o.castShadow && o.isSkinnedMesh) as Skin,
    (r: Shown): Part => (r.drawn.children as Part[]).find(o => hairy(o))!,
  ],
  places = (r: Shown) => [...skin(r).skeleton.boneMatrices.slice(16, 32)],
  own = (r: Shown) => r.spider.tail.children as Part[],
  colours = (r: Shown) => coat(r).geometry.attributes.tint

test('flat, one shows its own abdomen instead, and nobody else gets a flat coat', () => {
  const a = rival(1),
    b = rival(2, 3)
  for (const r of [a, b]) r.show({})
  const fur = own(b)[1].geometry.attributes.root.array.slice(),
    skin = own(a)[0].geometry.attributes.position.array.slice(),
    shared = coat(a).geometry.attributes.root.array.slice()
  assert.ok(own(a).every(o => !o.visible && a.drawn.children.includes(o)))
  assert.ok(places(a).some(v => v))
  a.show({flat: true}, 20)
  assert.ok(own(a).every(o => o.visible))
  assert.ok(
    places(a).every(v => v === 0),
    'its abdomen is drawn twice',
  )
  assert.ok(own(a)[0].castShadow && !own(a)[1].castShadow)
  assert.ok(
    own(a)[0].geometry.attributes.position.array.some((v, i) => Math.abs(v - skin[i]) > 0.5),
    'it is not pressed flat',
  )
  assert.ok(
    far(new V().setFromMatrixPosition(own(a)[0].matrixWorld), new V(0, 0, 1).applyMatrix4(a.spider.tail.matrixWorld)) <
      1e-9,
  )
  assert.deepEqual(own(b)[1].geometry.attributes.root.array, fur, 'the coat of another one did not stay as it was')
  assert.deepEqual(coat(b).geometry.attributes.root.array, shared)
  const c = rival(3)
  assert.deepEqual(own(c)[1].geometry.attributes.root.array, fur, 'one that is made meanwhile starts with a flat coat')
  b.show({flat: true}, 20)
  a.show({})
  assert.ok(own(a).every(o => !o.visible))
  assert.ok(places(a).some(v => v))
  assert.deepEqual(own(a)[0].geometry.attributes.position.array, skin)
  assert.ok(
    own(b)[1].geometry.attributes.root.array.some((v, i) => Math.abs(v - fur[i]) > 0.5),
    'the coat of a flat one stands up when another one does',
  )
  b.rest()
  assert.ok(own(b).every(o => !o.visible))
  assert.deepEqual(own(b)[1].geometry.attributes.root.array, fur)
  assert.ok(!b.drawn.visible && !b.shown)
})
test('paint reaches every hair that is drawn, and only those of the one that is painted', () => {
  const a = rival(4, 1),
    b = rival(5, 1),
    was = colours(a).array.slice()
  assert.deepEqual(colours(b).array, was)
  assert.notEqual(colours(a), colours(b))
  const {version} = colours(b)
  b.paint(7)
  assert.ok(colours(b).version > version)
  assert.deepEqual(colours(a).array, was)
  let same = 0
  for (let i = 0; i < was.length; i++) if (colours(b).array[i] === was[i]) same++
  assert.ok(same < was.length * 0.02, same + ' of ' + was.length)
  const sum = (l: T.TypedArray[]) => l.reduce((n, t) => n + (t as Float32Array).reduce((n, v) => n + v, 0), 0),
    tints = (...parts: FurPart['is'][]) =>
      sum(b.hairs.filter(g => parts.includes(g.userData.part!.is)).map(g => g.attributes.tint.array))
  assert.ok(Math.abs(sum([colours(b).array]) - tints('head', 'tail') - 2 * tints('leg')) < 0.5)
  assert.ok(
    Math.abs(sum([b.drawn.children.filter(hairy)[1].geometry.attributes.tint.array]) - tints('palp', 'jaw')) < 0.5,
  )
  b.paint(1)
  assert.deepEqual(colours(b).array, was)
})
test('all wear the same few materials, and each its own colours', () => {
  const a = rival(9, 1),
    b = rival(10, 7),
    worn = (r: Shown) => {
      const m = skin(r).skeleton.boneMatrices.subarray(32 * 16, 33 * 16)
      return [r.spider.hide, r.spider.pale, r.spider.jaw].map((own, i) => {
        ;[own.color.r, own.color.g, own.color.b, own.roughness].forEach((v, k) =>
          assert.ok(Math.abs(m[i * 4 + k] - v) < 1e-6),
        )
        assert.ok(Math.abs(m[12 + i] - own.metalness) < 1e-6)
        return [...m.subarray(i * 4, i * 4 + 4), m[12 + i]].join()
      })
    }
  const shared = new Set((b.drawn.children as Part[]).map(o => o.material))
  for (const o of a.drawn.children as Part[]) if (o.visible) assert.ok(shared.has(o.material))
  assert.notEqual(skin(a).skeleton.boneTexture, skin(b).skeleton.boneTexture)
  const was = worn(a)
  assert.notDeepEqual(worn(b), was)
  const {version} = skin(b).skeleton.boneTexture!
  b.paint(1)
  assert.deepEqual(worn(b), was)
  assert.ok(skin(b).skeleton.boneTexture!.version > version)
  b.show({})
  assert.deepEqual(worn(b), was)
})
test('what is drawn of one is up to that one: its shadow is always simple, its shapes only from afar', () => {
  const a = rival(11),
    b = rival(12),
    {geometry: g} = skin(a),
    range = () => [g.drawRange.start, g.drawRange.count],
    {all, few} = g.userData
  assert.equal(skin(b).geometry, g)
  a.show({}, 1, new V(0, 0.02, 0.05))
  b.show({}, 1, new V(0, 0.1, 0.3))
  skin(a).onBeforeRender()
  assert.deepEqual(range(), [0, all])
  skin(b).onBeforeRender()
  assert.deepEqual(range(), [all, few])
  skin(a).onBeforeShadow()
  assert.deepEqual(range(), [all, few])
  skin(a).onBeforeRender()
  assert.deepEqual(range(), [0, all])
  const thick = (r: Shown) => skin(r).skeleton.boneMatrices[32 * 16 + 15]
  assert.equal(thick(a), 1)
  assert.ok(thick(b) > 1 && thick(b) < 1.5)
  const counted = (r: Shown) =>
    assert.equal(
      r.worn,
      (r.drawn.children as Part[]).filter(o => hairy(o) && o.visible).reduce((n, o) => n + o.geometry.instanceCount, 0),
      'hairs are drawn that nobody counted',
    )
  counted(a)
  counted(b)
  const {worn} = b
  b.show({flat: true}, 20, new V(0, 0.1, 0.3))
  counted(b)
  assert.ok(b.worn > worn, 'the flat abdomen has none')
  a.hide()
  assert.ok(!a.drawn.visible)
})
test('with a few others around all wear their whole coat, in a full kitchen they share what there is', () => {
  const coat = 22_000,
    dots = 1100,
    seen = (n: number) => Array.from({length: n}, (_, i) => 0.1 + 0.012 * i),
    kitchen = (fit: (hairs: number) => number, n: number, frames: number) => {
      let space = 1,
        was: number,
        turns = 0,
        least = 1,
        hairs!: number
      for (let i = 0; i < frames; i++) {
        hairs = seen(n).reduce((sum, far) => sum + coat * detail(far, dots, space).share, 0)
        const next = fit(hairs)
        if (i > frames / 2 && next !== space) turns++
        was = space
        space = next
        least = Math.min(least, space / was)
      }
      return {space, hairs, turns, least}
    }
  assert.equal(detail(0.1, dots).share, 1)
  assert.equal(detail(0.1, dots).thick, 1)
  for (const n of [1, 3, 5]) assert.equal(kitchen(createSpace(HAIRS.full), n, 200).space, 1, n + ' others wear less')
  const full = kitchen(createSpace(HAIRS.full), 16, 400)
  assert.ok(full.hairs <= HAIRS.full && full.hairs > HAIRS.full * 0.8, full.hairs + ' hairs')
  assert.equal(full.turns, 0, 'coats never come to rest')
  assert.ok(full.least >= 0.95, 'coats fall off')
  const packed = createSpace(HAIRS.full)
  let space = 1,
    hairs!: number
  for (let i = 0; i < 200; i++) space = packed((hairs = 14 * coat * detail(0.11, dots, space).share))
  assert.ok(hairs <= HAIRS.full * 1.1, `${hairs} hairs of 14 who stand close`)
  const [near, far] = [0.1, 0.3].map(m => detail(m, dots, full.space).share / detail(m, dots).share)
  assert.ok(near > 0.7 && near > far * 2, `the close ones keep ${near}, the small ones ${far}`)
  const fit = createSpace(HAIRS.full)
  kitchen(fit, 30, 300)
  let n = 0
  while (fit(0) < 1) n++
  assert.ok(n > 120 && n < 600, `a whole coat again after ${n} frames`)
})
test('from afar it wears less of its coat, and the next one all of it', () => {
  const a = rival(6),
    b = rival(7),
    n = (r: Shown) => coat(r).geometry.instanceCount
  a.show({})
  b.show({})
  const full = n(a)
  assert.equal(n(b), full)
  assert.equal(full, colours(a).count)
  a.hide()
  a.show({}, 1, new V(0, 0.3, 0.9))
  assert.ok(Math.abs(n(a) - full * 0.2) < 40, n(a) + ' of ' + full)
  assert.equal(n(b), full)
  assert.equal(a.drawn.children.filter(o => o.visible).length, 3)
  assert.equal(b.drawn.children.filter(o => o.visible).length, 8)
})
test('it grows, shrinks and goes as one piece', () => {
  const a = rival(8),
    size = () => new V().fromArray(skin(a).skeleton.boneMatrices).length()
  a.show({})
  const whole = size()
  a.size = 0.5
  a.show({})
  assert.ok(Math.abs(size() - whole / 2) < 1e-9)
  a.size = 0
  a.show({})
  assert.equal(a.drawn.visible, false)
  a.size = 1
  a.show({})
  assert.ok(a.drawn.visible)
  a.show({here: false})
  assert.ok(!a.drawn.visible)
  assert.equal(a.drawn.parent!.children.length, 1, 'more of it is in the scene')
})

test("the player's own spider on a phone: the same hairs in the picture and in the shadow, and the made one comes back", () => {
  const own = createSpider({density}),
    made = taken(own),
    fur = made.filter(m => m.kind === 'hair'),
    double = stand(own),
    {group} = double,
    list = group.children as Part[],
    sun = new T.OrthographicCamera(-0.13, 0.13, 0.13, -0.13, 0.01, 1)
  pose(own, 1)
  own.root.scale.setScalar(0.001)
  own.root.updateMatrixWorld(true)
  const seen = (o: T.Object3D | null) => {
    for (; o; o = o.parent) if (!o.visible) return false
    return true
  }
  assert.ok(!group.visible && made.every(({o}) => seen(o)))
  double.own(true, 0)
  assert.ok(group.visible && !made.some(({o}) => seen(o)))
  assert.ok(list.length < 9)
  list.forEach(o => assert.equal(o.layers.mask, 1 << LAYER))
  const coats = list.filter(hairy),
    all = coats.reduce((n, o) => n + o.geometry.instanceCount, 0)
  assert.equal(
    all,
    fur.reduce((n, {o}) => n + o.geometry.userData.lots.length, 0),
  )
  assert.ok(coats.every(o => o.castShadow && o.customDepthMaterial))
  for (const size of [512, 1024, 2048]) {
    castSize.value.set(size, size)
    const wide = ((sun.projectionMatrix.elements[0] * size) / 2.4) * 0.001 * 1.1
    let old = 0
    for (const {o} of fur) {
      o.onBeforeShadow(null, o, null, sun)
      old += o.geometry.instanceCount
      o.onAfterShadow()
    }
    let now = 0
    for (const o of coats) {
      o.onBeforeShadow(null, o, null, sun)
      const {shape} = o.geometry.attributes
      for (let i = 0; i < o.geometry.instanceCount; i++) {
        const x = Math.fround(shape.getZ(i)) * 57.31
        if (x - Math.floor(x) <= shape.getY(i) * wide) now++
      }
      o.onAfterShadow()
    }
    let should = 0
    for (const {o} of fur) {
      const {shape} = o.geometry.attributes
      for (let i = 0; i < shape.count; i++) {
        const x = Math.fround(shape.getZ(i)) * 57.31
        if (x - Math.floor(x) <= shape.getY(i) * wide) should++
      }
    }
    assert.equal(now, should, 'hairs in the shadow at ' + size)
    assert.ok(old >= should)
  }
  castSize.value.set(2048, 2048)
  assert.equal(
    coats.reduce((n, o) => n + o.geometry.instanceCount, 0),
    all,
  )
  double.own(false)
  assert.ok(!group.visible && made.every(({o}) => seen(o)))
})

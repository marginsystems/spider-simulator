import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSpider, tailShape, RIDE} from '../src/spider.ts'
import {createLegs} from '../src/net/legs.ts'
import {createShell} from '../src/net/shell.ts'
import {fuse} from '../src/net/fused.ts'
import {LINES, PLATES, side, sweep, underLeg, underShell} from '../src/fit.ts'
import {pack, unpack} from '../src/net/track.ts'
import type {FurGeometry} from '../src/hair.ts'
import type {PackedPose} from '../src/net/wire.ts'
import type {Report} from '../src/net/track.ts'
import type {Surface} from '../src/spider.ts'

type Plates = T.Mesh<T.BufferGeometry<{position: T.BufferAttribute; plate: T.BufferAttribute}>>
type Visible = T.Object3D & Partial<Pick<T.Mesh<T.BufferGeometry, T.Material>, 'isMesh' | 'geometry' | 'material'>>
type Boned = T.Object3D & Partial<Pick<T.SkinnedMesh, 'skeleton'>>
type Gear = {dispose(): void}
type Worn = [legs: ReturnType<typeof createLegs>, shell: ReturnType<typeof createShell>]

const surface: Surface = (p, out) => out.copy(p).setY(0)
function posed() {
  const spider = createSpider({density: 0.01})
  spider.root.position.set(0.17, RIDE * 0.001, -0.23)
  spider.plant(surface)
  spider.update(1 / 60, {grounded: true, surface, velocity: new T.Vector3()})
  spider.root.updateMatrixWorld(true)
  return spider
}

const M4 = T.Matrix4,
  V = T.Vector3,
  pieces = (scene: T.Scene) => scene.getObjectByName('Bionic legs')!.children as T.InstancedMesh[],
  at = new M4(),
  p = new V()
const drawn = (scene: T.Scene) => pieces(scene).reduce((n, m) => n + m.count, 0)

test('all 24 pieces follow the live bones during running and jumping', () => {
  const spider = posed(),
    scene = new T.Scene(),
    gear = createLegs(scene, 4),
    velocity = new V(0.25, 0, 0),
    a = new V(),
    b = new V()
  gear.update(1.2, spider, true, true)
  for (let frame = 0; frame < 24; frame++) {
    spider.root.position.addScaledVector(velocity, 1 / 60)
    spider.root.rotation.y += 0.04
    spider.update(1 / 60, {grounded: frame < 12, flight: (frame - 12) / 12, surface, velocity})
    spider.root.updateMatrixWorld(true)
    gear.update(1 / 60, spider, true, true)
    pieces(scene).forEach((mesh, j) => {
      assert.equal(mesh.count, 8)
      spider.legs.forEach((leg, i) => {
        const bone = leg.bones[j].matrixWorld
        mesh.getMatrixAt(i, at)
        assert.ok(at.determinant() > 0)
        assert.ok(a.setFromMatrixPosition(at).distanceTo(b.setFromMatrixPosition(bone)) < 1e-7)
        for (const axis of [0, 1, 2])
          assert.ok(
            a.setFromMatrixColumn(at, axis).normalize().dot(b.setFromMatrixColumn(bone, axis).normalize()) > 0.99999,
          )
        assert.ok(
          a
            .set(0, [4.8, 4.8, 4][j], 0)
            .applyMatrix4(at)
            .distanceTo(b.set(0, leg.bone[j], 0).applyMatrix4(bone)) < 1e-6,
        )
      })
    })
  }
  gear.dispose()
})

test('it comes out and folds away the same at any frame rate, and turns back halfway without a jump', () => {
  function sample(hz: number) {
    const spider = posed(),
      scene = new T.Scene(),
      legs = createLegs(scene),
      shell = createShell(scene),
      rig = scene.getObjectByName('Bionic legs')!,
      plates = scene.getObjectByName('Bionic shell') as Plates
    const pose = () => [
      ...pieces(scene).map(m => Array.from(m.instanceMatrix.array.slice(0, m.count * 16), n => +n.toFixed(6))),
      Array.from(plates.geometry.attributes.position.array.subarray(0, 900), n => +n.toFixed(4)),
      spider.gear
        .toArray()
        .slice(0, 2)
        .map(n => +n.toFixed(6)),
    ]
    const step = (dt: number, armed: boolean) => {
      legs.update(dt, spider, armed, true)
      shell.update(dt, spider.tail, armed, true)
    }
    const advance = (frames: number, armed: boolean) => {
      for (let i = 0; i < frames; i++) step(1 / hz, armed)
    }
    advance(hz / 2, true)
    assert.ok(drawn(scene) > 0 && drawn(scene) < 24)
    assert.ok(spider.gear.x > 0.4 && spider.gear.y > 0.4)
    const halfway = pose(),
      most = drawn(scene)
    step(0, false)
    assert.deepEqual(pose(), halfway)
    advance(hz / 10, false)
    const back = pose()
    assert.ok(drawn(scene) > 0 && drawn(scene) < most, 'the last pieces go first')
    step(0, true)
    assert.deepEqual(pose(), back)
    advance(hz * 1.2, true)
    assert.equal(drawn(scene), 24)
    assert.deepEqual(spider.gear.toArray().slice(0, 2), [1, 1])
    advance(hz / 2, false)
    assert.equal(rig.visible || plates.visible, false)
    assert.deepEqual(spider.gear.toArray(), [0, 0, 0, 0], 'the coat lies as it did before')
    legs.dispose()
    shell.dispose()
    return [halfway, back]
  }
  assert.deepEqual(sample(30), sample(120))
})

test('everybody wears the same shapes, and they are let go with the last who does', () => {
  const scene = new T.Scene(),
    spider = posed(),
    gone = new Set<T.BufferGeometry | T.Material>(),
    shapes: T.BufferGeometry[] = [],
    make = (): Worn => [createLegs(scene), createShell(scene)],
    [mine, peer] = [make(), make()]
  const metal: T.Material[] = []
  scene.traverse((o: Visible) => {
    if (o.isMesh) {
      shapes.push(o.geometry!)
      metal.push(o.material!)
    }
  })
  assert.equal(new Set(shapes).size, 4)
  assert.equal(new Set(metal).size, 4)
  for (const x of [...shapes, ...metal]) x.addEventListener('dispose', () => gone.add(x))
  const wear = ([legs, shell]: Worn) => {
      legs.update(2, spider, true, true)
      shell.update(2, spider.tail, true, true)
    },
    drop = (list: Gear[]) =>
      list.forEach(x => {
        x.dispose()
        x.dispose()
      })
  wear(mine)
  assert.deepEqual(spider.gear.toArray().slice(0, 2), [1, 1])
  drop(mine)
  assert.equal(scene.children.length, 2)
  assert.equal(
    [...shapes].some(g => gone.has(g)),
    false,
  )
  assert.deepEqual(spider.gear.toArray(), [0, 0, 0, 0], 'whoever gets this body next has fur')
  drop(peer)
  assert.equal(scene.children.length, 0)
  assert.ok([...shapes, ...metal].every(x => gone.has(x)))
})

const worn = () => {
  const spider = posed(),
    scene = new T.Scene(),
    legs = createLegs(scene),
    shell = createShell(scene)
  legs.update(2, spider, true, true)
  shell.update(2, spider.tail, true, true)
  return {spider, scene, legs, shell}
}

test('the sleeves are slim, and stay inside the room that keeps their picture steady', () => {
  const {spider, scene} = worn(),
    {legs, solid} = spider
  pieces(scene).forEach((mesh, j) => {
    const at = mesh.geometry.attributes.position,
      list = legs.map(l => ({
        part: l.parts[j],
        r: solid.find(s => s.on === l.bones[j])!.r,
        fat: l.parts[0].r0 / 0.8,
        long: l.bone[j],
      }))
    for (const {part, r, fat} of list)
      for (let i = 0; i < at.count; i++) {
        const wide = Math.hypot(at.getX(i), at.getZ(i)) * fat,
          y = at.getY(i) / [4.8, 4.8, 4][j]
        assert.ok(wide < r, 'as wide as ' + wide)
        assert.ok(y > -0.16 && y < 1.08)
        if (j < 2 && y > 0.2 && y < 0.8)
          assert.ok(wide < T.MathUtils.lerp(part.r0, part.r1, y) * 1.5, 'too thick at ' + y)
      }
  })
})

test('the plates lie close on the abdomen, over each other from front to back', () => {
  const {scene} = worn(),
    g = (scene.getObjectByName('Bionic shell') as Plates).geometry,
    at = g.attributes.position,
    plate = g.attributes.plate,
    d = new V(),
    skin = new V()
  let low = 9,
    high = -9
  const all: [x: number, y: number, z: number, out: T.Vector3][] = []
  for (let i = 0; i <= 90; i++)
    for (let k = 0; k < 120; k++) {
      const w = -1 + i / 45,
        s = Math.sqrt(Math.max(0, 1 - w * w)),
        a = (k / 60) * Math.PI
      tailShape(d.set(Math.sin(a) * s, Math.cos(a) * s, w), skin)
      all.push([skin.x, skin.y, skin.z + 1, new V(skin.x, skin.y - 0.4, 0).normalize()])
    }
  for (let i = 0; i < at.count; i += 7) {
    p.fromBufferAttribute(at, i)
    let best = 1e9,
      by!: (typeof all)[number]
    for (const s of all) {
      const far = (p.x - s[0]) ** 2 + (p.y - s[1]) ** 2 + (p.z - s[2]) ** 2
      if (far < best) {
        best = far
        by = s
      }
    }
    const side =
        Math.sign(
          p
            .clone()
            .sub(skin.set(by[0], by[1], by[2]))
            .dot(by[3]),
        ) || 1,
      lift = side * Math.sqrt(best)
    low = Math.min(low, lift)
    high = Math.max(high, lift)
  }
  assert.ok(low > -0.75 && high < 1, `from ${low} to ${high} mm`)
  for (let i = 1; i < 6; i++) {
    let rear = 9,
      front = -9
    for (let k = 0; k < at.count; k++)
      if (Math.abs(at.getX(k)) < 0.3) {
        const n = Math.round(plate.getX(k) * 5)
        if (n === i - 1) rear = Math.min(rear, at.getZ(k))
        if (n === i) front = Math.max(front, at.getZ(k))
      }
    assert.ok(rear < front, 'a gap in front of plate ' + i)
  }
})

test('no hair stands where there is metal, and the rest of the coat is left alone', () => {
  const o = new V(),
    d = new V(),
    on = (a: number, w: number) => {
      const s = Math.sqrt(1 - w * w)
      return underShell(d.set(Math.sin(a) * s, Math.cos(a) * s, w), 0.9, o)
    }
  for (let i = 0; i < PLATES; i++)
    for (const v of [0.1, 0.5, 0.9])
      for (const share of [0, 0.4, 0.8, 0.93]) {
        const a = side(i, v) * share
        for (const s of [-1, 1]) {
          on(a * s, LINES[i] + (LINES[i + 1] - LINES[i]) * v + sweep(a))
          if (i < PLATES - 1 || v < 0.9) assert.equal(o.y, 0, `plate ${i} at ${v}, ${share} of the way down`)
          assert.ok(o.x > 0 && o.x < 1)
        }
      }
  for (const w of [-0.8, -0.3, 0.2, 0.7]) assert.deepEqual(on(2.6, w).toArray(), [0, 1, 0], 'the belly keeps its fur')
  assert.deepEqual(on(0, 0.99).toArray(), [0, 1, 0], 'and so does the waist')
  for (let row = 0; row < 4; row++)
    for (let bone = 0; bone < 3; bone++) {
      let last = -1
      for (const t of [-0.01, 0, 0.3, 0.7, 1]) {
        underLeg(row, bone, t, o)
        assert.equal(o.y, 0)
        assert.ok(o.x < 0 && -o.x >= last && -o.x < 1, 'from the hip to the claw')
        last = -o.x
      }
    }
  const spider = posed()
  let some = 0,
    none = 0
  spider.root.traverse((m: Visible) => {
    const u = m.geometry?.attributes.under
    if (!u) return
    let on = false
    for (let i = 0; i < u.count; i++) on ||= u.getX(i) !== 0
    let of: T.Object3D = m
    while (of.parent && of !== spider.tail && !spider.legs.some(l => l.bones.includes(of as T.Group))) of = of.parent
    assert.equal(on, of !== spider.root && of.parent !== null, 'a coat that should not part')
    if (on) some++
    else none++
  })
  assert.ok(some >= 25 && none > 0)
})

test('a rival carries its own amount of metal in the picture of its bones', () => {
  const rival = createSpider({density: 0.02}),
    coats: FurGeometry[] = []
  rival.root.traverse((o: T.Object3D & {geometry?: FurGeometry}) => {
    if (o.geometry?.isInstancedBufferGeometry && !coats.includes(o.geometry)) coats.push(o.geometry)
  })
  const drawn = fuse(rival, {}, coats),
    {bones, boneMatrices, boneTexture} = (drawn.group.children as Boned[]).find(o => o.skeleton)!.skeleton!,
    last = (bones.length - 1) * 16
  rival.gear.set(0.25, 0.5, 0.75, 1)
  drawn.pose()
  assert.deepEqual([...boneMatrices.slice(last, last + 4)], [0.25, 0.5, 0.75, 1])
  assert.equal(boneTexture!.image.data, boneMatrices)
})

test('the leg drive survives a JSON relay without changing shell, combat or older pose fields', () => {
  const pose: Report = {
    t: 123,
    at: [0, 0.005, 0.12],
    q: [0, 0, 0, 1],
    mode: 'air',
    flight: 0.4,
    crouch: 0,
    ready: 0.2,
    here: true,
    nerve: 2,
    hurt: true,
    signal: 4,
    level: 10,
    spring: 3,
    title: 9,
    stars: 3,
    score: 320,
    run: 2,
    caught: 4,
    colour: 8,
  }
  for (const shield of [true, false]) {
    const legacy = pack({...pose, shield})
    const powered = JSON.parse(JSON.stringify(pack({...pose, shield, bionic: true}))) as PackedPose
    assert.equal(powered.length, 16)
    assert.equal(powered[8], legacy[8] - 2 ** 31)
    const old = unpack(legacy, 123)!
    assert.equal(old.bionic, false)
    assert.equal(old.shield, shield)
    assert.deepEqual(unpack(powered, 123), {...old, bionic: true})
  }
})

test('out of the picture the metal is not drawn, but the coat stays parted for when it comes back', () => {
  const spider = posed(),
    scene = new T.Scene(),
    legs = createLegs(scene),
    shell = createShell(scene),
    rig = scene.getObjectByName('Bionic legs')!,
    plates = scene.getObjectByName('Bionic shell') as Plates
  const step = (visible: boolean, seen: boolean) => {
    legs.update(2, spider, true, visible, seen)
    shell.update(2, spider.tail, true, visible, seen)
    return [rig.visible, plates.visible, ...spider.gear.toArray().slice(0, 2)]
  }
  assert.deepEqual(step(true, false), [false, false, 1, 1])
  assert.deepEqual(step(true, true), [true, true, 1, 1])
  assert.deepEqual(step(false, true), [false, false, 0, 0], 'flat under the swatter there is neither')
  legs.dispose()
  shell.dispose()
})

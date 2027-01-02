import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {T, bare, kitchen, loadCook, quiet, stage, still} from '../tools/cook/stage.ts'
import {blow} from '../src/swatter.ts'
import {createCook} from '../src/cook/index.ts'
import {createProp} from '../src/cook/prop.ts'
import {FLOOR, createFeet, solid} from '../src/cook/plan.ts'
import {FOUR, fourBones} from '../src/cook/bones.ts'
import {createLooks, dropMipmaps} from '../src/cook/looks.ts'
import type {Body} from '../src/cook/body.ts'
import type {Part} from '../src/cook/bones.ts'
import type {Triple} from '../src/light.ts'
import type {Phase, Swatter, SwatterEvents} from '../src/swatter.ts'
import type {Stage} from '../tools/cook/stage.ts'
import type {Shoe} from '../adventure/travel.ts'

type Entry = string | (string | number | boolean)[]
type Paint = T.Material & {isMeshBasicMaterial?: boolean; isMeshDepthMaterial?: boolean}
type Chunk = keyof typeof FOUR

const THREE_OWN = Object.fromEntries((Object.keys(FOUR) as Chunk[]).map(k => [k, T.ShaderChunk[k]]))
await import('../src/net/fused.ts')
const gltf = await loadCook(),
  DT = 1 / 60,
  v = new T.Vector3(),
  mm = (d: number) => d * 1000
const run = (
  {swatter, actor}: Pick<Stage, 'swatter' | 'actor'>,
  p: T.Vector3,
  each: (phase: Phase, t: number) => boolean | undefined | void,
  dt = DT,
) => {
  for (let i = 0; i < 900; i++) {
    swatter.update(dt, p, still, true, quiet)
    actor.update(dt)
    if (each(swatter.phase, swatter.t) === false || swatter.phase === 'away') return
  }
}
const until = (s: Stage, p: T.Vector3, phase: Phase, t = 0) => run(s, p, (now, at) => !(now === phase && at >= t))
const finite = (body: Pick<Body, 'root'>) => {
  body.root.updateMatrixWorld(true)
  body.root.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite), o.name))
}

test('the game plays out the same with and without a cook', () => {
  const play = (watched: boolean) => {
    let n = 7
    const real = Math.random
    Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647
    try {
      const s = stage(gltf, kitchen, () => 0.5),
        log: Entry[] = [],
        p = new T.Vector3(),
        events: SwatterEvents = {
          lock: () => log.push('lock'),
          swing: () => log.push('swing'),
          hit: (b, at, top) => log.push(['hit', b.hit, ...at.toArray(), top]),
        }
      for (let k = 0; k < 4; k++) {
        p.set(-0.7 + k * 0.45, 0.004, 0.3 - k * 0.2)
        s.swatter.start(p, 0.8 + k * 0.25)
        for (let i = 0; i < 400 && s.swatter.phase !== 'away'; i++) {
          p.x += 0.0004
          s.swatter.update(DT, p, still, true, events)
          if (watched) s.actor.update(DT)
          log.push([
            s.swatter.phase,
            s.swatter.t,
            s.swatter.yaw,
            s.swatter.top,
            s.swatter.danger,
            ...s.swatter.at.toArray(),
            ...s.swatter.g.position.toArray(),
            ...s.swatter.g.quaternion.toArray(),
          ])
        }
      }
      return log
    } finally {
      Math.random = real
    }
  }
  assert.deepEqual(play(true), play(false))
})
test('the drawn net keeps the place and turn of the real one, and lies exactly on it at the blow and afterwards', () => {
  const s = stage(gltf, kitchen),
    e = new T.Euler()
  let checked = 0
  for (const [x, z, yaw] of [
    [-0.84, -0.46, 0.45],
    [0, 0, 0],
    [0.84, 0.46, -0.45],
  ]) {
    const p = v.set(x, 0.004, z).clone()
    s.swatter.start(p, 1.4)
    s.swatter.yaw = yaw
    run(s, p, phase => {
      if (phase !== 'lock' && phase !== 'slam' && phase !== 'stay') return
      assert.ok(s.actor.prop.at.distanceTo(s.swatter.g.position) < 1e-6)
      e.setFromQuaternion(s.actor.prop.turn, 'YXZ')
      assert.ok(Math.abs(e.y - s.swatter.yaw) < 1e-6)
      if (phase === 'stay') {
        assert.ok(s.actor.prop.turn.angleTo(s.swatter.g.quaternion) < 1e-5)
        checked++
      }
    })
  }
  assert.ok(checked > 50)
})
test('the hand stays on the handle, both feet stay down and the cup hand stays on the arm, from the middle to the far corners', () => {
  for (const bvh of [bare, kitchen])
    for (const [x, z] of [
      [0, 0],
      [-0.84, -0.46],
      [0.84, -0.46],
      [-0.84, 0.46],
      [0.84, 0.46],
    ])
      for (const yaw of [-0.45, 0.45]) {
        const s = stage(gltf, bvh),
          p = new T.Vector3(x, 0.004, z)
        for (let i = 0; i < 60; i++) s.actor.update(DT)
        s.swatter.start(p, 1.6)
        s.swatter.yaw = yaw
        let feet: number[] | null = null
        run(s, p, (phase, t) => {
          if (!((phase === 'lock' && t > 0.2) || phase === 'slam' || phase === 'stay')) return
          const {say} = s.actor.body
          assert.ok(mm(s.actor.gap) < 2, `${mm(s.actor.gap)} mm off at ${x} ${z} ${yaw} ${phase}`)
          assert.ok(mm(Math.max(...say.foot)) < 2)
          assert.ok(mm(say.left) < 2)
          const now = s.actor.ground.feet.map(f => [f.x, f.z]).flat()
          feet ??= now
          now.forEach((n, i) => assert.ok(Math.abs(n - feet![i]) < 1e-9, 'a foot slides'))
        })
        assert.ok(feet)
      }
})
test('a strike the room has moved takes the hand along in the same frame', () => {
  for (const phase of ['lock', 'slam'] as const) {
    const s = stage(gltf),
      p = new T.Vector3(0.1, 0.004, 0)
    s.swatter.start(p, 1.2)
    until(s, p, phase, 0.02)
    s.swatter.at.x += 0.16
    s.swatter.at.z -= 0.1
    run(s, p, now => {
      if (now === 'leave') return false
      assert.ok(s.actor.prop.at.distanceTo(s.swatter.g.position) < 1e-6)
      assert.ok(mm(s.actor.gap) < 3, `${mm(s.actor.gap)} mm after the move in ${phase}`)
    })
  }
})
test('the wrapper of an open kitchen will do as well as the tool itself', () => {
  const s = stage(gltf, bare, undefined, undefined, tool => Object.create(tool, {update: {value() {}}}) as Swatter),
    p = new T.Vector3(0.2, 0.004, 0.1),
    {actor} = s
  s.swatter.start(p, 1.2)
  until(s, p, 'lock', 0.2)
  assert.equal(actor.phase, 'lock')
  assert.ok(mm(actor.gap) < 2)
  assert.ok(actor.prop.at.distanceTo(s.swatter.g.position) < 1e-6)
})
test('one that begins in the middle finds the cook in place', () => {
  const s = stage(gltf),
    p = new T.Vector3(-0.5, 0.004, -0.3)
  for (let i = 0; i < 30; i++) s.actor.update(DT)
  s.swatter.start(p, 1.2)
  s.swatter.update(1, p, still, true, quiet)
  s.actor.update(DT)
  assert.equal(s.swatter.phase, 'hover')
  assert.ok(mm(s.actor.gap) < 2)
  assert.ok(mm(s.actor.prop.at.distanceTo(s.swatter.g.position)) < 2)
})
test('after a reset, a hidden tab or odd steps the cook is whole and ready again', () => {
  const s = stage(gltf),
    p = new T.Vector3(0.4, 0.004, 0.1)
  for (const spoil of [
    () => s.swatter.reset(),
    () => {
      s.swatter.update(4, p, still, true, quiet)
      s.actor.update(4)
    },
    () => s.actor.update(0),
    () => s.actor.update(NaN),
    () => s.actor.update(-1),
  ]) {
    s.swatter.start(p, 1.2)
    until(s, p, 'lock', 0.1)
    spoil()
    for (let i = 0; i < 90; i++) {
      s.swatter.update(DT, p, still, true, quiet)
      s.actor.update(DT)
    }
    finite(s.actor.body)
    s.swatter.reset()
    s.actor.update(DT)
    assert.equal(s.actor.phase, 'away')
    s.swatter.start(p, 1.2)
    until(s, p, 'lock', 0.1)
    assert.ok(mm(s.actor.gap) < 2)
  }
})
test('between strikes there is no attack, only breakfast', () => {
  const s = stage(gltf)
  let sips = 0,
    was = 0
  for (let i = 0; i < 60 * 45; i++) {
    s.actor.update(DT)
    if (s.actor.sip > 0 && was === 0) sips++
    was = s.actor.sip
    assert.ok(s.actor.hold === 0)
  }
  assert.ok(sips >= 2 && sips <= 6, sips + ' sips')
  finite(s.actor.body)
})
test('the drawn swatter shares the net, hides only the drawing of the real one and gives it back', () => {
  const {swatter} = stage(gltf),
    before = blow(new T.Vector3(0.02, 0.004, 0.01), swatter.at, swatter.yaw, 0),
    prop = createProp(swatter)
  prop.take()
  assert.ok(swatter.g.children.every(o => !o.visible))
  assert.equal((prop.group.children[0] as T.Mesh).geometry, (swatter.g.children[0] as T.Mesh).geometry)
  assert.deepEqual(blow(new T.Vector3(0.02, 0.004, 0.01), swatter.at, swatter.yaw, 0), before)
  prop.dispose()
  assert.ok(swatter.g.children.every(o => o.visible))
  assert.ok((swatter.g.children[0] as T.Mesh).geometry.attributes.position.count)
})
test('it can be thrown away while it still loads, and a file that is missing changes nothing', async () => {
  const {scene, swatter} = stage(gltf),
    count = scene.children.length,
    real = globalThis.fetch
  let open!: () => void
  const gate = new Promise<void>(r => {
    open = r
  })
  try {
    globalThis.fetch = async () => {
      await gate
      return new Response(readFileSync('public/data/cook/cook.glb'))
    }
    const cook = createCook({scene, renderer: null!, swatter})
    cook.update(DT)
    cook.dispose()
    cook.dispose()
    cook.update(DT)
    open()
    assert.equal(await cook.ready, false)
    globalThis.fetch = async () => new Response('', {status: 404})
    const none = createCook({scene, renderer: null!, swatter})
    await assert.rejects(none.ready)
    none.update(DT)
    none.dispose()
  } finally {
    globalThis.fetch = real
  }
  assert.equal(scene.children.length, count)
  assert.ok(swatter.g.children.every(o => o.visible))
})
test('light that arrives after the person could not be loaded is given back', async () => {
  const {scene, swatter} = stage(await loadCook()),
    real = globalThis.fetch,
    dispose = T.Texture.prototype.dispose
  let open!: () => void,
    thrown = 0
  const gate = new Promise<void>(r => {
    open = r
  })
  try {
    T.Texture.prototype.dispose = function () {
      thrown++
      dispose.call(this)
    }
    globalThis.fetch = async url => {
      if (!String(url).includes('probes')) return new Response('', {status: 404})
      await gate
      return new Response(readFileSync('public/data/cook/probes.bin'))
    }
    const cook = createCook({scene, renderer: null!, swatter})
    await assert.rejects(cook.ready)
    assert.equal(thrown, 0)
    open()
    for (let i = 0; i < 200 && !thrown; i++) await new Promise(r => setTimeout(r, 5))
    assert.ok(thrown > 0)
  } finally {
    globalThis.fetch = real
    T.Texture.prototype.dispose = dispose
  }
})
test('others in the kitchen do not bend the cook their way', () => {
  const plain = (t: string) => t.replace(/\s+/g, ' ').trim()
  for (const k of Object.keys(FOUR) as Chunk[]) {
    assert.equal(plain(FOUR[k]), plain(THREE_OWN[k]), k)
    assert.notEqual(plain(T.ShaderChunk[k]), plain(THREE_OWN[k]), 'the short form is in place')
  }
  const {materials} = createLooks({}, {toSun: v, self: {}, probes: {}}),
    all: Record<string, Paint> = {
      ...materials,
      black: fourBones(new T.MeshBasicMaterial()),
      depth: fourBones(new T.MeshDepthMaterial()),
    }
  for (const [n, m] of Object.entries(all)) {
    const {vertexShader, fragmentShader} =
        T.ShaderLib[m.isMeshBasicMaterial ? 'basic' : m.isMeshDepthMaterial ? 'depth' : 'standard'],
      shader = {vertexShader, fragmentShader, uniforms: {}} as T.WebGLProgramParametersWithUniforms
    m.onBeforeCompile(shader, null!)
    for (const k of Object.keys(FOUR) as Chunk[]) {
      assert.ok(!shader.vertexShader.includes(`#include <${k}>`), n)
      assert.ok(shader.vertexShader.includes(FOUR[k]), n)
    }
  }
})
test('every corner knows how closed in it is: dark in the collar and the sleeves, open on the chest', async () => {
  for (const from of ['public/data/cook/cook.glb', 'public/data/cook/phone/cook.glb']) {
    const seen: Record<string, number[]> = {},
      {scene} = await loadCook(from)
    scene.traverse((o: Part) => {
      if (!o.isMesh) return
      const a = o.geometry.attributes._shade
      assert.ok(a, `${from} ${o.name}`)
      seen[o.name.replace(/_\d+$/, '')] = Array.from({length: a.count}, (_, i) => a.getX(i)).sort((a, b) => a - b)
    })
    for (const n of ['shirt', 'arms', 'head', 'trousers']) {
      const s = seen[n]
      assert.ok(s[0] >= 0 && s.at(-1)! <= 1 && s.at(-1)! > 0.95, n)
      assert.ok(s[Math.floor(s.length * 0.05)] < 0.3, n)
    }
  }
  const {materials} = createLooks({}, {toSun: v, self: {}, probes: {}}),
    {vertexShader, fragmentShader} = T.ShaderLib.standard,
    shader = {vertexShader, fragmentShader, uniforms: {}} as T.WebGLProgramParametersWithUniforms
  materials.shirt.onBeforeCompile(shader, null!)
  assert.match(shader.vertexShader, /open = _shade;/)
  assert.ok((shader.uniforms.inner as T.IUniform<number>).value < 0.3, 'inside a shirt it is dark')
})
test('the slippers and the legs above them stay inside what a spider on the floor walks round', async () => {
  const s = stage(await loadCook()),
    {actor} = s,
    at = new T.Vector3()
  for (const [n, goal] of ([null, [-0.84, 0.004, -0.46], [0.84, 0.004, 0.46]] as (Triple | null)[]).entries()) {
    if (goal) {
      const p = new T.Vector3(...goal)
      s.swatter.start(p, 1.2)
      run(s, p, () => true)
    }
    for (let i = 0; i < 240; i++) {
      s.swatter.update(DT, still, still, true, quiet)
      actor.update(DT)
    }
    actor.body.root.updateMatrixWorld(true)
    const poke: Record<string, number> = {},
      shapes = solid(actor.ground.feet)
    assert.equal(shapes.length, 4)
    const outside = (f: Shoe) => {
      const x = at.x - f.x,
        z = at.z - f.z,
        c = Math.cos(f.yaw),
        q = Math.sin(f.yaw),
        w = 0.006,
        l = f.halfLength - f.halfWidth + 0.006
      return (
        Math.hypot(Math.max(0, Math.abs(x * c - z * q) - w), Math.max(0, Math.abs(x * q + z * c) - l)) -
        f.halfWidth +
        0.006
      )
    }
    actor.body.root.traverse((o: Part) => {
      if (!o.isSkinnedMesh || !/^(felt|sole|cuff|sock|trousers)/.test(o.name)) return
      for (let i = 0; i < o.geometry.attributes.position.count; i++) {
        o.getVertexPosition(i, at).applyMatrix4(o.matrixWorld)
        const high = at.y - FLOOR
        if (high > 0.16) continue
        poke[o.name] = Math.max(
          poke[o.name] ?? -1,
          Math.min(...shapes.filter(f => high < f.height + 0.004).map(outside)),
        )
      }
    })
    assert.ok(poke.felt !== undefined && poke.trousers !== undefined, Object.keys(poke).join())
    assert.ok(
      Object.values(poke).every(by => by < 0.006),
      n + JSON.stringify(poke),
    )
    assert.ok(Math.max(...Object.values(poke)) > -0.008, n + JSON.stringify(poke))
  }
})
test("a slipper in the air is in nobody's way, and nobody there means nothing to walk round", () => {
  const g = createFeet()
  g.put({x: 0, z: 0.93, yaw: 0.1})
  assert.equal(solid(g.feet).length, 4)
  g.feet[0].lift = 0.03
  assert.equal(solid(g.feet).length, 2)
  assert.deepEqual(solid([]), [])
})
test('dropMipmaps detaches CPU mipmap buffers and clears references after upload', () => {
  const levels = [new Uint8Array(64), new Uint8Array(16)]
  const texture = {mipmaps: levels.map(data => ({data, width: 4, height: 4}))}
  dropMipmaps(texture)
  assert.deepEqual(
    texture.mipmaps.map(m => m.data),
    [null, null],
  )
  assert.ok(levels.every(d => d.buffer.byteLength === 0))
})

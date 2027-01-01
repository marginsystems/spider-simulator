import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {spot, pack, unpack, createTable, COUNT, FLY, CAUGHT} from '../src/net/table.ts'
import type {Hunter} from '../src/flies.ts'
import type {Errand} from '../src/net/seats.ts'
import type {Goal, Hunter as Visitor} from '../src/net/table.ts'

type Brush = Partial<CanvasRenderingContext2D>
interface Bench {
  createElement(name: 'canvas'): {getContext(kind: '2d'): Brush | null}
}

;(globalThis as {document?: Bench}).document ??= {
  createElement: () => ({
    getContext: () =>
      new Proxy<Brush>(
        {},
        {get: (_, k) => (k === 'createLinearGradient' ? () => ({addColorStop() {}}) : () => {}), set: () => true},
      ),
  }),
}
const {createFlies} = await import('../src/flies.ts')
const V = T.Vector3,
  all = [
    new T.PlaneGeometry(1.8, 1).rotateX(-Math.PI / 2),
    ...[-0.3, 0, 0.3].map(x => new T.CylinderGeometry(0.07, 0.07, 0.22, 20).translate(x, 0.11, 0)),
  ].flatMap(g => [...g.toNonIndexed().attributes.position.array])
const g = new T.BufferGeometry()
g.setAttribute('position', new T.Float32BufferAttribute(all, 3))
const bvh = new MeshBVH(g),
  FAR = new V(0, -9, 0),
  still: Hunter = {airborne: false, speed: 0, mouth: FAR, quat: new T.Quaternion()}

test('a fly and its record go the same way', () => {
  const F = createFlies(new T.Scene(), bvh, 6),
    seen = new Set()
  F.reset()
  for (let n = 0; n < 60; n++) {
    const f = F.flies[n % 6],
      how = (['leave', 'flee', 'arrive'] as Errand[])[n % 3]
    if (how === 'arrive') F.arrive(f)
    else F.leave(f, how === 'flee' ? f.pos.clone().add(new V(0.05, 0, 0)) : null, how === 'flee')
    if (!f.alive || f.trip) continue
    f.stay = 1e9
    seen.add(how)
    const {r} = unpack(
      pack(0, {
        v: 1,
        kind: FLY,
        t: 0,
        dur: Math.round(f.time * 1000),
        by: 0,
        from: f.from.toArray(),
        home: f.home.toArray(),
        up: f.up.toArray(),
        arch: f.arch,
        fled: f.fled,
      }),
    )!
    for (let t = 1 / 60; f.trip < 1; t += 1 / 60) {
      F.update(
        1 / 60,
        t,
        FAR,
        still,
        () => {},
        () => {},
      )
      const off = f.pos.distanceTo(new V(...spot(r, t * 1000)))
      assert.ok(off < 0.03, `${how}: ${(off * 100).toFixed(1)} cm apart`)
    }
  }
  assert.equal(seen.size, 3)
})
test('a caught fly comes back from the room, and one with no way out stays and tries again', () => {
  let blocked = false,
    dice = 7
  const asked: Errand[] = [],
    calm: Goal = {home: [0.2, 0.004, 0.1], up: [0, 1, 0]},
    k = createTable({
      random: () => (dice = (dice * 16807) % 2147483647) / 2147483647,
      send() {},
      seat(i, how) {
        asked.push(how)
        return how === 'place'
          ? {...calm, home: [i * 0.09 - 0.8, 0.004, 0.1]}
          : blocked
            ? null
            : {...calm, from: how === 'arrive' ? [1.3, 0.4, 0] : undefined, time: 1, arch: 0.12}
      },
    })
  const me: Visitor = {id: 1, life: 1, hunting: true, at: [9, 0, 9], speed: 0, air: true, level: 1}
  let t = 1e6
  const run = (ms: number) => {
    for (const end = t + ms; t < end;) k.step((t += 16), [me])
  }
  k.arrive(1, [], t)
  run(4000)
  assert.deepEqual([...new Set(asked)], ['place'])
  me.at = k.flies[3]!.home
  k.bite(3, t)
  run(200)
  assert.equal(k.flies[3]!.kind, CAUGHT)
  me.at = [9, 0, 9]
  blocked = true
  asked.length = 0
  run(5000)
  assert.equal(k.flies[3]!.kind, CAUGHT)
  assert.ok(asked.includes('arrive'))
  assert.ok(asked.length < 60, 'it does not ask every frame: ' + asked.length)
  Object.assign(me, {at: [k.flies[8]!.home[0] + 0.03, 0.005, 0.1], speed: 0.2, air: false})
  run(400)
  Object.assign(me, {at: [9, 0, 9]})
  run(400)
  assert.ok(asked.includes('flee'))
  assert.equal(k.flies[8]!.v, 1, 'frightened, boxed in, and then left alone')
  blocked = false
  run(3000)
  const r = k.flies[3]!
  assert.equal(r.kind, FLY)
  assert.deepEqual(r.from, [1.3, 0.4, 0])
  assert.equal(r.arch, 0.12)
  assert.equal(r.dur, 1000)
  assert.equal(k.flies.filter(Boolean).length, COUNT)
})

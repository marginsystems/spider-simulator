import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3, PlaneGeometry} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {weavePath} from '../src/line-path.ts'
import {createSnares, attached} from '../src/net/snares.ts'
import {BYTES, CAUGHT, FLY, SNARED, createTable, unpack} from '../src/net/table.ts'
import type {Goal, Hunter, TableSetup} from '../src/net/table.ts'
import type {BeatEvent, ClaimEvent, PackedWeb} from '../src/net/wire.ts'

test('a fly rides a real woven strand and a visitor checks the same strand against the kitchen', () => {
  const plane = new MeshBVH(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2)),
    up = new Vector3(0, 1, 0)
  const path = weavePath(plane, [new Vector3(0, 0.0052, 0), new Vector3(0.12, 0.0052, 0)], [up, up], 0.0052)
  assert.ok(path)
  const snares = createSnares(plane, 0.0037),
    web = snares.get(path, true)
  assert.ok(web)
  assert.equal(web, snares.get(path, true))
  assert.ok(attached(snares.get({...path}), web.home))
  assert.equal(snares.get({...path, length: 0.02}), null)
  assert.equal(snares.get({...path, points: []}), null)
  const ceiling = new MeshBVH(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2).translate(0, 0.005, 0))
  assert.equal(createSnares(ceiling, 0.0037).get(path, true), null)
  const fly = {home: new Vector3(), goal: up.clone(), step: up.clone(), alarm: 0.9}
  path.sway.bear(web.at, new Vector3(0, -0.001, 0))
  snares.follow(web, fly)
  assert.ok(fly.home.distanceTo(path.sway.at(web.at, new Vector3()).addScaledVector(up, 0.0037)) < 1e-8)
  assert.equal(fly.alarm + fly.step.length() + fly.goal.length(), 0)
})

type Kitchen = ReturnType<typeof kitchen>
function kitchen() {
  let now = 100000
  const web: Goal = {home: [0.06, 0.004, 0], up: [0, 1, 0]}
  const owner: Hunter = {id: 1, life: 3, hunting: true, at: [0, 0.005, 0], air: false, level: 1, speed: 0.15, web}
  const crowd = [owner],
    packets: BeatEvent[] = [],
    wins: number[] = []
  const table = createTable({
    random: () => 0.5,
    won: i => wins.push(i),
    send(e) {
      assert.ok(JSON.stringify(e).length <= BYTES)
      if (e.k === 'b') {
        for (const a of e.f) assert.ok(unpack(a), 'older players can still read each fly')
        packets.push(e)
      }
    },
    seat: (i, how, away, was, goal) => ({home: goal?.home || [0.4 + i * 0.01, 0.004, 0.2], up: web.up, time: 0.5}),
  })
  table.arrive(1, [], now)
  const step = (ms: number) => {
    for (const end = now + ms; now < end;) table.step((now += 16), crowd)
  }
  step(1200)
  const i = table.flies.findIndex(r => r!.web)
  assert.ok(i >= 0)
  return {
    table,
    step,
    get now() {
      return now
    },
    web,
    owner,
    crowd,
    packets,
    i,
    wins,
  }
}

test('one fly waits on a strand through a sprint and awards a single solo catch', () => {
  const k = kitchen(),
    {owner, web, table, i} = k
  owner.at = web.home
  k.step(2000)
  assert.equal(table.flies[i]!.kind, FLY)
  assert.deepEqual(table.flies[i]!.web, [1, 3])
  assert.ok(table.bite(i, k.now))
  assert.equal(table.bite(i, k.now), false)
  k.step(200)
  assert.equal(table.flies[i]!.kind, CAUGHT)
  assert.deepEqual(table.flies[i]!.web, [1, 3])
  assert.deepEqual(k.wins, [i])
  k.step(5000)
  assert.ok(!table.flies.some(r => r!.web))
})

test('the earlier visitor wins a contested bite, with weaver credit on the same host record', () => {
  const k = kitchen(),
    {owner, web, table, i, crowd} = k
  owner.at = web.home
  crowd.push({...owner, id: 2, web: null})
  k.step(1000)
  const visitor: ClaimEvent = {k: 'c', i, n: table.round.n, v: table.flies[i]!.v, t: k.now - table.round.start - 30}
  table.bite(i, k.now)
  k.step(32)
  table.hear(2, visitor, k.now)
  k.step(300)
  assert.deepEqual(k.wins, [])
  const peer = createTable({} as TableSetup)
  peer.arrive(2, [1], k.now)
  for (const e of k.packets) peer.hear(1, e, k.now)
  assert.equal(peer.flies[i]!.kind, CAUGHT)
  assert.equal(peer.flies[i]!.by, 2)
  assert.deepEqual(peer.flies[i]!.web, [1, 3])
  const bad = createTable({} as TableSetup)
  bad.arrive(2, [1], k.now)
  for (const e of k.packets) bad.hear(1, {...e, y: [[i, 1, -1], null, [i, 0, 3]] as PackedWeb[]}, k.now)
  assert.equal(bad.flies[i]!.web, undefined)
})

test('a fly escapes an expired line, a new life or a replaced strand, and midair bites remain ordinary', () => {
  for (const change of [
    k => k.step(SNARED),
    k => k.owner.life!++,
    k => {
      k.owner.web = null
    },
  ] as ((k: Kitchen) => void)[]) {
    const k = kitchen()
    k.step(1000)
    change(k)
    k.step(100)
    assert.equal(k.table.flies[k.i]!.web, undefined)
  }
  const k = kitchen(),
    {table, owner, i} = k
  owner.at = table.flies[i]!.from
  table.bite(i, k.now)
  k.step(200)
  assert.equal(table.flies[i]!.kind, CAUGHT)
  assert.equal(table.flies[i]!.web, undefined)
})

test('a new host does not feed a spent strand twice after the catch respawns', () => {
  const k = kitchen(),
    {table, owner, i, packets} = k
  owner.at = k.web.home
  k.step(1000)
  table.bite(i, k.now)
  k.step(4500)
  const next = createTable({
    send() {},
    seat: () => {
      assert.fail('a second lure on the same line')
    },
  })
  next.arrive(1, [2], k.now)
  next.step(k.now, [owner, {id: 2} as Hunter])
  for (const e of packets) next.hear(2, e, k.now)
  assert.equal(next.flies[i]!.kind, FLY)
  assert.equal(next.flies[i]!.web, undefined)
  for (let ms = 16; ms < 1500; ms += 16) next.step(k.now + ms, [owner])
  assert.equal(next.hosting(), true)
})

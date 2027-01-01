import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer} from '../src/player.ts'
import {createFight, FAR, MOST, NOTHING, STRUCK} from '../src/net/fight.ts'
import {createTrack, pack, unpack} from '../src/net/track.ts'
import type {Opponent, Outcome} from '../src/net/fight.ts'
import type {Motion, Point, Report, Sample} from '../src/net/track.ts'
import type {AnswerEvent} from '../src/net/wire.ts'

interface Film {
  lag?: number
  push?(p: Sample, now: number): void
  at(now: number): (Sample & Motion) | null
}
import {createReel} from '../src/net/tape.ts'
import {shape} from '../tools/table.ts'

const player = createPlayer(new MeshBVH(new T.SphereGeometry(0.03, 24, 16)), {})
const open = (a: Point, b: Point) => player.open(new T.Vector3(...a), new T.Vector3(...b))
const pose = (t: number, x: number): Sample & Report => ({
  t,
  at: [x, 0.002, 0.001],
  q: [0, 0, 0, 1],
  mode: 'ground',
  flight: 0,
  crouch: 0,
  ready: 0,
  here: true,
  nerve: 3,
  score: 123,
  run: 1,
  caught: 1,
  colour: 7,
  signal: 4,
  level: 10,
  spring: 3,
  title: 15,
})

test('blocked, stale and out-of-reach claims fail without granting immunity or preventing a subsequent valid hit', () => {
  const me = {...pose(2000, 0.04), id: 1, up: true},
    rival: Opponent = {...pose(1900, -0.04), fights: true}
  const replies: number[] = [],
    hits: Outcome[] = []
  const fight = createFight({
    mine: () => me,
    rival: () => rival,
    open,
    send: e => replies.push((e as AnswerEvent).r),
    thrown: (_, d, what) => hits.push(what),
  })
  const hit = (n: number) => fight.hear(2, {k: 'h', to: 1, n, p: [400, 20, 10], d: [100, 0, 0]}, 2000)
  hit(1)
  assert.equal(fight.nerve.left, MOST)
  rival.at = pose(1900, 0.058).at
  hit(1)
  rival.t = 500
  hit(2)
  rival.t = 1900
  rival.at = pose(1900, 0.24).at
  hit(3)
  assert.deepEqual(hits, [])
  rival.at = pose(1900, 0.058).at
  hit(4)
  assert.deepEqual(replies, [NOTHING, NOTHING, NOTHING, STRUCK])
  assert.deepEqual(hits, [STRUCK])
})

for (const live of [true, false])
  test((live ? 'live' : 'recorded') + ' rivals never glide through solid fruit between poses', () => {
    const steps = [pose(0, -0.04), pose(100, 0.04), pose(200, 0.06)]
    let rays = 0
    const clear = (a: Point, b: Point) => {
      rays++
      return open(a, b)
    }
    const track: Film = live ? createTrack<Sample>(clear) : createReel(steps, () => 0, clear)
    if (live) for (const p of steps) track.push!(p, p.t + 50)
    const at = (t: number) => track.at(t + (track.lag || 0))!
    for (const t of [20, 50, 90]) {
      const p = at(t)
      assert.deepEqual(p.at, steps[0].at)
      assert.equal(p.speed, 0)
    }
    assert.equal(rays, 1)
    const arrived = at(101)
    assert.equal(arrived.cut, true)
    assert.equal(at(101).cut, true, 'a second read in the same frame sees the cut too')
    assert.ok(arrived.at[0] >= 0.04 && arrived.at[0] < 0.041)
    const walking = at(150)
    assert.equal(walking.cut, false)
    assert.ok(Math.abs(walking.at[0] - 0.05) < 0.00001)
    assert.equal(rays, 2)
  })

test('the apple beside spawn blocks remote movement shortcuts and incoming hits in the shipped kitchen', async () => {
  const mesh = async (keep?: (name: string) => boolean) => {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(await shape(keep), 3))
    return new MeshBVH(geometry)
  }
  const apple = await mesh(name => name.startsWith('prop:food_apple_01'))
  const kitchen = createPlayer(await mesh(), {})
  const clear = (a: Point, b: Point) => kitchen.open(new T.Vector3(...a), new T.Vector3(...b))
  function side(sign: number, t: number) {
    const ray = new T.Ray(new T.Vector3(-0.235, 0.043, 0.17 + sign * 0.08), new T.Vector3(0, 0, -sign))
    const hit = apple.raycastFirst(ray, T.DoubleSide, 0, 0.08)
    assert.ok(hit, 'the ray reaches the apple')
    const at = hit.point.addScaledVector(ray.direction, -0.006).toArray()
    return unpack(pack({...pose(t, 0), at}), t)!
  }
  const a = side(-1, 1000),
    b = side(1, 1250)
  assert.ok(b.at[2] - a.at[2] < FAR, 'range alone would allow this claim')
  assert.equal(clear(a.at, b.at), false)
  const track = createTrack(clear)
  track.push(a, 1050)
  track.push(b, 1300)
  const reel = createReel([a, b], () => 0, clear)
  for (const path of [track, reel] as Film[]) {
    const at = (t: number) => path.at(t + (path.lag || 0))!
    for (let t = 1000; t < 1250; t += 10) assert.deepEqual(at(t).at, a.at)
    const arrived = at(1250)
    assert.deepEqual(arrived.at, b.at)
    assert.ok(arrived.cut && !arrived.speed)
  }
  const rival: Opponent = {...a, fights: true},
    replies: number[] = []
  const fight = createFight({
    mine: () => ({...b, id: 1, up: true}),
    rival: () => rival,
    open: clear,
    send: e => replies.push((e as AnswerEvent).r),
  })
  const strike = (n: number, dz: number) =>
    fight.hear(2, {k: 'h', to: 1, n, p: b.at.map(v => Math.round(v * 1e4)) as Point, d: [0, 0, dz]}, b.t)
  strike(1, 100)
  assert.equal(fight.nerve.left, MOST)
  rival.at = [b.at[0], b.at[1], b.at[2] + 0.017]
  rival.t = b.t
  strike(2, -100)
  assert.deepEqual(replies, [NOTHING, STRUCK], 'a clear pounce on the same side still lands')
})

test('stars saturate at three, and legacy clients keep the other 28 bits and all 16 fields', () => {
  const before = pose(1000, 0.044),
    legacy = pack(before)
  assert.equal(unpack(legacy, before.t)!.stars, 0)
  for (const stars of [0, 1, 2, 3, 4, 10]) {
    const packet = pack({...before, stars}),
      after = unpack(packet, before.t)!
    assert.equal(packet.length, 16)
    assert.deepEqual(
      [after.stars, after.title, after.level, after.signal, after.spring],
      [Math.min(3, stars), 15, 10, 4, 3],
    )
    packet[8] &= 0x0fffffff
    assert.deepEqual(packet, legacy)
  }
})

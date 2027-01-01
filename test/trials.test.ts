import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTrials, queueRewards, trials, trialFor} from '../src/trials.ts'
import {COATS} from '../src/coats.ts'
import {swatch} from '../src/swatch.ts'
import {blank, take} from '../src/round.ts'
import type {Trial} from '../src/trials.ts'

function memory(value?: string) {
  const map = new Map([['spider-coats-v1', value]])
  return () => ({getItem: (key: string) => map.get(key), setItem: (key: string, v: string) => map.set(key, v)})
}

test('a first catch unlocks one coat even while tracking a different one, without altering the score', () => {
  const storage = memory(),
    rewards: Trial[] = [],
    b = createTrials({storage, changed: a => rewards.push(...a)})
  const g = blank()
  assert.equal(b.focus()!.coat, 3)
  assert.equal(b.total, 0)
  b.track(6)
  b.wear(6)
  assert.equal(b.worn, 0)
  take(g, true, 0.08)
  const before = {...g}
  b.catch(g, true)
  assert.deepEqual(g, before)
  assert.deepEqual(
    rewards.map(t => t.coat),
    [3],
  )
  assert.equal(b.value(trialFor(6)!), 1)
  b.wear(3)
  const next = createTrials({storage})
  assert.equal(next.worn, 3)
  assert.equal(next.focus()!.coat, 6)
  assert.equal(next.value(trialFor(2)!), 1)
  next.wear(0)
  assert.equal(createTrials({storage}).worn, 0)
})

test('first catch goes before a climbing reward still waiting under the lesson', () => {
  const pending: Trial[] = [],
    b = createTrials({storage: memory(), changed: list => queueRewards(pending, list)})
  b.climb(0.11, false)
  assert.deepEqual(
    pending.map(t => t.coat),
    [10],
  )
  b.catch({caught: 1, combo: 1, score: 100}, false)
  b.land(0.1)
  assert.deepEqual(
    pending.map(t => t.coat),
    [3, 10, 9],
  )
  for (const t of pending) assert.ok(b.earned(t.coat))
})

test('every coat can be earned solo across days of play, with personal bests distinct from totals', () => {
  const rewards: Trial[] = [],
    b = createTrials({changed: a => rewards.push(...a), storage: memory()})
  assert.equal(trials.length, COATS.length)
  b.track(4)
  for (let i = 0; i < 5; i++) b.land(0.085)
  assert.equal(b.focus()!.coat, 3)
  assert.ok(!b.earned(9))
  b.land(0.091)
  b.climb(0.102, false)
  b.climb(0, true)
  b.dodge(250)
  b.dodge(500)
  b.find(new Set('abcdefgh'))
  for (let i = 0; i < 30; i++) b.catch({caught: 1, combo: 1, score: 200}, true)
  for (const n of [1, 7, 12]) assert.ok(!b.earned(n))
  b.catch({caught: 8, combo: 3, score: 1600}, false)
  assert.equal(b.earned(13), true)
  b.progress({played: 7})
  assert.equal(b.total, COATS.length)
  assert.equal(b.focus(), undefined)
  assert.equal(rewards.length, COATS.length)
  assert.equal(new Set(rewards.map(t => t.coat)).size, COATS.length)
  assert.equal(new Set([0, ...trials.map(t => t.coat)].map(swatch as (coat: number) => string)).size, COATS.length + 1)
})

test('Wildfire takes 3 hits or 12 midair catches, without pooling or duplicating credit', () => {
  const storage = memory('{"worn":3,"stats":{"catches":4,"air":3}}')
  const rewards: Trial[] = [],
    b = createTrials({storage, changed: a => rewards.push(...a)})
  assert.equal(b.air, 3)
  assert.equal(b.worn, 3)
  b.track(13)
  b.progress({hits: 2, air: 3})
  assert.equal(b.route(b.focus()!).key, 'hits')
  b.progress({hits: 2, air: 11})
  assert.equal(b.route(b.focus()!).key, 'air')
  assert.ok(!b.earned(13))
  b.progress({hits: 3, air: 11})
  assert.ok(b.earned(13))
  b.wear(13)
  b.catch({caught: 1}, true)
  b.progress({hits: 3, air: 12})
  assert.deepEqual(
    rewards.map(t => t.coat),
    [13],
  )
  assert.equal(createTrials({storage}).worn, 13)
})

test('daily rewards survive reloads and repeated or stale totals', () => {
  const storage = memory(),
    rewards: Trial[] = [],
    changed = (a: Trial[]) => rewards.push(...a)
  const b = createTrials({storage, changed})
  b.track(15)
  for (const played of [1, 2, 2, 1, 6]) b.progress({played})
  assert.deepEqual(
    rewards.map(t => t.coat),
    [14],
  )
  b.wear(14)
  const again = createTrials({storage, changed})
  assert.equal(again.worn, 14)
  assert.equal(again.focus()!.coat, 15)
  assert.equal(again.value(again.focus()!), 6)
  again.progress({played: 7})
  again.progress({played: 8})
  assert.deepEqual(
    rewards.map(t => t.coat),
    [14, 15],
  )
  assert.equal(again.focus()!.coat, 3)
})

test('a duel win unlocks the fighting spider once, without needing a timed hunt', () => {
  let wins = 0
  const b = createTrials({
    storage: memory(),
    changed: a => {
      wins += a.length
    },
  })
  b.win()
  b.win()
  b.score(3000)
  assert.equal(wins, 1)
  assert.equal(b.earned(1), true)
  assert.equal(b.total, 1)
})

test('old notes and scores count without consuming the old save', () => {
  const notes = new Set(['high', 'grip', 'many', 'hear'])
  const b = createTrials({storage: memory(), notes, best: 1750})
  for (const n of [1, 3, 8, 10, 12]) assert.ok(b.earned(n))
  assert.equal(b.value(trialFor(6)!), 8)
  assert.equal(b.value(trialFor(5)!), 1)
  assert.equal(notes.size, 4)
})

test('unavailable storage, broken counters and locked choices cannot break a game', () => {
  for (const storage of [
    () => {
      throw Error()
    },
    memory('{'),
    memory('null'),
    memory('{"worn":6,"pin":-2,"stats":{"catches":"100","combo":-1}}'),
  ]) {
    const b = createTrials({storage})
    assert.equal(b.total, 0)
    assert.equal(b.worn, 0)
    b.track(16)
    b.wear(3)
    b.wear(JSON.parse('"3"') as number)
    assert.equal(b.focus()!.coat, 3)
    assert.equal(b.worn, 0)
    b.catch({caught: 1, combo: 1, score: 100}, false)
    b.wear(3)
    assert.equal(b.worn, 3)
  }
})

test('coats that were earned with daily hunts stay, and hunts from before count as days of play', () => {
  const b = createTrials({storage: memory('{"worn":15,"stats":{"days":10}}')})
  assert.deepEqual([b.worn, b.earned(14), b.earned(15)], [15, true, true])
  const c = createTrials({storage: memory('{"stats":{"days":1}}')})
  assert.deepEqual([c.earned(14), c.value(trialFor(14)!)], [false, 1])
})

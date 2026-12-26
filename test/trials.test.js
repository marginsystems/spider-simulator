import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTrials, trials, trialFor} from '../src/trials.js'
import {COATS} from '../src/coats.js'
import {swatch} from '../src/swatch.js'
import {blank, take} from '../src/round.js'

function memory(value) {
  const map = new Map([['spider-coats-v1', value]])
  return () => ({getItem: key => map.get(key), setItem: (key, v) => map.set(key, v)})
}

test('a first catch unlocks one coat even while tracking a different one, without altering the score', () => {
  const storage = memory(), rewards = [], b = createTrials({storage, changed: a => rewards.push(...a)})
  const g = blank()
  assert.equal(b.focus().coat, 3)
  assert.equal(b.total, 0)
  b.track(6); b.wear(6)
  assert.equal(b.worn, 0)
  take(g, true, .08)
  const before = {...g}
  b.catch(g, true)
  assert.deepEqual(g, before)
  assert.deepEqual(rewards.map(t => t.coat), [3])
  assert.equal(b.value(trialFor(6)), 1)
  b.wear(3)
  const next = createTrials({storage})
  assert.equal(next.worn, 3)
  assert.equal(next.focus().coat, 6)
  assert.equal(next.value(trialFor(2)), 1)
  next.wear(0)
  assert.equal(createTrials({storage}).worn, 0)
})

test('every coat can be earned in a timed hunt, with personal bests distinct from totals', () => {
  const rewards = [], b = createTrials({changed: a => rewards.push(...a), storage: memory()})
  assert.equal(trials.length, COATS.length)
  b.track(4)
  for (let i = 0; i < 5; i++) b.land(.085)
  assert.equal(b.focus().coat, 3)
  assert.ok(!b.earned(9))
  b.land(.091)
  b.climb(.102, false)
  b.climb(0, true)
  b.dodge(250); b.dodge(500)
  b.find(new Set('abcdefgh'))
  for (let i = 0; i < 30; i++) b.catch({caught: 1, combo: 1, score: 200}, true)
  for (const n of [1, 7, 12]) assert.ok(!b.earned(n))
  b.catch({caught: 8, combo: 3, score: 1600}, false)
  assert.equal(b.total, COATS.length)
  assert.equal(b.focus(), undefined)
  assert.equal(rewards.length, COATS.length)
  assert.equal(new Set(rewards.map(t => t.coat)).size, COATS.length)
  assert.equal(new Set([0, ...trials.map(t => t.coat)].map(swatch)).size, 13)
})

test('a duel win unlocks the fighting spider once, without needing a timed hunt', () => {
  let wins = 0
  const b = createTrials({storage: memory(), changed: a => { wins += a.length }})
  b.win(); b.win(); b.score(3000)
  assert.equal(wins, 1)
  assert.equal(b.earned(1), true)
  assert.equal(b.total, 1)
})

test('old notes and scores count without consuming the old save', () => {
  const notes = new Set(['high', 'grip', 'many', 'hear'])
  const b = createTrials({storage: memory(), notes, best: 1750})
  for (const n of [1, 3, 8, 10, 12]) assert.ok(b.earned(n))
  assert.equal(b.value(trialFor(6)), 8)
  assert.equal(b.value(trialFor(5)), 1)
  assert.equal(notes.size, 4)
})

test('unavailable storage, broken counters and locked choices cannot break a game', () => {
  for (const storage of [() => { throw Error() }, memory('{'), memory('null'), memory('{"worn":6,"pin":-2,"stats":{"catches":"100","combo":-1}}')]) {
    const b = createTrials({storage})
    assert.equal(b.total, 0); assert.equal(b.worn, 0)
    b.track(14); b.wear(3); b.wear('3')
    assert.equal(b.focus().coat, 3); assert.equal(b.worn, 0)
    b.catch({caught: 1, combo: 1, score: 100}, false); b.wear(3)
    assert.equal(b.worn, 3)
  }
})

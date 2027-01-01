import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createJournal, mastery, titles, untilNext} from '../src/journal.ts'
import {pack, unpack} from '../src/net/track.ts'
import {createSkills} from '../src/skills.ts'
import {createTrials} from '../src/trials.ts'
import type {Deed} from '../src/journal.ts'
import type {Report} from '../src/net/track.ts'
const day = 86400000
function save() {
  const data = new Map<string, string>()
  let time = 0
  const storage = () => ({
    getItem: (k: string) => data.get(k)!,
    setItem: (k: string, v: string) => data.set(k, v),
  })
  return {
    data,
    storage,
    open: () => createJournal({storage, now: () => time}),
    advance: (n: number) => {
      time += n * day
    },
  }
}

test('a daily win counts once across both routes, tabs, reloads and idle days', () => {
  const s = save(),
    a = s.open(),
    b = s.open()
  assert.equal(a.daily.key, 'catches')
  a.record('fly', 0)
  b.record('hit', 0)
  assert.equal(a.record('rescue', 0)!.completed, true)
  for (let i = 0; i < 4; i++) assert.equal(b.record('air', 0)!.completed, false)
  const c = s.open()
  assert.deepEqual([c.daily.complete, c.stats.days, c.stats.hits, c.stats.rescues, c.stats.catches], [true, 1, 1, 1, 5])
  s.advance(7)
  c.refresh()
  assert.equal(c.daily.key, 'air')
  assert.deepEqual([c.daily.complete, c.daily.spar, c.daily.progress], [false, 0, 0])
  c.record('fly', 0)
  assert.equal(c.daily.progress, 0)
  c.record('air', 0)
  assert.ok(b.record('air', 0)!.completed)
  assert.equal(s.open().stats.days, 2)
})

test('all hunts can be finished peacefully, and playing on two and on seven days brings the special coats beyond level ten', () => {
  const s = save(),
    book = createTrials({storage: s.storage}),
    skills = createSkills({storage: s.storage})
  for (let i = 0; i < 40; i++) skills.gain('win')
  skills.peaceful(true)
  for (let i = 1; i <= 30; i++) {
    const j = s.open(),
      {goal, key} = j.daily
    for (let n = 1; n <= goal; n++) {
      const {completed} = j.record(key === 'catches' ? 'fly' : key, 0)!
      assert.equal(completed, n === goal)
      if (completed) skills.gain('daily')
    }
    book.progress(j.stats)
    assert.equal(book.earned(14), i >= 2)
    assert.equal(book.earned(15), i >= 7)
    assert.equal(j.earned(titles.at(-1)), i >= 30)
    s.advance(1)
  }
  assert.deepEqual([skills.level, skills.peace, s.open().stats.days], [10, true, 30])
})

test('each hit including a finishing pounce counts once, only a live victory earns Duelist', () => {
  const s = save(),
    j = s.open()
  j.wear(3)
  assert.equal(j.title, 0)
  j.record('hit', 1)
  j.record('win', 1, false)
  j.wear(3)
  assert.equal(j.title, 0)
  const result = j.record('win', 1, true)!
  assert.deepEqual(
    result.unlocked.map(t => t.name),
    ['Duelist'],
  )
  assert.deepEqual([j.stats.hits, j.stats.wins, j.stats.liveWins], [3, 2, 1])
  j.wear(3)
  assert.equal(s.open().title, 3)
  j.wear(0)
  assert.equal(s.open().title, 0)
})

test('training follows the equipped coat, caps each separately and persists without the skills save', () => {
  const s = save(),
    j = s.open()
  for (const coat of [0, 5, 15]) {
    for (let i = 1; i <= mastery + 1; i++) assert.equal(j.record('fly', coat)!.mastered, i === mastery)
  }
  const k = s.open()
  assert.deepEqual([k.stats.mastered, k.training[0], k.training[5], k.training[15], k.training[1]], [3, 10, 10, 10, 0])
  assert.ok(k.earned(titles[6]))
  assert.equal(s.data.size, 1)
})

test('invalid or unavailable storage cannot grant a locked title or stop play', () => {
  const s = save()
  s.data.set('spider-journal-v1', JSON.stringify({stats: {hits: -4, wins: '9'}, title: 6, day: -1}))
  assert.equal(s.open().title, 0)
  s.data.set('spider-journal-v1', '{')
  assert.equal(s.open().daily.complete, false)
  const j = createJournal({
    storage() {
      throw Error()
    },
    catches: 6,
    air: 2,
  })
  j.record('air', 3)
  j.record(JSON.parse('"constructor"') as Deed, 3)
  assert.deepEqual([j.stats.catches, j.stats.air, j.saved], [7, 3, false])
})

test('all new coats and titles fit in a legacy state without touching the low flags', () => {
  const pose: Omit<Report, 'colour'> = {
    t: 200,
    at: [0, 0.01, 0],
    q: [0, 0, 0, 1],
    mode: 'air',
    flight: 0.5,
    crouch: 0,
    ready: 1,
    here: true,
    chosen: true,
    score: 45,
    caught: 1,
    run: 2,
    level: 10,
    spring: 3,
    signal: 4,
    nerve: 2,
  }
  for (const colour of [13, 14, 15])
    for (const {id} of titles) {
      const old = pack({...pose, colour}),
        next = pack({...pose, colour, title: id})
      assert.equal(next.length, 16)
      assert.equal(next[8] & 0xffffff, old[8])
      assert.deepEqual(unpack(next, 200), {...unpack(old, 200), colour, title: id})
    }
})

test('the wait for the next hunt ends at midnight UTC, wherever the player is', () => {
  const at = (time: string) => untilNext(Date.parse('2026-12-29T' + time + 'Z'))
  assert.equal(at('00:00:00'), '24 h')
  assert.equal(at('19:06:00'), '4 h 54 min')
  assert.equal(at('23:00:00'), '1 h')
  assert.equal(at('22:58:59'), '1 h 2 min')
  assert.equal(at('23:15:00'), '45 min')
  assert.equal(at('23:59:59'), '1 min')
})

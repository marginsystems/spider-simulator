import test from 'node:test'
import assert from 'node:assert/strict'
import {createJournal} from '../src/journal.ts'
import {createSkills} from '../src/skills.ts'
import {brings, gift, nextCoat, times, WEEK} from '../src/days.ts'
import {coat} from '../src/coats.ts'
import type {Stats} from '../src/journal.ts'

const HOUR = 3600_000,
  DAY = 24 * HOUR,
  KEY = 'spider-journal-v1'
interface Saved {
  stats: Partial<Stats>
  training: number[]
  title: number
  day: number
  progress: number
  spar: number
}
function player(raw?: Saved | null, at = Date.parse('2026-12-30T12:00:00Z'), offset = 0) {
  const data = new Map<string, string>(raw ? [[KEY, JSON.stringify(raw)]] : []),
    clock = {at, offset}
  const open = () =>
    createJournal({
      storage: () => ({getItem: (k: string) => data.get(k), setItem: (k: string, v: string) => data.set(k, v)}),
      now: () => clock.at,
      offset: () => clock.offset,
    })
  return {clock, open, book: open()}
}

test('it grows every day up to the seventh, and never shrinks after that', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7, 8, 40].map(d => gift(d).xp),
    [0, 50, 75, 100, 125, 150, 175, 175, 175],
  )
  assert.deepEqual(
    [1, 2, 3, 7, 8].map(d => gift(d).coat && coat(gift(d).coat).name),
    [0, 'Moonveil', 0, 'Sun crown', 0],
  )
  assert.deepEqual([0, 1, 2, 6, 7].map(nextCoat), [2, 2, 7, 7, 0])
  assert.equal(times(99), WEEK)
  const name = (n: number) => coat(n).name
  assert.deepEqual(
    [2, 3].map(d => brings(d, name)),
    ['the Moonveil coat and +50\u00a0XP', '+75\u00a0XP'],
  )
})
test('the first catch, hit or rescue counts the day once, a jump does not', () => {
  for (const kind of ['fly', 'air', 'hit', 'win', 'rescue'] as const) {
    const {book, open} = player()
    assert.equal(book.today, false)
    assert.equal(book.record('long', 0)!.played, 0)
    assert.equal(book.record(kind, 0)!.played, 1, kind)
    assert.equal(book.today, true)
    assert.equal(book.record(kind, 0)!.played, 0)
    assert.equal(open().record('fly', 0)!.played, 0, 'nor after a reload')
  }
})
test('two tabs share one day, and days away cost nothing', () => {
  const {book, open, clock} = player(),
    other = open()
  assert.equal(book.record('fly', 0)!.played, 1)
  assert.equal(other.record('fly', 0)!.played, 0)
  clock.at += 30 * DAY
  assert.equal(other.today, false)
  assert.equal(other.record('fly', 0)!.played, 2)
  assert.equal(book.record('fly', 0)!.played, 0)
})
test('the day changes at midnight where the player is', () => {
  const {book, clock} = player(null, Date.parse('2026-12-31T07:30:00Z'), 480)
  book.record('fly', 0)
  clock.at += 0.4 * HOUR
  assert.equal(book.today, true)
  clock.at += 0.2 * HOUR
  assert.equal(book.today, false)
  const tokyo = player(null, Date.parse('2026-12-30T14:30:00Z'), -540)
  tokyo.book.record('fly', 0)
  tokyo.clock.at += HOUR
  assert.equal(tokyo.book.today, false)
})
test('older saves: each finished hunt was a day, any catch at all makes one, and an empty save none', () => {
  const save = (stats: Partial<Stats>) => ({stats, training: [], title: 0, day: 3, progress: 0, spar: 0})
  assert.deepEqual(
    [{catches: 40, days: 4}, {catches: 2, days: 0}, {rescues: 1}, {catches: 0, days: 2}, {catches: 0, days: 0}].map(
      s => player(save(s)).book.stats.played,
    ),
    [4, 1, 1, 2, 0],
  )
  const {book, open} = player(save({catches: 40, days: 4}))
  assert.equal(book.record('fly', 0)!.played, 5)
  assert.equal(open().stats.played, 5)
})
test('who has caught a fly today before the update gets the second day tomorrow, not at once', () => {
  const at = Date.parse('2026-12-30T12:00:00Z'),
    {book, clock} = player(
      {stats: {catches: 3, days: 0}, training: [], title: 0, day: Math.floor(at / DAY), progress: 3, spar: 0},
      at,
    )
  assert.deepEqual([book.stats.played, book.today, book.record('fly', 0)!.played], [1, true, 0])
  clock.at += DAY
  assert.equal(book.record('fly', 0)!.played, 2)
})
test('a finished hunt after that is not a second day', () => {
  const {book, open} = player()
  for (let i = 0; i < 12; i++) book.record('air', 0)
  assert.deepEqual([open().stats.days, open().stats.played], [book.stats.days, 1])
})
test('a clock that ran ahead does not close the days for good', () => {
  const {book, open, clock} = player()
  clock.at += 400 * DAY
  book.record('fly', 0)
  clock.at -= 400 * DAY
  const later = open()
  assert.equal(later.today, false)
  assert.equal(later.record('fly', 0)!.played, 2)
  assert.equal(later.today, true)
})
test('the reward is paid in one piece, and can be worth two levels', () => {
  const ups: (number | undefined)[] = [],
    skills = createSkills({
      storage() {
        throw Error()
      },
      changed: up => ups.push(up),
    })
  skills.gain('fly')
  skills.gain('day', times(2))
  assert.deepEqual([skills.xp, skills.level, skills.free], [60, 3, 2])
  skills.gain('day', times(7))
  assert.deepEqual([skills.xp, ups], [235, [1, 1, 3]])
})

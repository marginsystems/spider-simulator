import test from 'node:test'
import assert from 'node:assert/strict'
import {within, greeting} from '../src/goals.ts'
import {createSkills, levels} from '../src/skills.ts'
import {createTrials} from '../src/trials.ts'
import {createJournal} from '../src/journal.ts'
import {coat} from '../src/coats.ts'
import type {Goal, GoalKind} from '../src/goals.ts'

const DAY = 86400000,
  rush = 6 * 3000 * DAY + 3 * 3600_000
const store = () => {
  const all: Record<string, string> = {}
  return () => ({
    getItem: (k: string) => all[k] ?? null,
    setItem: (k: string, v: string) => {
      all[k] = v
    },
  })
}
function player() {
  let at = rush
  const now = () => at,
    offset = () => 0
  const storage = store(),
    skills = createSkills({storage}),
    trials = createTrials({storage}),
    book = createJournal({storage, now, offset})
  let caught = 0
  return {
    skills,
    trials,
    book,
    sleep(n = 1) {
      at += n * DAY
      book.refresh()
    },
    fly(n = 1, air = false) {
      while (n--) {
        trials.catch({caught: ++caught, combo: 1, score: 100}, air)
        skills.gain(air ? 'air' : 'fly')
        if (book.record(air ? 'air' : 'fly', 0)!.completed) skills.gain('daily')
        trials.progress(book.stats)
      }
    },
    get goals() {
      return within({skills, trials, daily: book.daily, played: book.stats.played, today: book.today, name})
    },
  }
}
const name = (n: number) => coat(n).name,
  of = (g: {list: Goal[]}, kind: GoalKind) => g.list.find(x => x.kind === kind)!

test('before the first fly everything begins with one', () => {
  const {list, line} = player().goals
  assert.deepEqual(
    list.map(g => g.kind),
    ['level', 'coat', 'daily'],
  )
  assert.match(line, /^Catch a fly/)
  assert.equal(of({list}, 'level').task, 'Reach level 2')
  assert.equal(of({list}, 'daily').task, 'Today: catch 4 flies')
})
test('it names the nearest one, and how far it is', () => {
  const p = player()
  p.fly(3)
  p.skills.spend('spring')
  const g = p.goals
  assert.equal(g.line, 'One more fly to level 3.')
  assert.deepEqual([of(g, 'level').value, of(g, 'level').goal], [20, 25])
  assert.deepEqual([of(g, 'daily').value, of(g, 'daily').goal, of(g, 'daily').gives], [3, 4, '+25 XP'])
})
test('a skill point that waits is said first', () => {
  const p = player()
  p.fly()
  const g = p.goals
  assert.equal(of(g, 'level').task, 'A skill point to use')
  p.fly(3)
  assert.equal(of(p.goals, 'level').task, '2 skill points to use')
})
test('the first catch opens tomorrow, and a finished hunt makes room for it', () => {
  const p = player()
  assert.equal(of(p.goals, 'day'), undefined, 'nothing is promised to who has not played yet')
  p.fly()
  const d = of(p.goals, 'day')
  assert.deepEqual(
    [d.task, d.count, d.gives, d.value, d.goal, d.line],
    ['Tomorrow: Moonveil coat', '+50 XP', 'Day 1 of 7  ·  Sun crown coat on day 7', 1, 7, ''],
  )
  assert.ok(of(p.goals, 'daily'))
  p.fly(3)
  assert.deepEqual(
    p.goals.list.map(g => g.kind),
    ['level', 'coat', 'day'],
  )
})
test('on another day the reward comes first, however many days were skipped', () => {
  const p = player()
  p.fly(2)
  p.skills.spend('spring')
  p.sleep(9)
  const g = p.goals,
    d = of(g, 'day')
  assert.equal(g.line, 'Day 2: catch a fly for the Moonveil coat and +50\u00a0XP.')
  assert.deepEqual(
    [d.task, d.count, d.gives],
    ['Day 2: catch a fly', '+50 XP', 'Moonveil coat  ·  Sun crown coat on day 7'],
  )
  p.fly()
  assert.deepEqual([of(p.goals, 'day').task, of(p.goals, 'day').count], ['Tomorrow: day 3', '+75 XP'])
  assert.ok(p.trials.earned(14))
  for (let day = 3; day <= 9; day++) {
    p.sleep()
    assert.match(p.goals.line, new RegExp('^Day ' + day + ': catch a fly for '))
    p.fly()
  }
  assert.ok(p.trials.earned(15))
  assert.deepEqual(
    [of(p.goals, 'day').task, of(p.goals, 'day').count, of(p.goals, 'day').gives, of(p.goals, 'day').value],
    ['Tomorrow: day 10', '+175 XP', 'Day 9  ·  Every day you play counts', 7],
  )
})
test('the start screen greets only who comes back on another day', () => {
  assert.equal(greeting({played: 0, today: false, name}), '')
  assert.equal(greeting({played: 3, today: true, name}), '')
  assert.equal(greeting({played: 6, today: false, name}), 'Day 7: catch a fly for the Sun crown coat and +175\u00a0XP.')
  assert.equal(greeting({played: 2, today: false, name}), 'Day 3: catch a fly for +75\u00a0XP.')
})
test('there is always something to say, also for who has everything', () => {
  const p = player()
  for (let n = 0; n < 400; n++) {
    const {list, line} = p.goals
    assert.ok(line.length > 8 && line.length < 64 && !/undefined|NaN/.test(line), n + ': ' + line)
    for (const g of list) {
      assert.ok(g.value >= 0 && g.value <= g.goal && g.goal > 0, JSON.stringify(g))
      assert.ok(!/undefined|NaN/.test(g.task + g.gives + (g.count ?? '')))
    }
    p.fly(1, n % 3 === 0)
    if (n % 5 === 0) p.skills.spend((['spring', 'grip', 'mend'] as const)[n % 3])
    if (n % 7 === 0) {
      p.trials.dodge(0)
      p.trials.land(0.1)
      p.trials.progress({hits: n, played: n})
      p.sleep(n % 2)
    }
  }
  assert.equal(p.skills.level, levels.length)
  assert.match(of(p.goals, 'level').task, /^Reach star|skill point/)
})
test('hits and rescues count for the hunt of the day, whichever way is further along', () => {
  const p = player(),
    {hits} = p.book.daily
  for (let i = 1; i < hits; i++) p.book.record('hit', 0)
  const d = of(p.goals, 'daily')
  assert.deepEqual([d.task, d.value, d.goal], ['Today: hit or rescue rivals', hits - 1, hits])
  assert.equal(d.line, `Today’s hunt: ${hits - 1} of ${hits} done.`)
  const alone = of(
    within({skills: p.skills, trials: p.trials, daily: p.book.daily, played: 0, today: false, solo: true, name}),
    'daily',
  )
  assert.deepEqual([alone.task, alone.value, alone.goal], ['Today: catch 4 flies', 0, 4])
})

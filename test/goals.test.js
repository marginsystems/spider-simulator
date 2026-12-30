// What the pause says is within reach.
import test from 'node:test'
import assert from 'node:assert/strict'
import {within} from '../src/goals.js'
import {createSkills, levels} from '../src/skills.js'
import {createTrials} from '../src/trials.js'
import {createJournal} from '../src/journal.js'
import {coat} from '../src/coats.js'

const DAY = 86400000, rush = 6 * 3000 * DAY + 3 * 3600_000 // a day of "Catch 4 flies", at three in the morning
const store = () => { const all = {}; return () => ({getItem: k => all[k] ?? null, setItem: (k, v) => { all[k] = v }}) }
function player() {
  const storage = store(), skills = createSkills({storage}), trials = createTrials({storage}), book = createJournal({storage, now: () => rush}); let caught = 0
  return {skills, trials, book, fly(n = 1, air = false) { while (n--) { trials.catch({caught: ++caught, combo: 1, score: 100}, air); skills.gain(air ? 'air' : 'fly'); if (book.record(air ? 'air' : 'fly', 0).completed) skills.gain('daily'); trials.progress(book.stats) } },
    get goals() { return within({skills, trials, daily: book.daily, days: book.stats.days, name: n => coat(n).name, now: rush}) }}
}
const of = (g, kind) => g.list.find(x => x.kind === kind)

test('before the first fly everything begins with one', () => {
  const {list, line} = player().goals; assert.deepEqual(list.map(g => g.kind), ['level', 'coat', 'daily']); assert.match(line, /^Catch a fly/); assert.equal(of({list}, 'level').task, 'Reach level 2'); assert.equal(of({list}, 'daily').task, 'Today: catch 4 flies')
})
test('it names the nearest one, and how far it is', () => {
  const p = player(); p.fly(3); p.skills.spend('spring'); const g = p.goals; assert.equal(g.line, 'One more fly to level 3.'); assert.deepEqual([of(g, 'level').value, of(g, 'level').goal], [20, 25])
  assert.deepEqual([of(g, 'daily').value, of(g, 'daily').goal, of(g, 'daily').gives], [3, 4, '+25 XP'])
})
test('a skill point that waits is said first', () => { const p = player(); p.fly(); const g = p.goals; assert.equal(of(g, 'level').task, 'A skill point to use'); p.fly(3); assert.equal(of(p.goals, 'level').task, '2 skill points to use') })
test('after the hunt of the day it says when the next one opens and what it leads to', () => {
  const p = player(); p.fly(4); const d = of(p.goals, 'daily'); assert.equal(d.gives, 'Next in 21 h'); assert.deepEqual([d.value, d.goal], [1, 3]); assert.equal(d.tail, coat(14).name + ' coat at 3')
})
test('there is always something to say, also for who has everything', () => {
  const p = player(); for (let n = 0; n < 400; n++) { const {list, line} = p.goals; assert.ok(line.length > 8 && line.length < 64 && !/undefined|NaN/.test(line), n + ': ' + line); for (const g of list) { assert.ok(g.value >= 0 && g.value <= g.goal && g.goal > 0, JSON.stringify(g)); assert.ok(!/undefined|NaN/.test(g.task + g.gives + (g.tail ?? ''))) } p.fly(1, n % 3 === 0); if (n % 5 === 0) p.skills.spend(['spring', 'grip', 'mend'][n % 3]); if (n % 7 === 0) { p.trials.dodge(0); p.trials.land(.1); p.trials.progress({hits: n, days: n}) } }
  assert.equal(p.skills.level, levels.length); assert.match(of(p.goals, 'level').task, /^Reach star|skill point/)
})
test('hits and rescues count for the hunt of the day, whichever way is further along', () => {
  const p = player(), {hits} = p.book.daily; for (let i = 1; i < hits; i++) p.book.record('hit', 0)
  const d = of(p.goals, 'daily'); assert.deepEqual([d.task, d.value, d.goal], ['Today: hit or rescue rivals', hits - 1, hits]); assert.equal(d.line, `Today’s hunt: ${hits - 1} of ${hits} done.`)
  const alone = of(within({skills: p.skills, trials: p.trials, daily: p.book.daily, days: 0, solo: true, name: n => coat(n).name, now: rush}), 'daily'); assert.deepEqual([alone.task, alone.value, alone.goal], ['Today: catch 4 flies', 0, 4])
})

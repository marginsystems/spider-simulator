// What is within reach when somebody stops: the next level, the next coat and today's hunt, each with what it brings. The pause is
// where most visits end, so this is the place to say what one more minute is good for. `within` is plain, createGoals draws it.
import {$, swap} from './hud.js'
import {levels, starXP, XP} from './skills.js'
import {untilNext} from './journal.js'
import {REMIX} from './remix.config.js'

const [one, many] = REMIX.texts.prey, single = one.replace(/^an? /, '')
const more = n => n === 1 ? 'One more ' + single : n + ' more ' + many
const small = s => s[0].toLowerCase() + s.slice(1)
// How long the rest of it takes, counted in flies. What nobody can finish in one sitting comes last.
const EFFORT = {catches: 1, air: 1.6, landings: .4, long: .8, combo: 2, notes: 1, dodges: 1.5, hits: 1.5, haul: 1, days: 99}
const effort = ({key, goal}, value) => (goal - value) * (EFFORT[key] ?? 3 / goal)

// {level, coat, daily}: {task, gives, value, goal, left}, and `line`, the nearest of them in one sentence. A coat may be missing: they can all be earned.
// `solo`: nobody is there to be hit, so the hunt of the day can only be done with flies.
export function within({skills, trials, daily, days, name, solo = false, now = Date.now()}) {
  const {level: at, xp, free, toStar, stars} = skills, top = at === levels.length, need = top ? toStar : levels[at] - xp, flies = Math.ceil(need / XP.fly), list = []
  const next = top ? 'star ' + (stars + 1) : 'level ' + (at + 1)
  list.push(free ? {kind: 'level', task: free === 1 ? 'A skill point to use' : free + ' skill points to use', gives: 'Choose a skill', value: 1, goal: 1, left: Infinity}
    : {kind: 'level', task: 'Reach ' + next, gives: top ? 'A star by your name' : '+1 skill point', value: top ? starXP - toStar : xp - levels[at - 1], goal: top ? starXP : levels[at] - levels[at - 1], unit: ' XP', left: flies, line: xp ? `${more(flies)} to ${next}.` : `Catch ${one} to reach ${next}.`})
  const t = trials.focus()
  if (t && t.key !== 'days') {
    const way = trials.route(t), value = trials.value(way), rest = way.goal - value
    list.push({kind: 'coat', task: way.task, gives: name(t.coat) + ' coat', value, goal: way.goal, left: effort(way, value), line: way.key === 'catches' && value ? `${more(rest)} for the ${name(t.coat)} coat.` : `${way.task} for the ${name(t.coat)} coat.`})
  }
  const prize = [[3, 14], [10, 15], [30, 0]].find(([n]) => n > days), reward = prize && (prize[1] ? name(prize[1]) + ' coat' : 'Legend title')
  // Hits and rescues finish the hunt of the day as well. Whichever of the two ways is further along is the one shown.
  const spar = !solo && daily.spar * daily.goal > daily.progress * daily.hits, way = spar ? {key: 'hits', goal: daily.hits, task: 'Hit or rescue rivals'} : daily, done = spar ? daily.spar : daily.progress
  if (!daily.complete) list.push({kind: 'daily', task: 'Today: ' + small(way.task), gives: '+' + XP.daily + ' XP', value: done, goal: way.goal, left: effort(way, done) + .5, line: done ? `Today’s hunt: ${done} of ${way.goal} done.` : `Today’s hunt: ${small(way.task)}.`})
  else list.push({kind: 'daily', task: 'Today’s hunt is done', gives: 'Next in ' + untilNext(now), value: prize ? days : 1, goal: prize ? prize[0] : 1, tail: reward && reward + ' at ' + prize[0], left: Infinity})
  const near = list.filter(g => g.line).sort((a, b) => a.left - b.left)[0]
  return {list, line: near?.line ?? list[0].task + '.'}
}

export function createGoals({skills, trials, profile, name, open}) {
  const box = $('#goals'), rows = {}
  for (const kind of ['level', 'coat', 'daily']) {
    const b = document.createElement('button'); b.innerHTML = '<span></span><b></b><small></small><i class="bar"><i></i></i>'; b.onclick = open[kind]; box.append(b)
    rows[kind] = {b, task: b.querySelector('span'), count: b.querySelector('b'), gives: b.querySelector('small'), fill: b.querySelector('.bar i')}
  }
  const read = () => within({skills, trials, daily: profile.daily, days: profile.days, solo: profile.solo, name})
  return {
    get line() { return read().line },
    // Called when the pause opens, and when somebody comes back to it from one of the pages: a point may be spent by then.
    draw() {
      const {list, line} = read()
      Object.entries(rows).forEach(([kind, r]) => {
        const g = list.find(g => g.kind === kind); r.b.hidden = !g; if (!g) return
        swap(r.task, g.task); swap(r.count, g.goal > 1 ? g.value + ' / ' + g.goal + (g.unit ?? '') : ''); swap(r.gives, g.tail ? g.gives + '  ·  ' + g.tail : g.gives)
        r.fill.style.transform = 'scaleX(' + g.value / g.goal + ')'
      })
      return line
    },
    show(on) { box.classList.toggle('show', on) }
  }
}

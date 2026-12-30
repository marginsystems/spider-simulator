// The rules of a round: the clock, the score and when the swatter comes. Nothing here knows about the page, the sound
// or the camera. It works on a plain object, `g`, and says what happened, so it can be tested and run anywhere.
import {MathUtils} from 'three'
import {REMIX} from './remix.config.js'
import {BLOWS, blank as untried} from './search.js'
const {clamp, lerp, damp} = MathUtils, {round: rule, swatter} = REMIX
export const ROUND = rule.seconds, DODGE = rule.dodgePoints, NERVE = rule.nervePoints, LESSON = rule.lessonSeconds // seconds; points for a swat that just missed; points for sitting still while it is looked for; seconds a first round teaches at most

// How every round starts.
export const blank = () => ({next: 0, under: 0, time: ROUND, score: 0, combo: 0, comboTime: 0, caught: 0, topCombo: 0, idle: 0, onTable: 0, attack: 0, over: 0, slow: 1, grey: 0, shake: 0, elapsed: 0, spooked: 0, tick: 0, film: 1, calm: 0, told: 0, falls: 0, look: 0, seen: 0, walked: 0, longest: 0, fresh: 0, sent: false, reason: '', search: untried(), held: 0, paid: -1})

// A fly is caught, `far` metres from where the leap began. One caught in the air counts more.
export function take(g, air, far) {
  g.combo = Math.min(rule.comboMost, g.combo + 1); g.comboTime = rule.comboSeconds; g.topCombo = Math.max(g.topCombo, g.combo); g.caught++
  const points = rule.points * g.combo * (air ? rule.airTimes : 1); g.score += points; g.time = Math.min(ROUND, g.time + rule.secondsPerCatch); g.slow = air ? .2 : .7
  const record = air && far > Math.max(.05, g.longest + .001); if (air) g.longest = Math.max(g.longest, far)
  return {points, record}
}
// The clock waits while the first round teaches.
export function run(g, dt) {
  if (!g.lesson || g.lesson > LESSON) { g.elapsed += dt; g.time -= dt }
  g.slow = damp(g.slow, 1, 5, dt)
  const lapsed = g.combo > 0 && (g.comboTime -= dt) <= 0; if (lapsed) g.combo = 0
  const shown = Math.max(0, Math.ceil(g.time)), ticked = shown !== g.tick; g.tick = shown
  return {lapsed, ticked, shown, late: shown <= 10, out: g.time <= 0}
}
// After the end time runs slow and the colour goes. True once it is time for the results.
export function fade(g, real, dt) {
  const swat = g.reason !== 'time'; g.over += real
  g.slow = damp(g.slow, swat ? g.over < .35 ? .4 : 1 : .25, 6, real); g.grey = damp(g.grey, .75, 2.4, dt)
  return g.over > (swat ? 3.2 : 2.4)
}
// The swatter goes for spiders that hang around in one spot, sooner and faster as the round goes on.
// Gives back how fast it comes, or 0. `reach()` says whether it could hit the spider where it is now.
export function hunted(g, dt, pos, reach) {
  if (pos.distanceTo(g.nest) > .16) { g.nest.copy(pos); g.onTable = 0 } else g.onTable += dt
  g.attack -= dt
  const patience = lerp(...swatter.patience, clamp(g.elapsed / 90, 0, 1))
  if (g.elapsed <= swatter.firstSeconds || g.attack > 0 || g.onTable <= patience || !reach()) return 0
  g.attack = lerp(...swatter.rest, clamp(g.elapsed / 90, 0, 1)); return lerp(...swatter.speed, clamp(g.elapsed / 110, 0, 1))
}
// A blind blow came down and it did not move. After the last one of a search that is worth something: the first time in a life, and
// again after each fly, so nobody gets rich by staying there. Gives back the points, 0 for none, or nothing while the search goes on.
export function held(g) {
  if (++g.held < BLOWS) return null
  g.held = 0; if (g.caught <= g.paid) return 0
  g.paid = g.caught; g.score += NERVE; return NERVE
}
// They saw it run out in the middle of a search: the next blow is for it.
export function spotted(g, pos) { g.nest.copy(pos); g.onTable = 1e3; g.attack = Math.min(g.attack, .4) }

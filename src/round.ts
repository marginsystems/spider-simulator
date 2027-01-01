import {MathUtils} from 'three'
import {REMIX} from './remix.config.ts'
import {BLOWS, blank as untried} from './search.ts'
import type {Vector3} from 'three'
import type {Prey} from './hunt.ts'
import type {Note} from './notes.ts'
import type {Search} from './search.ts'
type Span = [early: number, late: number]
const {clamp, lerp, damp} = MathUtils,
  {round: rule, swatter} = REMIX
export const ROUND = rule.seconds,
  DODGE = rule.dodgePoints,
  NERVE = rule.nervePoints,
  LESSON = rule.lessonSeconds

export type Screen = 'loading' | 'menu' | 'play' | 'pause' | 'over' | 'notes' | 'coats' | 'spider'
export type Ending = '' | 'time' | 'swat' | 'fight'

export interface Round {
  next: number
  under: number
  time: number
  score: number
  combo: number
  comboTime: number
  caught: number
  topCombo: number
  idle: number
  onTable: number
  attack: number
  over: number
  slow: number
  grey: number
  shake: number
  elapsed: number
  spooked: number
  tick: number
  film: number
  calm: number
  told: number
  falls: number
  look: number
  seen: number
  walked: number
  longest: number
  fresh: 0 | Note
  sent: boolean
  reason: Ending
  search: Search
  held: number
  paid: number
}

export interface Game extends Round {
  screen: Screen
  note: number
  nest: Vector3
  coat: number
  tips: boolean
  title?: number
  nickname?: string
  mastery?: number[]
  free?: number
  from?: Screen
  had: number
  kept: boolean
  beat: number
  led: boolean
  stage: number
  still: number
  lesson?: number
  scared?: number
  prey?: Prey | null
  trail?: string
  signal?: number
  threat?: number
  hurt?: number
  wave?: number
  waves?: number | boolean
  cheer?: number
  watched?: number
  facing?: boolean
  pose?: number
  kin?: number
  met: number
}

export const blank = (): Round => ({
  next: 0,
  under: 0,
  time: ROUND,
  score: 0,
  combo: 0,
  comboTime: 0,
  caught: 0,
  topCombo: 0,
  idle: 0,
  onTable: 0,
  attack: 0,
  over: 0,
  slow: 1,
  grey: 0,
  shake: 0,
  elapsed: 0,
  spooked: 0,
  tick: 0,
  film: 1,
  calm: 0,
  told: 0,
  falls: 0,
  look: 0,
  seen: 0,
  walked: 0,
  longest: 0,
  fresh: 0,
  sent: false,
  reason: '',
  search: untried(),
  held: 0,
  paid: -1,
})

export function take(g: Round, air: boolean, far: number) {
  g.combo = Math.min(rule.comboMost, g.combo + 1)
  g.comboTime = rule.comboSeconds
  g.topCombo = Math.max(g.topCombo, g.combo)
  g.caught++
  const points = rule.points * g.combo * (air ? rule.airTimes : 1)
  g.score += points
  g.time = Math.min(ROUND, g.time + rule.secondsPerCatch)
  g.slow = air ? 0.2 : 0.7
  const record = air && far > Math.max(0.05, g.longest + 0.001)
  if (air) g.longest = Math.max(g.longest, far)
  return {points, record}
}
export function run(g: Round & Pick<Game, 'lesson'>, dt: number) {
  if (!g.lesson || g.lesson > LESSON) {
    g.elapsed += dt
    g.time -= dt
  }
  g.slow = damp(g.slow, 1, 5, dt)
  const lapsed = g.combo > 0 && (g.comboTime -= dt) <= 0
  if (lapsed) g.combo = 0
  const shown = Math.max(0, Math.ceil(g.time)),
    ticked = shown !== g.tick
  g.tick = shown
  return {lapsed, ticked, shown, late: shown <= 10, out: g.time <= 0}
}
export function fade(g: Round, real: number, dt: number) {
  const swat = g.reason !== 'time'
  g.over += real
  g.slow = damp(g.slow, swat ? (g.over < 0.35 ? 0.4 : 1) : 0.25, 6, real)
  g.grey = damp(g.grey, 0.75, 2.4, dt)
  return g.over > (swat ? 3.2 : 2.4)
}
export function hunted(g: Round & Pick<Game, 'nest'>, dt: number, pos: Vector3, reach: () => boolean) {
  if (pos.distanceTo(g.nest) > 0.16) {
    g.nest.copy(pos)
    g.onTable = 0
  } else g.onTable += dt
  g.attack -= dt
  const patience = lerp(...(swatter.patience as Span), clamp(g.elapsed / 90, 0, 1))
  if (g.elapsed <= swatter.firstSeconds || g.attack > 0 || g.onTable <= patience || !reach()) return 0
  g.attack = lerp(...(swatter.rest as Span), clamp(g.elapsed / 90, 0, 1))
  return lerp(...(swatter.speed as Span), clamp(g.elapsed / 110, 0, 1))
}
export function held(g: Round) {
  if (++g.held < BLOWS) return null
  g.held = 0
  if (g.caught <= g.paid) return 0
  g.paid = g.caught
  g.score += NERVE
  return NERVE
}
export function spotted(g: Round & Pick<Game, 'nest'>, pos: Vector3) {
  g.nest.copy(pos)
  g.onTable = 1e3
  g.attack = Math.min(g.attack, 0.4)
}

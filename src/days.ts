// @ts-nocheck
import {trials} from './trials.ts'
import {XP} from './skills.ts'

export const WEEK = 7
const coats = new Map(trials.filter(t => t.key === 'played').map(t => [t.goal, t.coat]))
export const times = day => (day < 2 ? 0 : Math.min(day, WEEK))
export const gift = day => ({xp: XP.day * times(day), coat: coats.get(day) || 0})
export const nextCoat = day => [...coats.keys()].sort((a, b) => a - b).find(d => d > day) || 0
export function brings(day, name) {
  const {xp, coat} = gift(day)
  return coat ? `the ${name(coat)} coat and +${xp}\u00a0XP` : `+${xp}\u00a0XP`
}

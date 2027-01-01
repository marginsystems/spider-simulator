import {trials} from './trials.ts'
import {XP} from './skills.ts'

export const WEEK = 7
export type CoatName = (coat: number) => string
const coats = new Map(trials.filter(t => t.key === 'played').map((t): [number, number] => [t.goal, t.coat]))
export const times = (day: number) => (day < 2 ? 0 : Math.min(day, WEEK))
export const gift = (day: number) => ({xp: XP.day * times(day), coat: coats.get(day) || 0})
export const nextCoat = (day: number) => [...coats.keys()].sort((a, b) => a - b).find(d => d > day) || 0
export function brings(day: number, name: CoatName) {
  const {xp, coat} = gift(day)
  return coat ? `the ${name(coat)} coat and +${xp}\u00a0XP` : `+${xp}\u00a0XP`
}

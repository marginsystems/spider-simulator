// What a day of play brings. The first catch, hit or rescue of a day claims it, or a finished hunt. It grows up to the seventh day and stays there.
// Only days somebody played are counted, so a day away costs nothing.
import {trials} from './trials.js'
import {XP} from './skills.js'

export const WEEK = 7
const coats = new Map(trials.filter(t => t.key === 'played').map(t => [t.goal, t.coat]))
// The first day is for finding out what a spider can do. How often XP.day is paid, for skills.gain.
export const times = day => day < 2 ? 0 : Math.min(day, WEEK)
export const gift = day => ({xp: XP.day * times(day), coat: coats.get(day) || 0})
// The next day that brings a coat, after this one. 0 when they are all earned.
export const nextCoat = day => [...coats.keys()].sort((a, b) => a - b).find(d => d > day) || 0
// In words. `name` turns the number of a coat into its name. The space before XP never breaks, so a narrow phone keeps "+50 XP" on one line.
export function brings(day, name) {
  const {xp, coat} = gift(day)
  return coat ? `the ${name(coat)} coat and +${xp}\u00a0XP` : `+${xp}\u00a0XP`
}

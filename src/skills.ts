import type {Store} from './journal.ts'

export type Trait = 'spring' | 'grip' | 'mend'
export type Ranks = Record<Trait, number>
interface SkillOptions {
  storage?: () => Partial<Store>
  catches?: number
  changed?: (up?: number, star?: boolean) => void
}
interface Save {
  xp?: number
  extra?: number
  peace?: boolean
  ranks?: Partial<Ranks>
}

export const levels = [0, 10, 35, 75, 135, 220, 330, 475, 660, 900]
export const starXP = 500
const cap = levels.at(-1)!
export const XP = {fly: 10, air: 15, hit: 5, win: 25, rescue: 20, daily: 25, day: 25}
export type Gain = keyof typeof XP
export const traits: Trait[] = ['spring', 'grip', 'mend']
export const impact = (spring: number, grip: number) => (1 + 0.08 * spring) * (1 - 0.1 * grip)

const key = 'spider-skills-v1'
const integer = (n: number | undefined, limit: number) => (Number.isSafeInteger(n) && n! > 0 ? Math.min(n!, limit) : 0)

export function createSkills({storage = () => localStorage, catches = 0, changed = () => {}}: SkillOptions = {}) {
  let xp = integer(catches, 30) * XP.fly,
    extra = 0,
    peace = false,
    last: string | undefined
  const stars = () => Math.floor(extra / starXP)
  const level = () => levels.filter(n => xp >= n).length
  const ranks: Ranks = {spring: 0, grip: 0, mend: 0}
  const free = () => level() - 1 - ranks.spring - ranks.grip - ranks.mend
  function refresh(notify = true) {
    try {
      const raw = storage().getItem!(key)
      if (!raw || raw === last) return
      const saved = JSON.parse(raw) as Save | null
      if (!saved || typeof saved !== 'object') return
      last = raw
      xp = integer(saved.xp, cap)
      extra = xp === cap ? integer(saved.extra, 1e9) : 0
      peace = saved.peace === true
      for (const k of traits) ranks[k] = 0
      for (const k of traits) ranks[k] = integer(saved.ranks?.[k], Math.min(3, free()))
    } catch {
      return
    }
    if (notify) changed()
  }
  refresh(false)
  function save(up = 0, star = false) {
    try {
      const raw = JSON.stringify({xp, extra, ranks, peace})
      storage().setItem!(key, raw)
      last = raw
    } catch {}
    changed(up, star)
  }
  return {
    get level() {
      return level()
    },
    get novice() {
      return level() < 3
    },
    get xp() {
      return xp
    },
    get totalXP() {
      return xp + extra
    },
    get stars() {
      return stars()
    },
    get toStar() {
      return starXP - (extra % starXP)
    },
    get peace() {
      return peace
    },
    get free() {
      return free()
    },
    ranks,
    refresh,
    gain(kind: string, times = 1) {
      refresh()
      if (!Object.hasOwn(XP, kind)) return
      const before = level(),
        previous = stars(),
        total = xp + XP[kind as Gain] * times
      xp = Math.min(cap, total)
      extra = Math.min(1e9, extra + total - xp)
      save(level() - before, stars() > previous)
    },
    spend(k: Trait) {
      refresh()
      if (!traits.includes(k) || ranks[k] >= 3 || !free()) return
      ranks[k]++
      save()
    },
    refund() {
      refresh()
      for (const k of traits) ranks[k] = 0
      save()
    },
    peaceful(on: boolean) {
      refresh()
      peace = !!on
      save()
    },
  }
}

export type Skills = ReturnType<typeof createSkills>

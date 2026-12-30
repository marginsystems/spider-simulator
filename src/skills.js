// One spider across all its coats and lives. Only the local hunt can award XP.
export const levels = [0, 10, 35, 75, 135, 220, 330, 475, 660, 900]
export const starXP = 500 // No extra combat points after level 10.
const cap = levels.at(-1)
export const XP = {fly: 10, air: 15, hit: 5, win: 25, rescue: 20, daily: 25, day: 25}
export const traits = ['spring', 'grip', 'mend']
export const impact = (spring, grip) => (1 + .08 * spring) * (1 - .1 * grip)

const key = 'spider-skills-v1'
const integer = (n, limit) => Number.isSafeInteger(n) && n > 0 ? Math.min(n, limit) : 0

export function createSkills({storage = () => localStorage, catches = 0, changed = () => {}} = {}) {
  // Credit the catches the coat collection already knows, only on first use.
  let xp = integer(catches, 30) * XP.fly, extra = 0, peace = false, last
  const stars = () => Math.floor(extra / starXP)
  const level = () => levels.filter(n => xp >= n).length
  const ranks = {spring: 0, grip: 0, mend: 0}
  const free = () => level() - 1 - ranks.spring - ranks.grip - ranks.mend
  // A timed hunt and an open kitchen can be in different tabs. Re-read before
  // each change, even when a background tab hasn't seen its storage event yet.
  function refresh(notify = true) {
    try {
      const raw = storage().getItem(key)
      if (!raw || raw === last) return
      const saved = JSON.parse(raw)
      if (!saved || typeof saved !== 'object') return
      last = raw
      xp = integer(saved.xp, cap)
      extra = xp === cap ? integer(saved.extra, 1e9) : 0
      peace = saved.peace === true
      for (const k of traits) ranks[k] = 0
      for (const k of traits) ranks[k] = integer(saved.ranks?.[k], Math.min(3, free()))
    } catch { return }
    if (notify) changed()
  }
  refresh(false)
  // `up`: how many levels it went up, a day's reward can be worth two.
  function save(up = 0, star = false) {
    try {
      const raw = JSON.stringify({xp, extra, ranks, peace})
      storage().setItem(key, raw)
      last = raw
    } catch {}
    changed(up, star)
  }
  return {
    get level() { return level() },
    get novice() { return level() < 3 }, // a fly or two, in all lives together
    get xp() { return xp },
    get totalXP() { return xp + extra },
    get stars() { return stars() },
    get toStar() { return starXP - extra % starXP },
    get peace() { return peace },
    get free() { return free() },
    ranks, refresh,
    gain(kind, times = 1) {
      refresh()
      if (!Object.hasOwn(XP, kind)) return
      const before = level(), previous = stars(), total = xp + XP[kind] * times
      xp = Math.min(cap, total)
      extra = Math.min(1e9, extra + total - xp)
      save(level() - before, stars() > previous)
    },
    spend(k) {
      refresh()
      if (!traits.includes(k) || ranks[k] >= 3 || !free()) return
      ranks[k]++
      save()
    },
    refund() { refresh(); for (const k of traits) ranks[k] = 0; save() },
    peaceful(on) { refresh(); peace = !!on; save() }
  }
}

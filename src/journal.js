// A career belongs to the player, not the room. Only settled local outcomes
// advance it. In particular, never take another player's totals from a snapshot.
const KEY = 'spider-journal-v1', DAY = 86400000
export const mastery = 10
// The next hunt opens at midnight UTC, which is a different hour for everybody. Say how long that is.
export function untilNext(now) {
  const minutes = Math.ceil((DAY - now % DAY) / 60000)
  return [Math.floor(minutes / 60), minutes % 60].map((n, i) => n && n + (i ? ' min' : ' h')).filter(Boolean).join(' ')
}
// The day on the player's own calendar, so that "tomorrow" is what they call it. The hunt changes at the same moment for everybody, this does not.
const zone = t => new Date(t).getTimezoneOffset()
const count = n => Number.isSafeInteger(n) && n > 0 ? Math.min(1e9, n) : 0
const records = ['catches', 'air', 'hits', 'wins', 'rescues', 'liveWins', 'days', 'played'] // days: hunts of the day finished. played: days that counted, see days.js
const hunts = [
  ['Breakfast rush', 'catches', 4, 'Catch 4 flies', 2],
  ['On the wing', 'air', 2, 'Catch 2 in midair', 2],
  ['Long jumper', 'long', 5, 'Land 5 jumps of 6 cm', 3],
  ['Full house', 'catches', 6, 'Catch 6 flies', 3],
  ['Air show', 'air', 3, 'Catch 3 in midair', 2],
  ['Table tour', 'long', 4, 'Land 4 jumps of 6 cm', 2]
]
// Stable, one-based room IDs. Zero leaves the name unadorned.
export const titles = [
  ['Pouncer', 'hits', 1, 'Hit a rival'],
  ['Sky hunter', 'air', 5, '5 midair catches'],
  ['Duelist', 'liveWins', 1, 'Beat a live player'],
  ['Lifeguard', 'rescues', 1, 'Rescue a rival'],
  ['Regular', 'days', 3, '3 daily hunts'],
  ['Champion', 'wins', 10, 'Win 10 fights'],
  ['Shapeshifter', 'mastered', 3, 'Master 3 coats'],
  ['Legend', 'days', 30, '30 daily hunts']
].map(([name, key, goal, task], i) => ({id: i + 1, name, key, goal, task}))

export function createJournal({storage = () => localStorage, now = Date.now, offset = zone, catches = 0, air = 0, coats = 16} = {}) {
  const stats = Object.fromEntries(records.map(k => [k, 0]))
  stats.catches = count(catches)
  stats.air = count(air)
  const training = Array(coats).fill(0)
  let last, title = 0, day = -1, hunt, progress, spar, saved = true, on = null // the last day that counted as played
  const date = () => { const t = now(); return Math.floor((t - offset(t) * 60000) / DAY) }
  const open = () => on === null || date() > on
  function start(n, a, b) {
    day = n
    const [name, key, goal, task, hits] = hunts[n % hunts.length]
    hunt = {name, key, goal, task, hits}
    progress = Math.min(goal, count(a))
    spar = Math.min(hits, count(b))
  }
  const complete = () => progress === hunt.goal || spar === hunt.hits
  const earned = t => !!t && stats[t.key] >= t.goal
  const recount = () => { stats.mastered = training.filter(n => n === mastery).length }
  function refresh() {
    try {
      const raw = storage().getItem(KEY)
      if (raw && raw !== last) {
        const s = JSON.parse(raw)
        if (s && typeof s === 'object' && !Array.isArray(s)) {
          last = raw
          for (const k of records) stats[k] = Math.max(stats[k], count(s.stats?.[k]))
          // Before days were counted: every finished hunt was a day of its own, and any catch at all makes one.
          // It wrote down the hunt of the day with every catch, so a hunt of today says that today was one of them.
          if (s.stats && s.stats.played === undefined && ['catches', 'hits', 'rescues', 'days'].some(k => count(s.stats[k]))) {
            stats.played = Math.max(stats.played, count(s.stats.days), 1)
            if (s.day === Math.floor(now() / DAY)) on = Math.max(on ?? date(), date())
          }
          if (Number.isInteger(s.on) && s.on <= date() + 1) on = Math.max(on ?? s.on, s.on) // a clock that was wrong once must not close the days for good
          for (let i = 0; i < training.length; i++) training[i] = Math.min(mastery, Math.max(training[i], count(s.training?.[i])))
          recount()
          title = earned(titles[count(s.title) - 1]) ? s.title : 0
          if (Number.isInteger(s.day) && s.day >= 0 && s.day <= Math.floor(now() / DAY) && s.day >= day)
            start(s.day, s.progress, s.spar)
        }
      }
    } catch { saved = false }
    const today = Math.floor(now() / DAY)
    if (today > day) start(today, 0, 0)
  }
  function save() {
    try {
      const raw = JSON.stringify({stats, training, title, day, progress, spar, on})
      storage().setItem(KEY, raw)
      last = raw
      saved = true
    } catch { saved = false }
  }
  recount()
  refresh()
  return {
    stats, training, earned, refresh,
    get saved() { return saved },
    get title() { return title },
    get today() { return !open() }, // it counts already
    get daily() { return {...hunt, progress, spar, complete: complete()} },
    wear(id) {
      refresh()
      if (id !== 0 && (!Number.isInteger(id) || !earned(titles[id - 1]))) return
      title = id
      save()
    },
    record(kind, coat, live = false) {
      if (!['fly', 'air', 'hit', 'win', 'rescue', 'long'].includes(kind)) return
      refresh()
      const before = complete(), locked = titles.filter(t => !earned(t))
      const hit = kind === 'hit' || kind === 'win', caught = kind === 'fly' || kind === 'air'
      if (caught) stats.catches++
      if (hit) stats.hits++
      if (kind === 'win') { stats.wins++; if (live) stats.liveWins++ }
      if (kind === 'air') stats.air++
      if (kind === 'rescue') stats.rescues++
      let mastered = false
      if (kind !== 'long' && Number.isInteger(coat) && training[coat] < mastery) {
        mastered = ++training[coat] === mastery
        if (mastered) recount()
      }
      if (!before) {
        if (hunt.key === kind || (hunt.key === 'catches' && caught)) progress++
        if (hit || kind === 'rescue') spar++
        if (complete()) stats.days++
      }
      // Jumps alone make no day of play, unless they finished the hunt.
      const played = open() && (kind !== 'long' || !before && complete()) ? ++stats.played : 0
      if (played) on = date()
      if (kind !== 'long' || !before && hunt.key === 'long') save()
      return {completed: !before && complete(), unlocked: locked.filter(earned), mastered, played}
    }
  }
}

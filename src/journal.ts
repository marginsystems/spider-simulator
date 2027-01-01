const KEY = 'spider-journal-v1',
  DAY = 86400000
export const mastery = 10
export interface Store {
  getItem(key: string): string | null | undefined
  setItem(key: string, value: string): void
}
export type Deed = 'fly' | 'air' | 'hit' | 'win' | 'rescue' | 'long'
type HuntKey = 'catches' | 'air' | 'long'
type HuntRow = [name: string, key: HuntKey, goal: number, task: string, hits: number]
type Counter = (typeof records)[number]
export type Stats = Record<Counter | 'mastered', number>
type TitleRow = [name: string, key: keyof Stats, goal: number, task: string]
export interface Title {
  id: number
  name: string
  key: keyof Stats
  goal: number
  task: string
}
interface Hunt {
  name: string
  key: HuntKey
  goal: number
  task: string
  hits: number
}
export interface Daily extends Hunt {
  progress: number
  spar: number
  complete: boolean
}
interface SavedJournal {
  stats?: Partial<Record<Counter, number>>
  training?: number[]
  title?: number
  day?: number
  progress?: number
  spar?: number
  on?: number | null
}
interface JournalOptions {
  storage?: () => Store
  now?: () => number
  offset?: (time: number) => number
  catches?: number
  air?: number
  coats?: number
}
export function untilNext(now: number) {
  const minutes = Math.ceil((DAY - (now % DAY)) / 60000)
  return [Math.floor(minutes / 60), minutes % 60]
    .map((n, i) => n && n + (i ? ' min' : ' h'))
    .filter(Boolean)
    .join(' ')
}
const zone = (t: number) => new Date(t).getTimezoneOffset()
const count = (n?: number) => (Number.isSafeInteger(n) && n! > 0 ? Math.min(1e9, n!) : 0)
const records = ['catches', 'air', 'hits', 'wins', 'rescues', 'liveWins', 'days', 'played'] as const
const hunts: HuntRow[] = [
  ['Breakfast rush', 'catches', 4, 'Catch 4 flies', 2],
  ['On the wing', 'air', 2, 'Catch 2 in midair', 2],
  ['Long jumper', 'long', 5, 'Land 5 jumps of 6 cm', 3],
  ['Full house', 'catches', 6, 'Catch 6 flies', 3],
  ['Air show', 'air', 3, 'Catch 3 in midair', 2],
  ['Table tour', 'long', 4, 'Land 4 jumps of 6 cm', 2],
]
export const titles: Title[] = (
  [
    ['Pouncer', 'hits', 1, 'Hit a rival'],
    ['Sky hunter', 'air', 5, '5 midair catches'],
    ['Duelist', 'liveWins', 1, 'Beat a live player'],
    ['Lifeguard', 'rescues', 1, 'Rescue a rival'],
    ['Regular', 'days', 3, '3 daily hunts'],
    ['Champion', 'wins', 10, 'Win 10 fights'],
    ['Shapeshifter', 'mastered', 3, 'Master 3 coats'],
    ['Legend', 'days', 30, '30 daily hunts'],
  ] as TitleRow[]
).map(([name, key, goal, task], i) => ({id: i + 1, name, key, goal, task}))

export function createJournal({
  storage = () => localStorage,
  now = Date.now,
  offset = zone,
  catches = 0,
  air = 0,
  coats = 16,
}: JournalOptions = {}) {
  const stats = Object.fromEntries(records.map(k => [k, 0])) as Stats
  stats.catches = count(catches)
  stats.air = count(air)
  const training = Array<number>(coats).fill(0)
  let last: string | undefined,
    title = 0,
    day = -1,
    hunt: Hunt,
    progress: number,
    spar: number,
    saved = true,
    on: number | null = null
  const date = () => {
    const t = now()
    return Math.floor((t - offset(t) * 60000) / DAY)
  }
  const open = () => on === null || date() > on
  function start(n: number, a?: number, b?: number) {
    day = n
    const [name, key, goal, task, hits] = hunts[n % hunts.length]
    hunt = {name, key, goal, task, hits}
    progress = Math.min(goal, count(a))
    spar = Math.min(hits, count(b))
  }
  const complete = () => progress === hunt.goal || spar === hunt.hits
  const earned = (t?: Title) => !!t && stats[t.key] >= t.goal
  const recount = () => {
    stats.mastered = training.filter(n => n === mastery).length
  }
  function refresh() {
    try {
      const raw = storage().getItem(KEY)
      if (raw && raw !== last) {
        const s = JSON.parse(raw) as SavedJournal | null
        if (s && typeof s === 'object' && !Array.isArray(s)) {
          last = raw
          for (const k of records) stats[k] = Math.max(stats[k], count(s.stats?.[k]))
          if (
            s.stats &&
            s.stats.played === undefined &&
            (['catches', 'hits', 'rescues', 'days'] as const).some(k => count(s.stats![k]))
          ) {
            stats.played = Math.max(stats.played, count(s.stats.days), 1)
            if (s.day === Math.floor(now() / DAY)) on = Math.max(on ?? date(), date())
          }
          if (Number.isInteger(s.on) && s.on! <= date() + 1) on = Math.max(on ?? s.on!, s.on!)
          for (let i = 0; i < training.length; i++)
            training[i] = Math.min(mastery, Math.max(training[i], count(s.training?.[i])))
          recount()
          title = earned(titles[count(s.title) - 1]) ? s.title! : 0
          if (Number.isInteger(s.day) && s.day! >= 0 && s.day! <= Math.floor(now() / DAY) && s.day! >= day)
            start(s.day!, s.progress, s.spar)
        }
      }
    } catch {
      saved = false
    }
    const today = Math.floor(now() / DAY)
    if (today > day) start(today, 0, 0)
  }
  function save() {
    try {
      const raw = JSON.stringify({stats, training, title, day, progress, spar, on})
      storage().setItem(KEY, raw)
      last = raw
      saved = true
    } catch {
      saved = false
    }
  }
  recount()
  refresh()
  return {
    stats,
    training,
    earned,
    refresh,
    get saved() {
      return saved
    },
    get title() {
      return title
    },
    get today() {
      return !open()
    },
    get daily(): Daily {
      return {...hunt, progress, spar, complete: complete()}
    },
    wear(id: number) {
      refresh()
      if (id !== 0 && (!Number.isInteger(id) || !earned(titles[id - 1]))) return
      title = id
      save()
    },
    record(kind: Deed, coat: number, live = false) {
      if (!['fly', 'air', 'hit', 'win', 'rescue', 'long'].includes(kind)) return
      refresh()
      const before = complete(),
        locked = titles.filter(t => !earned(t))
      const hit = kind === 'hit' || kind === 'win',
        caught = kind === 'fly' || kind === 'air'
      if (caught) stats.catches++
      if (hit) stats.hits++
      if (kind === 'win') {
        stats.wins++
        if (live) stats.liveWins++
      }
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
      const played = open() && (kind !== 'long' || (!before && complete())) ? ++stats.played : 0
      if (played) on = date()
      if (kind !== 'long' || (!before && hunt.key === 'long')) save()
      return {completed: !before && complete(), unlocked: locked.filter(earned), mastered, played}
    },
  }
}

export type Journal = ReturnType<typeof createJournal>

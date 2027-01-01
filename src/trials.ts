import {REMIX} from './remix.config.ts'
import type {Store} from './journal.ts'

export type TrialKey =
  | 'catches'
  | 'landings'
  | 'air'
  | 'combo'
  | 'notes'
  | 'jump'
  | 'height'
  | 'inverted'
  | 'dodges'
  | 'score'
  | 'haul'
  | 'played'
  | 'hits'
export interface Route {
  key: TrialKey
  goal: number
  task: string
}
export interface Trial extends Route {
  coat: number
  tip: string
  alt?: Route | null
}
type Counts = Record<TrialKey, number>
interface SavedCoats {
  stats?: Partial<Counts> & {days?: number}
  worn?: number
  pin?: number
}
interface TrialsOptions {
  storage?: () => Store
  notes?: ReadonlySet<string>
  best?: number
  changed?: (unlocked: Trial[]) => void
}

const [one, many] = REMIX.texts.prey
export const trials: Trial[] = [
  {coat: 3, key: 'catches', goal: 1, task: 'Catch ' + one, tip: 'Creep close, crouch and let go.'},
  {coat: 4, key: 'landings', goal: 5, task: 'Land 5 jumps', tip: 'Jump in any direction and land on your feet.'},
  {coat: 2, key: 'air', goal: 3, task: 'Catch 3 in midair', tip: 'Aim at ' + one + ' from a few centimetres away.'},
  {coat: 7, key: 'combo', goal: 3, task: 'Reach a ×3 combo', tip: 'Catch the next one before the gold line runs out.'},
  {coat: 11, key: 'notes', goal: 8, task: 'Find 8 field notes', tip: 'Try spider vision, or stand still and watch.'},
  {coat: 9, key: 'jump', goal: 9, task: 'Jump 9 cm', tip: 'Hold for a big leap. Try jumping off a book.'},
  {coat: 10, key: 'height', goal: 10, task: 'Climb 10 cm high', tip: 'Walk up a tall object and stand on top.'},
  {coat: 8, key: 'inverted', goal: 1, task: 'Walk upside down', tip: 'Creep slowly over a rim to walk underneath.'},
  {coat: 5, key: 'dodges', goal: 2, task: 'Dodge 2 close swats', tip: 'Stay near the red mark, just outside its edge.'},
  {
    coat: 1,
    key: 'score',
    goal: 1500,
    task: 'Score 1,500 in one life',
    tip: REMIX.openKitchen ? 'Or beat a rival in the open kitchen.' : 'Chain catches and pounce from the air.',
  },
  {coat: 12, key: 'haul', goal: 8, task: 'Catch 8 in one life', tip: 'Keep moving so the swatter leaves you alone.'},
  {coat: 6, key: 'catches', goal: 30, task: 'Catch 30 ' + many, tip: 'Every catch counts, across all your lives.'},
  {
    coat: 13,
    key: 'air',
    goal: 12,
    task: 'Catch 12 in midair',
    tip: 'Aim at ' + one + ' from a few centimetres away.',
    alt: REMIX.openKitchen ? {key: 'hits', goal: 3, task: 'Land 3 hits on rivals'} : null,
  },
  {coat: 14, key: 'played', goal: 2, task: 'Play on 2 days', tip: 'Come back tomorrow and catch ' + one + '.'},
  {coat: 15, key: 'played', goal: 7, task: 'Play on 7 days', tip: 'Every day you play counts, even if you skip one.'},
]
export function queueRewards(queue: Trial[], unlocked: Trial[]) {
  for (const item of unlocked) {
    if (item.key === 'catches' && item.goal === 1) queue.unshift(item)
    else queue.push(item)
  }
}
const KEY = 'spider-coats-v1'
const limit = {} as Counts
for (const {key, goal, alt} of trials) {
  limit[key] = Math.max(limit[key] || 0, goal)
  if (alt) limit[alt.key] = alt.goal
}
const count = (key: TrialKey, n?: number) =>
  Number.isFinite(n) ? Math.min(limit[key], Math.max(0, Math.floor(n!))) : 0
export const trialFor = (n: number) => trials.find(t => t.coat === n)

export function createTrials({
  storage = () => localStorage,
  notes = new Set(),
  best = 0,
  changed = () => {},
}: TrialsOptions = {}) {
  let saved: SavedCoats | null | undefined
  try {
    saved = JSON.parse(storage().getItem(KEY) as string) as SavedCoats | null
  } catch {}
  const stats = {} as Counts
  for (const key of Object.keys(limit) as TrialKey[]) stats[key] = count(key, saved?.stats?.[key])
  stats.played = Math.max(stats.played, count('played', saved?.stats?.days))
  stats.notes = Math.max(stats.notes, count('notes', notes.size))
  stats.score = Math.max(stats.score, count('score', best))
  if (notes.has('grip')) stats.inverted = 1
  if (notes.has('high')) stats.height = 10
  if (notes.has('hear')) stats.dodges = Math.max(stats.dodges, 1)
  if (notes.has('many')) stats.haul = 8
  stats.catches = Math.max(stats.catches, stats.haul, stats.air, notes.has('ruler') ? 1 : 0)
  const value = (t: Route) => Math.min(stats[t.key], t.goal)
  const route = (t: Trial): Route => (t.alt && value(t.alt) * t.goal > value(t) * t.alt.goal ? t.alt : t)
  const done = (t: Trial) => {
    const best = route(t)
    return value(best) === best.goal
  }
  const earned = (n?: number) => n === 0 || trials.some(t => t.coat === n && done(t))
  const locked = (n?: number) => !!trialFor(n!) && !earned(n)
  let worn = earned(saved?.worn) ? saved!.worn! : 0,
    pin = locked(saved?.pin) ? saved!.pin! : 0
  const focus = () => trialFor(pin) || trials.find(t => !done(t))
  function save() {
    try {
      storage().setItem(KEY, JSON.stringify({stats, worn, pin}))
    } catch {}
  }
  function record(values: Partial<Counts>) {
    const updates = (Object.entries(values) as [TrialKey, number | undefined][]).filter(
      ([key, n]) => count(key, n) > stats[key],
    )
    if (!updates.length) return
    const before = focus(),
      previous = before && value(route(before))
    const unfinished = trials.filter(t => !done(t))
    for (const [key, n] of updates) stats[key] = count(key, n)
    const unlocked = unfinished.filter(done)
    if (earned(pin)) pin = 0
    save()
    if (unlocked.length || (before && previous !== value(route(before)))) changed(unlocked)
  }
  return {
    value,
    route,
    earned,
    focus,
    get catches() {
      return stats.catches
    },
    get air() {
      return stats.air
    },
    get worn() {
      return worn
    },
    get total() {
      return trials.filter(done).length
    },
    wear(n: number) {
      if (earned(n)) {
        worn = n
        save()
      }
    },
    track(n: number) {
      if (locked(n)) {
        pin = n
        save()
      }
    },
    catch({caught, combo, score}: {caught: number; combo?: number; score?: number}, air: boolean) {
      record({catches: stats.catches + 1, air: stats.air + Number(air), haul: caught, combo, score})
    },
    progress({hits, air, played}: {hits?: number; air?: number; played?: number}) {
      record({hits, air, played})
    },
    land(metres: number) {
      record({landings: stats.landings + 1, jump: metres * 100})
    },
    find(notes: ReadonlySet<string>) {
      if (notes.size > stats.notes) record({notes: notes.size})
    },
    climb(y: number, upsideDown: boolean) {
      if (y * 100 >= stats.height + 1 || (upsideDown && !stats.inverted))
        record({height: y * 100, inverted: Number(upsideDown)})
    },
    dodge(score: number) {
      record({dodges: stats.dodges + 1, score})
    },
    score(n: number) {
      record({score: n})
    },
    win() {
      record({score: limit.score})
    },
  }
}

export type Trials = ReturnType<typeof createTrials>

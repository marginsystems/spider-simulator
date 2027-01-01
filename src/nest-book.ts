import {REMIX} from './remix.config.ts'
import type {Store} from './journal.ts'

type Mission = [action: string, goal: number, task: string, alternative?: string]
type Hung = 'hung' | 'moved' | 'swapped' | 'removed'
interface Locks {
  request<Result>(name: string, change: () => Result): Promise<Awaited<Result>>
}
interface SavedNest {
  day?: number
  wins?: number[]
  progress?: number[]
  places?: number[]
  fresh?: number[]
}
interface NestBookOptions {
  now?: () => number
  storage?: () => Store
  journey?: boolean
  locks?: () => Locks | undefined
}
interface Grip {
  from?: number
  expected?: number
}

export const NEST_KEY = 'spider-nest-v1'
export const treasures = [
  '',
  'Dewdrop',
  'Sugar crystal',
  'Bottle cap',
  'Coral button',
  'Satin bow',
  'Blue feather',
  'Wood sorrel',
  'Daisy',
  'Acorn',
  'Pearl earring',
  'Amber star',
  'Moonstone',
  'Golden bell',
]
const stops = [
  'floor',
  'spoon',
  'crack',
  'pipes',
  'silk',
  'beam',
  'vent',
  'garden',
  'curb',
  'lane',
  'rest',
  'lane2',
  'home',
  'reunion',
]
const [single, many] = REMIX.texts.prey
function plan(day: number, journey: boolean): Mission[] {
  const quick: Mission[] = [
    ['fly', 2, 'Catch 2 ' + many],
    ['long', 1, 'Jump 6 cm'],
    ['fly', 1, 'Catch ' + single],
  ]
  const trail: Mission[] = [
    ['floor', 1, 'Take the towel to the floor'],
    ['pipes', 1, 'Follow Pip to the pipes'],
    ['silk', 1, 'Find the silk spool past the pipes'],
    ['vent', 1, 'Follow Pip to the vent'],
  ]
  const challenge: Mission[] = [
    ['air', 2, 'Catch 2 in midair'],
    ['fly', 5, 'Catch 5 ' + many],
    ['long', 4, 'Land 4 jumps of 6 cm'],
    ['air', 3, 'Catch 3 in midair'],
    ['fly', 6, 'Catch 6 ' + many],
  ]
  const hard = challenge[day % challenge.length]
  if (journey) {
    hard[2] += ' or snare ' + single + ' on silk'
    hard.push('web')
  }
  return [quick[day % quick.length], journey ? trail[day % trail.length] : ['long', 2, 'Jump 6 cm twice'], hard]
}
const valid = (n: number | undefined, limit: number) => (Number.isSafeInteger(n) && n! > 0 && n! <= limit ? n! : 0)
const slots = () => Array<number>(6).fill(0)

async function exclusive<Result>(locks: () => Locks | undefined, change: () => Result) {
  let entered = false
  try {
    const manager = locks()
    if (manager)
      return await manager.request(NEST_KEY, () => {
        entered = true
        return change()
      })
  } catch (error) {
    if (entered) throw error
  }
  return change()
}

export function createNestBook({
  now = Date.now,
  storage = () => localStorage,
  journey = REMIX.openKitchen,
  locks = () => globalThis.navigator?.locks,
}: NestBookOptions = {}) {
  let day: number,
    tasks: Mission[],
    last: string | undefined,
    saved = true,
    places = slots(),
    wins = [0, 0, 0],
    progress: number[]
  let fresh: number[] = []
  function copies(id: number) {
    if (id === 1) return 1
    if (!valid(id, treasures.length - 1)) return 0
    const n = id - 2
    return Math.max(0, Math.ceil((wins[Math.floor(n / 4)] - (n % 4)) / 4))
  }
  function refresh() {
    const today = Math.max(0, Math.floor(now() / 86400000))
    if (day !== today) {
      day = today
      tasks = plan(day, journey)
      progress = [0, 0, 0]
    }
    try {
      const raw = storage().getItem(NEST_KEY)
      if (!raw || raw === last) return
      const old = JSON.parse(raw) as SavedNest | null
      if (!Array.isArray(old?.wins)) return
      wins = wins.map((won, i) => Math.max(won, valid(old.wins![i], 1e6)))
      if (old.day === today)
        progress = progress.map((n, i) => {
          const goal = tasks[i][1],
            value = valid(old.progress?.[i], goal)
          return value === goal && !wins[i] ? n : Math.max(n, value)
        })
      const left = treasures.map((_, i) => copies(i))
      places = slots().map((_, i) => {
        const id = valid(old.places?.[i], treasures.length - 1)
        return id && left[id]-- > 0 ? id : 0
      })
      fresh = Array.isArray(old.fresh)
        ? [...new Set(old.fresh.filter(id => valid(id, treasures.length - 1) > 1 && left[id] > 0))]
        : []
      last = raw
    } catch {
      saved = false
    }
  }
  function save() {
    try {
      const raw = JSON.stringify({day, progress, wins, places, fresh})
      storage().setItem(NEST_KEY, raw)
      last = raw
      saved = true
    } catch {
      saved = false
    }
  }
  function record(kind: string) {
    refresh()
    const rewards: number[] = []
    let changed = false
    tasks.forEach(([action, goal, , alternative], i) => {
      if (progress[i] === goal) return
      const trail = stops.indexOf(action)
      const bonus = alternative && kind === alternative
      if (
        !bonus &&
        kind !== action &&
        !(kind === 'air' && action === 'fly') &&
        !(trail >= 0 && stops.indexOf(kind) >= trail)
      )
        return
      changed = true
      progress[i] = bonus ? goal : progress[i] + 1
      if (progress[i] === goal) rewards.push(2 + 4 * i + (wins[i]++ % 4))
    })
    if (rewards.length) fresh = [...new Set([...rewards, ...fresh])]
    if (changed) save()
    return rewards
  }
  refresh()
  return {
    refresh,
    copies,
    record: (kind: string) => exclusive(locks, () => record(kind)),
    get day() {
      return day
    },
    get saved() {
      return saved
    },
    get places() {
      return places.slice()
    },
    get fresh() {
      return fresh.slice()
    },
    get total() {
      return wins.reduce((a, b) => a + b, 0)
    },
    get missions() {
      return tasks.filter(([, goal], i) => progress[i] === goal).length
    },
    get routes() {
      return tasks.map(([, goal, task], i) => {
        const value = progress[i],
          complete = value === goal
        return {task, goal, value, complete, prize: 2 + 4 * i + ((wins[i] + (complete ? 3 : 0)) % 4)}
      })
    },
    place: (index: number, id: number, {from, expected}: Grip = {}) =>
      exclusive(locks, (): Hung | false => {
        refresh()
        if (!Number.isInteger(index) || index < 0 || index >= places.length || places[index] === id) return false
        if (expected !== undefined && places[index] !== expected) return false
        let change: Hung = 'removed'
        if (from !== undefined) {
          if (!id || !Number.isInteger(from) || places[from] !== id) return false
          change = places[index] ? 'swapped' : 'moved'
          places[from] = places[index]
        } else if (id !== 0) {
          const owned = copies(id)
          if (!owned) return false
          if (places.filter(piece => piece === id).length >= owned) {
            change = 'moved'
            places[places.indexOf(id)] = 0
          } else change = 'hung'
          fresh = fresh.filter(item => item !== id)
        }
        places[index] = id
        save()
        return change
      }),
  }
}

export type NestBook = ReturnType<typeof createNestBook>

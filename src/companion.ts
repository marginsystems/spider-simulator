import type {Store} from './journal.ts'

const KEY = 'spider-companion-v1'
export const marks = ['Natural', 'Honey', 'Dew', 'Rose']
export const firsts = {
  fly: 'Caught a first fly',
  air: 'Caught a fly in midair',
  equipped: 'Chose a coat',
  decorated: 'Decorated the nest',
  mission: 'Brought home a treasure',
  dodge: 'Outran the swatter',
  floor: 'Followed Pip down the towel',
  garden: 'Reached the garden',
  reunion: 'Found Pip again',
  web: 'Hunted with silk',
  helped: 'Shared a web catch',
  rescue: 'Saved another spider',
}
export type First = keyof typeof firsts
interface SavedCompanion {
  name?: string
  mark?: number
  firsts?: Partial<Record<First, number>>
}
export function nickname(input?: string) {
  if (typeof input !== 'string') return ''
  const clean = input
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N} ’'-]/gu, '')
    .trim()
    .replace(/ +/g, ' ')
  const value = Array.from(clean).slice(0, 16).join('').trim()
  return /[\p{L}\p{N}]/u.test(value) ? value : ''
}
const markOf = (n?: number) => (Number.isInteger(n) && n! >= 0 && n! < marks.length ? n! : 0)

export function companion(storage: () => Store = () => localStorage, clock: () => number = Date.now) {
  let name = '',
    mark = 0,
    saved = true,
    last: string | undefined
  const memories = new Map<string, number>()
  function refresh() {
    try {
      const raw = storage().getItem(KEY)
      if (!raw || raw === last) return
      const data = JSON.parse(raw) as SavedCompanion | null
      name = nickname(data?.name)
      mark = markOf(data?.mark)
      for (const [key, date] of Object.entries(data?.firsts || {})) {
        if (Object.hasOwn(firsts, key) && Number.isSafeInteger(date) && date > 0 && date <= 8640000000000000)
          memories.set(key, date)
      }
      last = raw
    } catch {
      saved = false
    }
  }
  function save() {
    try {
      const raw = JSON.stringify({name, mark, firsts: Object.fromEntries(memories)})
      storage().setItem(KEY, raw)
      last = raw
      saved = true
    } catch {
      saved = false
    }
  }
  refresh()
  return {
    refresh,
    get name() {
      return name
    },
    get mark() {
      return mark
    },
    get saved() {
      return saved
    },
    get history() {
      return ([...memories] as [First, number][]).sort((a, b) => b[1] - a[1])
    },
    get personality() {
      const has = (k: First) => memories.has(k)
      return has('helped') || has('rescue')
        ? 'Kindhearted'
        : has('reunion') || has('garden')
          ? 'Adventurous'
          : has('web')
            ? 'Silk artist'
            : has('dodge')
              ? 'Fearless'
              : has('air')
                ? 'Acrobat'
                : has('decorated')
                  ? 'Nest builder'
                  : 'Curious'
    },
    choose(value: string, number: number) {
      refresh()
      name = nickname(value)
      mark = markOf(number)
      save()
    },
    remember(key: string) {
      if (!Object.hasOwn(firsts, key) || memories.has(key)) return
      refresh()
      if (memories.has(key)) return
      memories.set(key, clock())
      save()
    },
  }
}

export interface Fetching {
  onBytes?: (bytes: number) => void
  onWait?: (waits: boolean) => void
  whole?: number
  stall?: number
  quiet?: number
  rest?: number
  priority?: RequestPriority
}
export type Download = (url: string, options?: Fetching) => Promise<ArrayBuffer>
export interface Emptiable {
  byteLength: number
  transfer?(size: number): ArrayBuffer
}
interface Refusal extends Error {
  final?: boolean
}

const STALL = 20000,
  QUIET = 7000,
  TRIES = 8,
  REST = 1000
let flow = 0
const pause = (ms: number) => new Promise(r => setTimeout(r, ms))

export async function get(
  url: string,
  {
    onBytes = () => {},
    onWait = () => {},
    whole = 0,
    stall = STALL,
    quiet = QUIET,
    rest = REST,
    priority = 'auto',
  }: Fetching = {},
): Promise<ArrayBuffer> {
  let all = new Uint8Array(whole),
    size = 0,
    counted = 0,
    idle = 0,
    resume = true,
    odd = 0
  for (;;) {
    const before = counted,
      from: number = resume ? size : 0,
      stop = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const step = Math.min(quiet, stall)
    let silent = 0
    const wait = () => {
        const was = flow
        clearTimeout(timer)
        timer = setTimeout(() => {
          timer = setTimeout(() => {
            silent += step
            if (flow === was || silent >= stall) stop.abort(new Error('Nothing came in from ' + url))
            else wait()
          }, step / 2)
        }, step / 2)
      },
      watch = () => {
        silent = 0
        wait()
      }
    try {
      watch()
      const r = await fetch(url, {signal: stop.signal, priority, ...(from && {headers: {Range: `bytes=${from}-`}})})
      if (!r.ok)
        throw Object.assign(new Error(`${r.status} for ${url}`), {
          final: !from && r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429,
        })
      if (!from || r.status !== 206) size = 0
      const reader = r.body!.getReader()
      for (;;) {
        watch()
        const {done, value} = await reader.read()
        if (done) break
        flow++
        if (size + value.length > all.length) {
          const more = new Uint8Array(Math.max(size + value.length, all.length * 2))
          more.set(all.subarray(0, size))
          all = more
        }
        all.set(value, size)
        size += value.length
        if (size > counted) {
          if (counted === before) onWait(false)
          onBytes(size - counted)
          counted = size
        }
      }
      if (whole && size !== whole && size !== odd) {
        odd = from ? 0 : size
        size = 0
        throw new Error('Not the right size: ' + url)
      }
      return size === all.length ? all.buffer : all.slice(0, size).buffer
    } catch (e) {
      idle = counted > before ? 0 : idle + 1
      if ((e as Refusal).final || idle >= TRIES) throw e
      resume = !from || counted > before
      console.info('Asking again:', (e as Refusal).message)
      onWait(true)
      await pause(Math.min(8 * rest, rest * 2 ** idle))
    } finally {
      clearTimeout(timer)
    }
  }
}

export function downloads(limit: number): Download {
  const waiting: (() => void)[] = []
  let free = limit
  return async (url, options) => {
    if (free) free--
    else await new Promise<void>(resolve => waiting.push(resolve))
    try {
      return await get(url, options)
    } finally {
      if (waiting.length) waiting.shift()!()
      else free++
    }
  }
}

export const PIECE = 2 * 1024 * 1024
export const pieces = (size: number) => Math.ceil(size / PIECE),
  piece = (url: string, i: number) => url.replace(/(?=\.\w+$)/, '.' + i)
export async function getPieces(
  url: string,
  {whole, onWait = () => {}, hands = 3, download = get, ...how}: Fetching & {hands?: number; download?: Download},
) {
  if (!whole) throw new Error('Missing when the game was built: ' + url)
  const all = new Uint8Array(whole),
    left = Array.from({length: pieces(whole)}, (_, i) => i),
    late = new Set<number>()
  let failed = false
  await Promise.all(
    Array.from({length: hands}, async () => {
      while (left.length && !failed)
        try {
          const i = left.shift()!,
            size = Math.min(PIECE, whole - i * PIECE)
          const got: ArrayBuffer & Emptiable = await download(piece(url, i), {
            ...how,
            whole: size,
            onWait: w => {
              late[w ? 'add' : 'delete'](i)
              onWait(late.size > 0)
            },
          })
          if (got.byteLength !== size) throw new Error('Not the right size: ' + piece(url, i))
          all.set(new Uint8Array(got), i * PIECE)
          got.transfer?.(0)
        } catch (e) {
          failed = true
          throw e
        }
    }),
  )
  return all.buffer
}

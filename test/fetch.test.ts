import test from 'node:test'
import assert from 'node:assert/strict'
import {downloads, get} from '../src/fetch.ts'
import type {Fetching} from '../src/fetch.ts'

interface Step {
  cut?: number
  short?: number
  status?: number
  silent?: boolean
  dead?: boolean
}

console.info = () => {}
const FILE = Uint8Array.from({length: 1000}, (_, i) => i * 7)
function serve(plan: Step[], ranges = true) {
  const asked: number[] = []
  globalThis.fetch = async (url, {signal, headers} = {}) => {
    const step = plan[asked.length] || {},
      from = headers ? Number((headers as {Range: string}).Range.match(/\d+/)![0]) : 0
    asked.push(from)
    if (step.status) return new Response('', {status: step.status})
    if (step.dead) throw new TypeError('no network')
    let at = ranges ? from : 0
    const end = at + (step.cut ?? Infinity)
    return new Response(
      new ReadableStream({
        start(c) {
          signal!.addEventListener('abort', () => c.error(signal!.reason))
        },
        pull(c) {
          if (at >= end) {
            if (step.silent) return new Promise(() => {})
            c.error(new TypeError('cut off'))
            return
          }
          if (at >= (step.short ?? FILE.length)) {
            c.close()
            return
          }
          const next = Math.min(at + 100, end, FILE.length)
          c.enqueue(FILE.slice(at, next))
          at = next
        },
      }),
      {status: from && ranges ? 206 : 200},
    )
  }
  return asked
}
async function fetched(options?: Fetching) {
  let bytes = 0
  const waits: boolean[] = []
  const all = await get('x', {
    whole: 1000,
    stall: 40,
    rest: 1,
    onBytes: n => (bytes += n),
    onWait: w => waits.push(w),
    ...options,
  })
  assert.deepEqual(new Uint8Array(all), FILE)
  assert.equal(bytes, 1000)
  return waits
}

test('a cut download goes on from where it stopped', async () => {
  const asked = serve([{cut: 300}, {cut: 200}])
  await fetched()
  assert.deepEqual(asked, [0, 300, 500])
})
test('one that goes silent is asked for again, and the player is told', async () => {
  const asked = serve([{cut: 400, silent: true}])
  assert.deepEqual((await fetched()).slice(-2), [true, false])
  assert.deepEqual(asked, [0, 400])
})
test('while others still bring something a silent one stands in line, after that it is asked for again soon', async () => {
  const real: [url: string, at: number][] = [],
    t0 = performance.now()
  let over = 0
  ;(globalThis as {fetch: (url: string, init: RequestInit) => Promise<Response>}).fetch = async (url, {signal}) => {
    real.push([url, performance.now() - t0])
    if (url === 'silent' && real.filter(([u]) => u === url).length === 1)
      return new Promise((_, fail) => signal!.addEventListener('abort', () => fail(signal!.reason as Error)))
    let at = 0
    return new Response(
      new ReadableStream({
        async pull(c) {
          if (at >= FILE.length) {
            over ||= performance.now() - t0
            c.close()
            return
          }
          if (url === 'busy') await new Promise(r => setTimeout(r, 20))
          c.enqueue(FILE.slice(at, at + 100))
          at += 100
        },
      }),
    )
  }
  const how = {whole: 1000, quiet: 60, stall: 5000, rest: 1}
  await Promise.all([get('busy', how), get('silent', how)])
  const again = real.filter(([u]) => u === 'silent')[1][1]
  assert.ok(again > over && again < over + 1500, `asked again after ${again} ms, the other was there after ${over} ms`)
})
test('a timer that wakes before a queued response gives the download a chance to finish', async t => {
  const asked = serve([]),
    timers = new Set<() => void>()
  t.mock.method(globalThis, 'setTimeout', (fn: () => void) => {
    timers.add(fn)
    return fn
  })
  t.mock.method(globalThis, 'clearTimeout', (fn: () => void) => timers.delete(fn))
  const real = globalThis.fetch
  globalThis.fetch = (...args) => {
    const [wake] = timers
    timers.delete(wake)
    wake()
    assert.equal(args[1]!.signal!.aborted, false)
    return real(...args)
  }
  await fetched()
  assert.deepEqual(asked, [0])
  assert.equal(timers.size, 0)
})
test('queued downloads take a free slot in order, including after an error', async () => {
  const pending: ((response: Response) => void)[] = [],
    started: string[] = [],
    load = downloads(2)
  globalThis.fetch = url =>
    new Promise(resolve => {
      started.push(url as string)
      pending.push(resolve)
    })
  const a = load('a'),
    b = load('b'),
    c = load('c'),
    d = load('d')
  assert.deepEqual(started, ['a', 'b'])
  pending[0](new Response('', {status: 404}))
  await assert.rejects(a, /404/)
  assert.deepEqual(started, ['a', 'b', 'c'])
  pending[2](new Response(FILE))
  await c
  assert.deepEqual(started, ['a', 'b', 'c', 'd'])
  pending[1](new Response(FILE))
  pending[3](new Response(FILE))
  await Promise.all([b, d])
})
test('a server that cannot go on from the middle sends it all, and no byte counts twice', async () => {
  serve([{cut: 300}], false)
  await fetched()
})
test('one that refuses the middle is asked for all of it', async () => {
  const asked = serve([{cut: 300}, {status: 416}])
  await fetched()
  assert.deepEqual(asked, [0, 300, 0])
})
test('pieces that do not fit together are thrown away', async () => {
  const asked = serve([{cut: 300}]),
    real = globalThis.fetch
  let n = 0
  globalThis.fetch = async (...a) => {
    const r = await real(...a)
    return ++n === 2 ? new Response(FILE.slice(0, 50), {status: 206}) : r
  }
  await fetched()
  assert.equal(asked.at(-1), 0)
})
test('a missing file fails at once, a dead connection after eight tries', async () => {
  let asked = serve([{status: 404}])
  await assert.rejects(fetched())
  assert.equal(asked.length, 1)
  asked = serve(Array<Step>(9).fill({dead: true}))
  await assert.rejects(fetched())
  assert.equal(asked.length, 8)
})
test('one that ends early without saying so is asked for again', async () => {
  const asked = serve([{short: 600}])
  await fetched()
  assert.deepEqual(asked, [0, 0])
})
test('a file that is another size every time is taken as it is', async () => {
  const asked = serve([])
  await get('x', {whole: 1234, rest: 1})
  assert.deepEqual(asked, [0, 0])
})
test('a file whose size is not known, or longer than thought, comes whole', async () => {
  for (const whole of [undefined, 640]) {
    serve([])
    assert.deepEqual(new Uint8Array(await get('x', {whole, rest: 1})), FILE)
  }
})

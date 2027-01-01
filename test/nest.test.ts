import test from 'node:test'
import assert from 'node:assert/strict'
import {createNestBook, NEST_KEY, treasures} from '../src/nest-book.ts'
import {piece} from '../src/nest-art.ts'

const day = 86400000
function kitchen() {
  let at = 0
  const data = new Map<string, string>(),
    storage = () => ({
      getItem: (key: string) => data.get(key),
      setItem: (key: string, value: string) => data.set(key, value),
    })
  return {
    data,
    open: (journey = true) => createNestBook({storage, now: () => at, journey}),
    advance: (ms: number) => {
      at += ms
    },
  }
}

test('overlapping tabs serialize mission and decoration writes with the same lock', async () => {
  const s = kitchen(),
    pending: (() => void)[] = []
  const manager = {
    request<Result>(key: string, change: () => Result) {
      assert.equal(key, NEST_KEY)
      return new Promise<Awaited<Result>>(resolve => pending.push(() => resolve(change() as Awaited<Result>)))
    },
  }
  const options = {
    now: () => day,
    locks: () => manager,
    storage: () => ({
      getItem: (key: string) => s.data.get(key),
      setItem: (key: string, value: string) => s.data.set(key, value),
    }),
  }
  const a = createNestBook(options),
    b = createNestBook(options)
  const results = Promise.all([a.record('long'), b.record('long'), a.place(0, 1), b.record('pipes')])
  assert.equal(s.data.size, 0)
  assert.equal(pending.length, 4)
  for (const run of pending) run()
  assert.deepEqual(await results, [[2], [], 'hung', [6]])
  assert.equal(b.places[0], 1)
  assert.equal(b.total, 2)
  const sandbox = createNestBook({
    ...options,
    locks: () => {
      throw Error('opaque origin')
    },
  })
  assert.deepEqual(await sandbox.record('web'), [10])
})

test('a first pair of midair catches can finish two missions, just once across tabs', async () => {
  const s = kitchen(),
    a = s.open(),
    b = s.open()
  assert.deepEqual(await a.record('air'), [])
  assert.deepEqual(await b.record('air'), [2, 10])
  assert.deepEqual(await a.record('air'), [])
  assert.equal(a.missions, 2)
  assert.equal(a.total, 2)
  assert.deepEqual(await a.record('floor'), [6])
  assert.deepEqual(await b.record('reunion'), [])
  assert.deepEqual(
    b.routes.map(t => [t.complete, t.prize]),
    [
      [true, 2],
      [true, 6],
      [true, 10],
    ],
  )
  assert.equal(s.open().missions, 3)
  assert.equal(s.data.size, 1)
})

test('midnight UTC replaces partial missions. Missed days keep decorations and the next prize', async () => {
  const s = kitchen(),
    book = s.open()
  s.advance(day - 1)
  await book.record('fly')
  await book.record('floor')
  assert.ok(await book.place(1, 6))
  assert.equal(book.routes[0].value, 1)
  s.advance(1)
  book.refresh()
  assert.deepEqual(
    book.routes.map(t => t.value),
    [0, 0, 0],
  )
  assert.deepEqual(await book.record('long'), [2])
  assert.deepEqual(await book.record('spoon'), [])
  assert.deepEqual(await book.record('garden'), [7])
  s.advance(30 * day)
  const again = s.open()
  assert.equal(again.places[1], 6)
  assert.equal(again.missions, 0)
  assert.equal(again.total, 3)
  assert.deepEqual(
    again.routes.map(t => t.prize),
    [3, 8, 10],
  )
  assert.deepEqual(await again.record('web'), [10])
  assert.deepEqual(await again.record('web'), [])
})

test('the advertised web shortcut earns the challenge, never the exploration spool', async () => {
  const s = kitchen()
  s.advance(2 * day)
  const book = s.open()
  assert.match(book.routes[1].task, /silk spool/)
  assert.match(book.routes[2].task, /or snare a fly on silk/)
  assert.deepEqual(await book.record('web'), [10])
  assert.equal(book.routes[1].complete, false)
  assert.deepEqual(await book.record('silk'), [6])
  assert.doesNotMatch(s.open(false).routes[2].task, /snare/)
})

test('all routes can be finished solo every day. Extra copies fill separate knots', async () => {
  for (const journey of [false, true]) {
    const s = kitchen()
    for (let i = 0; i < 60; i++) {
      const book = s.open(journey)
      for (let n = 0; n < 6; n++) {
        await book.record('air')
        await book.record('long')
      }
      if (journey) await book.record('reunion')
      assert.equal(book.missions, 3)
      assert.equal(book.total, 3 * (i + 1))
      s.advance(day)
    }
    const saved = s.open(journey)
    for (let id = 1; id < treasures.length; id++) {
      assert.doesNotMatch(piece(id), /undefined/)
      assert.equal(saved.copies(id), id === 1 ? 1 : 15)
    }
    assert.ok(await saved.place(2, 2))
    assert.ok(await saved.place(5, 2))
    assert.deepEqual(s.open(journey).places, [0, 0, 2, 0, 0, 2])
  }
})

test('a welcome dewdrop can move. Trading pieces and putting them away never loses them', async () => {
  const s = kitchen(),
    a = s.open(),
    b = s.open()
  assert.equal(await a.place(2, 6), false)
  assert.ok(await a.place(2, 1))
  assert.ok(await b.place(4, 1))
  assert.deepEqual(b.places, [0, 0, 0, 0, 1, 0])
  await a.record('floor')
  assert.ok(await b.place(4, 6))
  assert.ok(await a.place(4, 0))
  assert.ok(await a.place(2, 6))
  assert.ok(await a.place(0, 1))
  assert.deepEqual(s.open().places, [1, 0, 6, 0, 0, 0])
})

test('only hanging a spare from the tray counts as decorating, even when a second tab moves one', async () => {
  const s = kitchen()
  s.data.set(NEST_KEY, JSON.stringify({wins: [5, 0, 0], places: [1, 2]}))
  const a = s.open(),
    b = s.open()
  assert.equal(await a.place(2, 2), 'hung')
  assert.equal(await b.place(3, 2), 'moved')
  assert.equal(await b.place(1, 1, {from: 0, expected: 0}), 'moved')
  assert.equal(await b.place(2, 1, {from: 1, expected: 2}), 'swapped')
  assert.equal(await b.place(3, 0), 'removed')
  assert.equal(await b.place(1, 2), false)
  assert.equal(await a.place(1, 3), 'hung')
})

test('new finds survive a missed day and only lose their marker when actually hung', async () => {
  const s = kitchen(),
    book = s.open()
  assert.deepEqual(book.fresh, [])
  await book.record('air')
  assert.deepEqual(await book.record('air'), [2, 10])
  assert.deepEqual(book.fresh, [2, 10])
  s.advance(3 * day)
  const after = s.open()
  assert.deepEqual(after.fresh, [2, 10])
  assert.ok(await after.place(2, 2))
  assert.deepEqual(s.open().fresh, [10])
  await after.place(2, 0)
  assert.deepEqual(s.open().fresh, [10])
  assert.equal(after.copies(2), 1)
  assert.equal(after.missions, 0)
})

test('a drag swaps exactly the grabbed copy, rejecting stale destinations and sources', async () => {
  const s = kitchen()
  s.data.set(NEST_KEY, JSON.stringify({wins: [5, 1, 0], places: [2, 2, 1, 0, 3, 6]}))
  const a = s.open(),
    b = s.open()
  assert.deepEqual(a.fresh, [])
  assert.ok(await a.place(2, 2, {from: 1, expected: 1}))
  assert.deepEqual(a.places, [2, 1, 2, 0, 3, 6])
  assert.equal(await b.place(3, 2, {from: 1, expected: 0}), false)
  assert.equal(await b.place(2, 3, {from: 4, expected: 1}), false)
  assert.equal(await b.place(2, 6, {expected: 1}), false)
  assert.equal(await b.place(4, 1, {from: 20}), false)
  assert.equal(await b.place(5, 0, {from: 3}), false)
  assert.ok(await b.place(3, 1, {from: 1, expected: 0}))
  assert.ok(await b.place(1, 4))
  assert.ok(await b.place(4, 5, {expected: 3}))
  assert.deepEqual(s.open().places, [2, 4, 2, 1, 5, 6])
  assert.equal(b.copies(3), 1)
})

test('new markers can only point at earned, spare treasures', () => {
  const s = kitchen()
  s.data.set(NEST_KEY, JSON.stringify({wins: [1, 1, 0], places: [2], fresh: [1, 2, 6, 6, '6', 10, 900]}))
  assert.deepEqual(s.open().fresh, [6])
})

test('broken storage never blocks play. Corrupt saves cannot hang unknown pieces or extra copies', async () => {
  const s = kitchen()
  s.data.set(NEST_KEY, '{')
  assert.equal(s.open().missions, 0)
  s.data.set(
    NEST_KEY,
    JSON.stringify({wins: [-1, '4', 1], day: 0, progress: [2, '1', 99], places: [1, 1, 0, 10, 10, 999]}),
  )
  const book = s.open()
  assert.equal(book.missions, 0)
  assert.deepEqual(book.places, [1, 0, 0, 10, 0, 0])
  assert.equal(await book.place(0, JSON.parse('"1"') as number), false)
  assert.equal(await book.place(6, 1), false)
  const local = createNestBook({
    storage: () => {
      throw Error()
    },
    now: () => 0,
  })
  assert.deepEqual(await local.record('constructor'), [])
  assert.deepEqual(await local.record('web'), [10])
  assert.ok(await local.place(0, 10))
  assert.equal(local.saved, false)
  assert.deepEqual(await local.record('web'), [])
})

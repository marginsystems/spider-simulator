import test from 'node:test'
import assert from 'node:assert/strict'
import {createNestBook, NEST_KEY, treasures} from '../src/nest-book.js'
import {piece} from '../src/nest-art.js'

const day = 86400000
function kitchen() {
  let at = 0
  const data = new Map(), storage = () => ({getItem: key => data.get(key), setItem: (key, value) => data.set(key, value)})
  return {data, open: (journey = true) => createNestBook({storage, now: () => at, journey}), advance: ms => { at += ms }}
}

test('a first pair of midair catches can finish two missions, just once across tabs', () => {
  const s = kitchen(), a = s.open(), b = s.open()
  assert.deepEqual(a.record('air'), [])
  assert.deepEqual(b.record('air'), [2, 10])
  assert.deepEqual(a.record('air'), [])
  assert.equal(a.missions, 2)
  assert.equal(a.total, 2)
  assert.deepEqual(a.record('floor'), [6])
  assert.deepEqual(b.record('reunion'), [])
  assert.deepEqual(b.routes.map(t => [t.complete, t.prize]), [[true,2],[true,6],[true,10]])
  assert.equal(s.open().missions, 3)
  assert.equal(s.data.size, 1)
})

test('midnight UTC replaces partial missions. Missed days keep decorations and the next prize', () => {
  const s = kitchen(), book = s.open()
  s.advance(day - 1)
  book.record('fly')
  book.record('floor')
  assert.ok(book.place(1, 6))
  assert.equal(book.routes[0].value, 1)
  s.advance(1)
  book.refresh()
  assert.deepEqual(book.routes.map(t => t.value), [0,0,0])
  assert.deepEqual(book.record('long'), [2])
  assert.deepEqual(book.record('spoon'), [])
  assert.deepEqual(book.record('garden'), [7])
  s.advance(30 * day)
  const again = s.open()
  assert.equal(again.places[1], 6)
  assert.equal(again.missions, 0)
  assert.equal(again.total, 3)
  assert.deepEqual(again.routes.map(t => t.prize), [3,8,10])
  assert.deepEqual(again.record('web'), [10])
  assert.deepEqual(again.record('web'), [])
})

test('the advertised web shortcut earns the challenge, never the exploration spool', () => {
  const s = kitchen()
  s.advance(2 * day)
  const book = s.open()
  assert.match(book.routes[1].task, /silk spool/)
  assert.match(book.routes[2].task, /or snare a fly on silk/)
  assert.deepEqual(book.record('web'), [10])
  assert.equal(book.routes[1].complete, false)
  assert.deepEqual(book.record('silk'), [6])
  assert.doesNotMatch(s.open(false).routes[2].task, /snare/)
})

test('all routes can be finished solo every day. Extra copies fill separate knots', () => {
  for (const journey of [false,true]) {
    const s = kitchen()
    for (let i = 0; i < 60; i++) {
      const book = s.open(journey)
      for (let n = 0; n < 6; n++) { book.record('air'); book.record('long') }
      if (journey) book.record('reunion')
      assert.equal(book.missions, 3)
      assert.equal(book.total, 3 * (i + 1))
      s.advance(day)
    }
    const saved = s.open(journey)
    for (let id = 1; id < treasures.length; id++) {
      assert.doesNotMatch(piece(id), /undefined/)
      assert.equal(saved.copies(id), id === 1 ? 1 : 15)
    }
    assert.ok(saved.place(2, 2))
    assert.ok(saved.place(5, 2))
    assert.deepEqual(s.open(journey).places, [0,0,2,0,0,2])
  }
})

test('a welcome dewdrop can move. Trading pieces and putting them away never loses them', () => {
  const s = kitchen(), a = s.open(), b = s.open()
  assert.equal(a.place(2, 6), false)
  assert.ok(a.place(2, 1))
  assert.ok(b.place(4, 1))
  assert.deepEqual(b.places, [0,0,0,0,1,0])
  a.record('floor')
  assert.ok(b.place(4, 6))
  assert.ok(a.place(4, 0))
  assert.ok(a.place(2, 6))
  assert.ok(a.place(0, 1))
  assert.deepEqual(s.open().places, [1,0,6,0,0,0])
})

test('broken storage never blocks play. Corrupt saves cannot hang unknown pieces or extra copies', () => {
  const s = kitchen()
  s.data.set(NEST_KEY, '{')
  assert.equal(s.open().missions, 0)
  s.data.set(NEST_KEY, JSON.stringify({wins: [-1,'4',1], day: 0, progress:[2, '1', 99], places:[1,1,0,10,10,999]}))
  const book = s.open()
  assert.equal(book.missions, 0)
  assert.deepEqual(book.places, [1,0,0,10,0,0])
  assert.equal(book.place(0, '1'), false)
  assert.equal(book.place(6, 1), false)
  const local = createNestBook({storage: () => { throw Error() }, now: () => 0})
  assert.deepEqual(local.record('constructor'), [])
  assert.deepEqual(local.record('web'), [10])
  assert.ok(local.place(0,10))
  assert.equal(local.saved, false)
  assert.deepEqual(local.record('web'), [])
})

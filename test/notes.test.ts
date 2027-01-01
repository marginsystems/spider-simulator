import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {NOTES, found} from '../src/notes.ts'
import {SPECIES, coat} from '../src/coats.ts'
import {glance, story} from '../src/show.ts'
import {REMIX} from '../src/remix.config.ts'
import type {Act} from '../src/show.ts'

type Shelf = {localStorage?: Pick<Storage, 'getItem' | 'setItem'>}

test('every fact is complete, short and says where it comes from', () => {
  const all = REMIX.openKitchen ? 36 : 24
  assert.equal(NOTES.length, all)
  assert.equal(new Set(NOTES.map(n => n.id)).size, all)
  for (const n of NOTES) {
    for (const k of ['figure', 'title', 'how', 'text', 'source'] as const) assert.ok(n[k], n.id + ' has no ' + k)
    assert.equal(n.shot.length, 5, n.id)
    assert.ok(n.text.length < 230, n.id + ' is ' + n.text.length + ' long')
    assert.ok(!/[\u2013\u2014]/.test(n.text + n.title), n.id)
  }
})
test('every kind of spider in the kitchen has a page, and wears its own coat on it', {skip: !REMIX.openKitchen}, () => {
  assert.deepEqual(
    NOTES.filter(n => n.coat).map(n => [n.coat, n.id, n.title]),
    SPECIES.map((c, i) => [i + 1, c.id, c.name]),
  )
  for (const n of NOTES) if (n.coat) assert.ok(n.source.startsWith(coat(n.coat).latin + '. '), n.id)
})
test('notes saved by an older version do not count', () => {
  ;(globalThis as Shelf).localStorage = {getItem: () => JSON.stringify(['eight', 'arc', 'gait']), setItem() {}}
  assert.deepEqual([...found()], ['eight'])
  delete (globalThis as Shelf).localStorage
})
test('a page shows its fact without a jump, over and over, and stops when it is turned', () => {
  for (const [id, part] of [
    ['pump', 'curl'],
    ['push', 'reach'],
    ['sleep', 'curl'],
    ['wave', 'wave'],
  ] as const) {
    assert.ok(NOTES.some(n => n.id === id))
    let last: Act | null = null,
      most = 0
    for (let i = 0; i < 60 * 14; i++) {
      const now: Act = {...story(id, 1 / 60)}
      if (last)
        for (const k in now)
          if (k !== 'wave')
            assert.ok(
              Math.abs(now[k as keyof Act] - last[k as keyof Act]) < 0.14,
              id + ' ' + k + ' jumps by ' + (now[k as keyof Act] - last[k as keyof Act]),
            )
      most = Math.max(most, now[part])
      last = now
    }
    assert.ok(most > 0.5, id + ' only gets to ' + most)
    for (let i = 0; i < 60; i++) last = story('', 1 / 60)
    for (const k in last) assert.ok(last[k as keyof Act] < 0.01, k + ' stays on')
  }
})
test('it looks at one thing, then at the next', () => {
  const at = new T.Vector2(),
    last = new T.Vector2()
  let moves = 0
  for (let i = 0; i < 60 * 30; i++) {
    glance(1 / 60, at)
    if (!at.equals(last)) moves++
    last.copy(at)
    assert.ok(Math.abs(at.x) <= 1 && Math.abs(at.y) <= 1)
  }
  assert.ok(moves > 8 && moves < 60, moves + ' looks in half a minute')
})

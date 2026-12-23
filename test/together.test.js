// What the menu says about the shared table.
import test from 'node:test'
import assert from 'node:assert/strict'
import {company, ended, link} from '../src/together.js'
import * as wire from '../src/net/wire.js'

const table = (status, n = 0) => ({status, rivals: new Map(Array.from({length: n}, (_, i) => [i, {}]))})
test('the menu says who is at the table', () => {
  assert.equal(company(null), ''); assert.equal(company({status: 'connecting'}), 'Finding the table')
  assert.deepEqual([0, 1, 5].map(n => company(table('online', n))), ['Just you so far', '1 other player here', '5 other players here'])
})
test('a table that is gone for good is left, one that comes back is not', () => {
  for (const s of ['none', 'full', 'elsewhere', 'refused']) { assert.ok(ended(table(s)), s); assert.ok(company(table(s)).length > 10) }
  for (const s of ['connecting', 'online', 'offline']) assert.ok(!ended(table(s)), s)
  assert.ok(!ended(null))
})
test('the link of an invitation leads to the same table, whatever the room was called', () => {
  const {worldOf} = wire
  for (const room of ['breakfast', 'a&b', 'a#b', 'Tea Time!', 'x'.repeat(50), '', null]) {
    const got = /[?&]room=([A-Za-z0-9-]{1,32})(?:&|$)/.exec(new URL(link(room)).search)?.[1] // what the arcade passes on
    assert.equal(got, worldOf(room), String(room)); assert.equal(worldOf(got), worldOf(room))
  }
})
test('recordings are called recordings, and only count while nobody else is here', () => {
  const at = (live, recorded) => ({status: 'online', recorded, rivals: new Map([...Array.from({length: live}, (_, i) => [i, {}]), ...Array.from({length: recorded}, (_, i) => [90 + i, {recorded: true}])])})
  assert.deepEqual([[0, 1], [0, 2], [1, 2], [0, 0]].map(([l, r]) => company(at(l, r))), ['1 recorded rival', '2 recorded rivals', '1 other player here', 'Just you so far'])
})

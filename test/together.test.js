// What the menu says about the open kitchen.
import test from 'node:test'
import assert from 'node:assert/strict'
import {company, ended, link} from '../src/together.js'
import * as wire from '../src/net/wire.js'

const table = (status, here = 0, recorded = 0, bots = 0) => ({status, here, recorded, bots})
test('the menu says how many are in there right now', () => {
  assert.equal(company(null), ''); assert.equal(company({status: 'connecting'}), 'Opening the kitchen')
  assert.deepEqual([0, 1, 5].map(n => company(table('online', n))), ['Just you so far', '1 other here now', '5 others here now'])
})
test('a kitchen that is gone for good is left, one that comes back is not', () => {
  for (const s of ['none', 'full', 'elsewhere', 'refused']) { assert.ok(ended(table(s)), s); assert.ok(company(table(s)).length > 10) }
  for (const s of ['connecting', 'online', 'offline']) assert.ok(!ended(table(s)), s)
  assert.ok(!ended(null))
})
test('the link of an invitation leads to the same kitchen, whatever the room was called', () => {
  const {worldOf, OPEN} = wire
  for (const room of ['breakfast', 'kitchen', '', null]) { assert.equal(link(room), 'https://openwebarcade.com/games/spider-simulator'); assert.equal(worldOf(room), OPEN) }
  for (const room of ['a&b', 'a#b', 'Tea Time!', 'x'.repeat(50)]) {
    const got = /[?&]room=([A-Za-z0-9-]{1,32})(?:&|$)/.exec(new URL(link(room)).search)?.[1] // what the arcade passes on
    assert.equal(worldOf(got), worldOf(room), String(room)); assert.equal(link(got), link(room))
  }
})
test('recordings are called recordings, and only count while nobody else is here', () => {
  assert.deepEqual([[0, 1], [0, 2], [1, 2], [0, 0]].map(([l, r]) => company(table('online', l, r))), ['1 recorded rival', '2 recorded rivals', '1 other here now', 'Just you so far'])
  assert.deepEqual([[0, 1, 1], [0, 2, 2], [0, 2, 1], [1, 2, 2]].map(([l, r, b]) => company(table('online', l, r, b))), ['You and 1 bot', 'You and 2 bots', '1 recorded, 1 bot', '1 other here now'], 'nobody takes a bot for a player')
})

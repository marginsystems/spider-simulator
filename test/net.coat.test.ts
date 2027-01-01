import test from 'node:test'
import assert from 'node:assert/strict'
import {roomColour, guestColour} from '../src/net/join.ts'
import {pack, unpack, STATE, HUES} from '../src/net/track.ts'
import {COATS, SPECIES} from '../src/coats.ts'
import type {Report} from '../src/net/track.ts'

test('wearing a coat takes one spare bit and leaves the old state intact', () => {
  assert.equal(HUES, COATS.length)
  const p: Report = {
    t: 900,
    at: [0, 0.005, 0],
    q: [0, 0, 0, 1],
    mode: 'air',
    here: true,
    flight: 0.5,
    crouch: 0,
    ready: 0,
    score: 100,
    run: 1,
    caught: 1,
    colour: 12,
  }
  const old = pack(p),
    wearing = pack({...p, chosen: p.colour})
  assert.equal(wearing.length, STATE)
  assert.equal(old[8], 6)
  assert.deepEqual(
    wearing,
    old.map((v, i) => (i === 8 ? v | 8 : v)),
  )
  assert.equal(unpack(old, p.t)!.chosen, false)
  assert.deepEqual(unpack(wearing, p.t), {...unpack(old, p.t)!, chosen: true})
})

test('chosen coats stay on through a tie and on returning to a crowded kitchen', () => {
  const all = SPECIES.map((_, i) => ({id: i + 1, colour: i + 1, state: {chosen: true}}))
  assert.equal(roomColour(20, 6, 0, all), 6)
  assert.equal(roomColour(20, 6, 6, all), 6)
  assert.equal(roomColour(20, 3, 6, all), 3)
  assert.equal(roomColour(20, 0, 6, all), 6, 'no free colour')
  all.pop()
  assert.equal(roomColour(20, 0, 0, all), 12)
})

test('automatic colours yield to a later choice, but only the later of two automatic picks changes', () => {
  const other = {id: 2, colour: 4, state: {chosen: false}}
  assert.equal(roomColour(1, 0, 4, [other]), 4)
  assert.notEqual(roomColour(3, 0, 4, [other]), 4)
  other.state.chosen = true
  const next = roomColour(1, 0, 4, [other])
  assert.ok(next > 0 && next <= HUES && next !== 4)
  assert.equal(roomColour(1, 0, next, [other]), next)
})

test('the last field note can be found while wearing that very coat', () => {
  const notes = new Set(COATS.slice(2).map(c => c.id))
  assert.equal(guestColour(1, [], notes), 2)
  assert.equal(guestColour(1, [{colour: 2}], notes), 1)
  notes.add(COATS[1].id)
  assert.equal(guestColour(1, [], notes), 1)
  assert.ok(guestColour(1, [{colour: 1}, {colour: 2}], notes) > 2)
})

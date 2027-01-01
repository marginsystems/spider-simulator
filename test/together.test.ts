import test from 'node:test'
import assert from 'node:assert/strict'
import {company, ended, isPrivate, link, parseRoom, privateRoom, roomMessage} from '../src/together.ts'
import * as wire from '../src/net/wire.ts'
import type {LineStatus} from '../src/net/wire.ts'

const table = (status: LineStatus, here = 0, recorded = 0, bots = 0) => ({status, here, recorded, bots})
test('the menu says how many are in there right now', () => {
  assert.equal(company(null), '')
  assert.equal(company({status: 'connecting'}), 'Opening the kitchen')
  assert.deepEqual(
    [0, 1, 5].map(n => company(table('online', n))),
    ['Just you so far', '1 other here now', '5 others here now'],
  )
})
test('a kitchen that is gone for good is left, one that comes back is not', () => {
  for (const s of ['none', 'full', 'elsewhere', 'refused'] as const) {
    assert.ok(ended(table(s)), s)
    assert.ok(company(table(s)).length > 10)
  }
  for (const s of ['connecting', 'online', 'offline'] as const) assert.ok(!ended(table(s)), s)
  assert.ok(!ended(null))
})
test('the link of an invitation leads to the same kitchen, whatever the room was called', () => {
  const {worldOf, OPEN} = wire
  for (const room of ['breakfast', 'kitchen', '', null]) {
    assert.equal(link(room), 'https://openwebarcade.com/games/spider-simulator')
    assert.equal(worldOf(room), OPEN + '-s')
  }
  for (const room of ['a&b', 'a#b', 'Tea Time!', 'x'.repeat(50)]) {
    const got = /[?&]room=([A-Za-z0-9-]{1,32})(?:&|$)/.exec(new URL(link(room)).search)?.[1]
    assert.equal(worldOf(got), worldOf(room), String(room))
    assert.equal(link(got), link(room))
  }
})
test('recordings are called recordings, and only count while nobody else is here', () => {
  assert.deepEqual(
    [
      [0, 1],
      [0, 2],
      [1, 2],
      [0, 0],
    ].map(([l, r]) => company(table('online', l, r))),
    ['1 recorded rival', '2 recorded rivals', '1 other here now', 'Just you so far'],
  )
  assert.deepEqual(
    [
      [0, 1, 1],
      [0, 2, 2],
      [0, 2, 1],
      [1, 2, 2],
    ].map(([l, r, b]) => company(table('online', l, r, b))),
    ['You and 1 bot', 'You and 2 bots', '1 recorded, 1 bot', '1 other here now'],
    'nobody takes a bot for a player',
  )
})
test('without a connection it says so, and who hunts along anyway', () => {
  const alone = (...n: [recorded?: number, bots?: number]) => company({...table('online', 0, ...n), alone: true})
  assert.deepEqual(
    [alone(), alone(1), alone(2, 2)],
    ['On your own for now', 'On your own · 1 recorded rival', 'On your own · 2 bots'],
  )
  assert.ok(!ended({status: 'online', alone: true}))
})
test('private room codes normalize cleanly, parse invite links, and label the menu status', () => {
  const {roomOf, OPEN} = wire
  assert.equal(isPrivate(OPEN), false)
  assert.equal(isPrivate('breakfast'), false)
  assert.equal(isPrivate(''), false)
  assert.equal(isPrivate('amber-42'), true)

  for (const seed of [0, 0.25, 0.5, 0.999999]) {
    const code = privateRoom(() => seed)
    assert.ok(isPrivate(code), code)
    assert.match(code, /^[a-z]+-[0-9a-z]{8}$/)
    assert.equal(roomOf(code), code)
    assert.equal(link(code), 'https://openwebarcade.com/games/spider-simulator?room=' + code)
  }
  const generated = new Set(Array.from({length: 16}, () => privateRoom()))
  assert.equal(generated.size, 16)
  for (const code of generated) assert.match(code, /^[a-z]+-[0-9a-z]{8}$/)

  assert.equal(parseRoom('amber-42'), 'amber-42')
  assert.equal(parseRoom('  Tea Time!  '), 'tea-time')
  assert.equal(parseRoom('https://openwebarcade.com/games/spider-simulator?room=amber-42'), 'amber-42')
  assert.equal(parseRoom('https://openwebarcade.com/games/spider-simulator?room=Tea%20Time!'), 'tea-time')
  assert.equal(parseRoom('?room=cedar-19&foo=1'), 'cedar-19')
  assert.equal(parseRoom('kitchen'), OPEN)
  assert.equal(parseRoom('breakfast'), OPEN)
  assert.equal(parseRoom(''), '')
  assert.equal(parseRoom('   '), '')
  assert.equal(parseRoom('!!!'), '')
  assert.equal(parseRoom('https://openwebarcade.com/games/spider-simulator'), '')

  assert.equal(company(table('online', 0), 'amber-42'), 'Room amber-42 · Just you so far')
  assert.equal(company(table('online', 2), 'amber-42'), 'Room amber-42 · 2 others here now')
  assert.equal(company(table('refused'), 'amber-42'), 'It could not be reached')

  assert.deepEqual(roomMessage(OPEN), {owa: 'room', room: ''})
  assert.deepEqual(roomMessage('breakfast'), {owa: 'room', room: ''})
  assert.deepEqual(roomMessage('amber-42'), {owa: 'room', room: 'amber-42'})
  assert.deepEqual(roomMessage('Tea Time!'), {owa: 'room', room: 'tea-time'})
})

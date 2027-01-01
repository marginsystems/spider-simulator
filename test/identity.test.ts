import {test} from 'node:test'
import assert from 'node:assert/strict'
import {roomName} from '../src/net/wire.ts'

test('the room identifies a player by public name, with no fallback to the account id', () => {
  const label = (sub: string, name?: string, game = 'spider-simulator') =>
    roomName('owa1.' + Buffer.from(JSON.stringify({sub, name, game})).toString('base64url') + '.fixture')
  assert.equal(label('u:42', 'Sílvia'), 'Playing as Sílvia')
  assert.equal(label('g:42', 'Guest-1234'), 'Guest · Guest-1234')
  assert.equal(label('u:42'), '')
  assert.equal(label('u:42', 'Spud', 'another-game'), '')
  assert.equal(roomName('dev:Fern'), '')
  assert.equal(roomName('owa1.missing'), '')
})

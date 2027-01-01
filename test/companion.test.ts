import test from 'node:test'
import assert from 'node:assert/strict'
import {companion, nickname} from '../src/companion.ts'
import {accent} from '../src/coats.ts'
import {createVisit} from '../src/visit.ts'
import type {Dyeable} from '../src/coats.ts'
import type {VisitState} from '../src/visit.ts'

test('nickname, markings and firsts persist across lives, visits and simultaneous tabs', () => {
  let raw: string | undefined,
    now = 12
  const storage = () => ({
    getItem: () => raw,
    setItem: (_: string, value: string) => {
      raw = value
    },
  })
  const pet = companion(storage, () => ++now),
    other = companion(storage, () => ++now)
  pet.choose('   My   小蛛!  ', 3)
  other.remember('air')
  pet.remember('air')
  pet.remember('garden')
  other.remember('helped')
  const later = companion(storage)
  assert.deepEqual([later.name, later.mark, later.personality], ['My 小蛛', 3, 'Kindhearted'])
  assert.deepEqual(later.history, [
    ['helped', 15],
    ['garden', 14],
    ['air', 13],
  ])
  assert.equal(nickname('!<>--'), '')
  assert.equal(nickname('x'.repeat(30)).length, 16)
  assert.equal(nickname('A\u202eB'), 'AB')
  later.choose('', -1)
  assert.equal(later.name, '')
  assert.equal(later.mark, 0)
})

test('blocked saves still allow a spider to earn memories and choose a name', () => {
  const pet = companion(() => {
    throw Error('denied')
  })
  pet.choose('Fern', 2)
  pet.remember('web')
  assert.deepEqual([pet.name, pet.mark, pet.personality, pet.saved], ['Fern', 2, 'Silk artist', false])
})

test('a marking changes the dorsal tufts of the abdomen only', () => {
  const g: Dyeable = {
    userData: {part: {is: 'tail'}},
    attributes: {root: {array: [0, 0, -7, 0, 0, -7]}, normalDir: {array: [0, 1, 0, 0, -1, 0]}},
  }
  const tint = new Float32Array(6)
  accent(1, g, tint)
  assert.ok(tint[0] > 0.9 && tint[1] > tint[2])
  assert.equal(tint[3], 0)
  g.userData.part!.is = 'leg'
  accent(3, g, tint.fill(0))
  assert.deepEqual(tint, new Float32Array(6))
})

test('visit counts only time alive in play, excludes nicknames and clocks a milestone once', () => {
  const v = createVisit({version: '1.46.0'}),
    game: VisitState['game'] & {nickname: string} = {screen: 'menu', nickname: 'Clover', caught: 0}
  v.look(1, {game})
  v.event('named')
  v.event('Clover')
  game.screen = 'play'
  v.look(32, {game})
  v.event('named')
  v.event('mission')
  v.event('mission')
  v.event('web')
  v.look(4, {game, dialog: true})
  game.over = 1
  v.look(2, {game})
  game.screen = 'pause'
  v.event('auto')
  v.look(25, {game})
  const {steps, n} = v.read()
  assert.deepEqual(
    [steps.named, steps.mission, n.missions, n.treasures, n.active, n.auto, n.web],
    [0, 32, 2, 2, 32, 1, 1],
  )
  assert.doesNotMatch(JSON.stringify(v.read()), /Clover/)
})

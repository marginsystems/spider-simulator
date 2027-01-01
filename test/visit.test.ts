import test from 'node:test'
import assert from 'node:assert/strict'
import {createVisit, tellVisit} from '../src/visit.ts'
import type {PlayLog, VisitPage, VisitState} from '../src/visit.ts'

type Stand = VisitState & {player: {leaping: boolean}; skills: {level: number}}
const start = (): Stand => ({
  game: {screen: 'loading', caught: 0, over: 0, walked: 0, hurt: 0},
  player: {leaping: false},
  net: null,
  skills: {level: 1},
  dialog: false,
  failed: false,
})
function visit(known?: boolean) {
  const v = createVisit({version: '1.0.0', known}),
    state = start()
  return {
    state,
    read: v.read,
    frame: v.frame,
    wait(seconds: number, change: Partial<VisitState['game']> = {}) {
      Object.assign(state.game, change)
      for (let i = 0; i < seconds * 5; i++) v.look(0.2, state)
    },
  }
}

test('the steps are timed from the moment the game is ready, and only the first time counts', () => {
  const v = visit()
  v.wait(6)
  assert.deepEqual([v.read().at, v.read().steps], ['loading', {}])
  v.wait(2, {screen: 'menu'})
  v.wait(3, {screen: 'play'})
  v.wait(5, {walked: 0.1})
  v.state.player.leaping = true
  v.wait(1)
  v.state.player.leaping = false
  v.wait(10, {caught: 1})
  v.wait(10, {caught: 3})
  const {steps, n, at, mode, s} = v.read()
  assert.deepEqual(steps, {play: 2, move: 5, leap: 10, catch: 11, catch2: 21, catch3: 21})
  assert.deepEqual([n.load, n.catches, n.leaps, n.lives, at, mode, s], [6, 3, 1, 1, 'play', 'solo', 37])
})

test('a lost life says how and how long ago, and going on after it is a step of its own', () => {
  const v = visit(true)
  v.wait(1, {screen: 'menu'})
  v.wait(4, {screen: 'play', walked: 0.1, caught: 2})
  v.wait(3, {over: 1, reason: 'swat'})
  assert.deepEqual([v.read().at, v.read().by, v.read().since, v.read().known], ['dead', 'swat', 3, true])
  v.wait(2, {over: 0, caught: 0, walked: 0})
  assert.equal('again' in v.read().steps, false)
  v.wait(2, {walked: 0.1, caught: 1})
  assert.equal(v.read().steps.again, 10)
  assert.deepEqual([v.read().n.catches, v.read().n.swats, v.read().n.lives], [3, 1, 2])
  v.wait(1, {over: 1, reason: 'time'})
  v.wait(1, {screen: 'over'})
  assert.deepEqual([v.read().at, v.read().by, v.read().n.losses], ['over', 'swat', 0])
  v.wait(1, {over: 0, caught: 0, walked: 0, screen: 'play'})
  assert.equal(v.read().n.lives, 3)
})

test('fights, other players, menus and the speed of the picture are counted', () => {
  const v = visit()
  v.state.net = {here: 2, nerve: {wins: 0}}
  v.wait(1, {screen: 'menu'})
  v.wait(1, {screen: 'coats'})
  v.wait(1, {screen: 'menu'})
  v.wait(1, {screen: 'spider'})
  v.wait(1, {screen: 'play'})
  v.state.dialog = true
  v.wait(1)
  v.state.dialog = false
  v.wait(1)
  assert.equal('hit' in v.read().steps, false)
  v.state.net.nerve.wins = 2
  v.state.net.here = 1
  v.wait(1)
  const {steps, n, mode} = v.read()
  assert.deepEqual(
    [n.wins, n.rivals, n.coats, n.journal, n.skills, mode, 'hit' in steps, 'win' in steps, 'fps' in n],
    [2, 2, 1, 1, 1, 'kitchen', true, true, false],
  )
  v.state.net = {here: 1, nerve: {wins: 0}}
  v.wait(1)
  v.state.net.nerve.wins = 1
  v.wait(1)
  assert.equal(v.read().n.wins, 3)
  for (let i = 0; i < 400; i++) v.frame(25)
  assert.equal(v.read().n.fps, 40)
  v.state.skills.level = 3
  v.wait(175)
  assert.equal('level3' in v.read().steps && 'min3' in v.read().steps, true)
  v.state.failed = true
  v.wait(1)
  assert.equal(v.read().at, 'stuck')
})

test('the way to the others and the sharpness of the picture are written down', () => {
  const v = visit()
  v.state.net = {here: 0, nerve: {wins: 0}, status: 'offline'}
  v.state.sharp = 1
  v.wait(1, {screen: 'menu'})
  v.wait(4)
  v.state.net.status = 'online'
  v.state.net.alone = true
  v.wait(3)
  assert.deepEqual([v.read().n.alone, 'join' in v.read().n, 'drops' in v.read().n], [1, false, false])
  v.state.net.alone = false
  v.wait(1)
  const {join} = v.read().n
  assert.ok(join! >= 7 && join! <= 8, 'after ' + join)
  v.state.net.alone = true
  v.wait(2)
  v.state.net.alone = false
  v.wait(2)
  v.state.sharp = 0.5
  v.state.soft = true
  v.wait(1)
  assert.deepEqual([v.read().n.join, v.read().n.drops, v.read().n.sharp, v.read().n.soft], [join, 1, 50, 1])
})
test('it tells the arcade once a second, not while hidden, and nobody on a page of its own', t => {
  t.mock.timers.enable({apis: ['setInterval']})
  let now = 0
  const out: PlayLog[] = [],
    win: VisitPage = {
      OWA: {},
      document: {hidden: false},
      performance: {now: () => now},
      setInterval,
      clearInterval,
      parent: {postMessage: m => out.push(m)},
    }
  const pass = (seconds: number) => {
    for (let i = 0; i < seconds * 5; i++) {
      now += 200
      t.mock.timers.tick(200)
    }
  }
  const told = tellVisit({win, version: '1.0.0', known: false, state: start})
  pass(3)
  assert.equal(out.length, 3)
  assert.equal(out[0].owa, 'play-log')
  assert.ok(JSON.stringify(out.at(-1)).length < 700)
  win.document.hidden = true
  pass(3)
  win.document.hidden = false
  assert.equal(out.length, 3)
  pass(1)
  assert.equal(out.at(-1)!.log.s, 3)
  told.dispose()
  pass(3)
  assert.equal(out.length, 4)
  const alone = {...win} as Required<VisitPage>
  alone.parent = alone
  alone.postMessage = () => assert.fail('told itself')
  tellVisit({win: alone, version: '1.0.0', state: start})
  pass(2)
})

test('the day of play is the one the visit began on, also after its first catch has counted', () => {
  const v = visit(true)
  v.state.day = 3
  v.wait(1)
  v.state.day = 4
  v.wait(1)
  assert.equal(v.read().n.day, 3)
  const w = visit()
  w.wait(1)
  assert.equal('day' in w.read().n, false)
})

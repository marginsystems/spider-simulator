// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PORTAL, crazygames, follow, y8, CRAZYGAMES_SCRIPT, Y8_SCRIPT} from '../src/portal.ts'
import {createStill} from '../src/net/still.ts'
import {PORTALS, corner, outside, portalOf, unlinked} from '../tools/portal.ts'

test('the normal build is none of them, and an unknown name stops the build', () => {
  assert.equal(PORTAL, '')
  assert.equal(portalOf(undefined), '')
  assert.equal(portalOf('itch'), 'itch')
  assert.throws(() => portalOf('newgrounds'), /itch, gamejolt/)
})
test('a kitchen without a server is open at once, with a clock and nobody else', () => {
  const said = [],
    wire = createStill({now: () => 1000, on: {status: (...a) => said.push(a), message: m => said.push(m)}})
  assert.equal(wire.clock.set, false)
  wire.connect()
  assert.ok(wire.clock.set && Math.abs(wire.clock.at(1000) - Date.now()) < 1000)
  assert.deepEqual(said, [['connecting'], ['online', 'kitchen'], {t: 'welcome', id: 1, room: 'kitchen', players: []}])
  assert.equal(wire.event({k: 'silk'}), true)
  for (const k of ['write', 'state', 'leave', 'close', 'refreshSupporter']) wire[k]()
})
test('a host hears once that the game is loaded, and only when playing begins or ends', () => {
  const said = [],
    to = follow({ready: () => said.push('ready'), playing: yes => said.push(yes)})
  for (const s of ['loading', 'menu', 'coats', 'menu', 'play', 'play', 'pause', 'play', 'over']) to(s)
  assert.deepEqual(said, ['ready', true, false, true, false])
})
const settle = () => new Promise(r => setTimeout(r))
const page = extra => {
  const scripts = []
  return {scripts, document: {createElement: () => ({}), head: {append: s => scripts.push(s)}}, ...extra}
}
test('CrazyGames hears everything in order, also what was said before its SDK was ready', async () => {
  const said = [],
    game = Object.fromEntries(
      ['loadingStart', 'loadingStop', 'gameplayStart', 'gameplayStop'].map(k => [k, () => said.push(k)]),
    )
  const win = page(),
    host = crazygames(win)
  assert.deepEqual(
    win.scripts.map(s => [s.src, s.async]),
    [[CRAZYGAMES_SCRIPT, true]],
  )
  host.ready()
  await settle()
  assert.deepEqual(said, [])
  win.CrazyGames = {SDK: {init: async () => {}, environment: 'crazygames', game}}
  win.scripts[0].onload()
  await settle()
  host.playing(true)
  host.playing(false)
  assert.deepEqual(said, ['loadingStart', 'loadingStop', 'gameplayStart', 'gameplayStop'])
})
test('the game goes on when that SDK is blocked, fails or runs somewhere else', async () => {
  let called = 0
  const game = {
      gameplayStart() {
        called++
      },
    },
    warn = console.warn
  console.warn = () => {}
  for (const win of [
    {},
    {
      CrazyGames: {
        SDK: {
          init: async () => {
            throw new Error('no')
          },
          game,
        },
      },
    },
    {CrazyGames: {SDK: {init: async () => {}, environment: 'disabled', game}}},
  ]) {
    const at = page(win),
      host = crazygames(at)
    if (at.CrazyGames) at.scripts[0].onload()
    host.ready()
    await settle()
    host.playing(true)
  }
  console.warn = warn
  assert.equal(called, 0)
})
test('the mute switch of CrazyGames is heard at the start and whenever it changes', async () => {
  const said = []
  let change
  const win = page()
  crazygames(win, yes => said.push(yes))
  win.CrazyGames = {
    SDK: {
      init: async () => {},
      environment: 'crazygames',
      game: {
        settings: {muteAudio: true},
        addSettingsChangeListener: f => {
          change = f
        },
      },
    },
  }
  win.scripts[0].onload()
  await settle()
  change({muteAudio: false})
  change({muteAudio: true})
  assert.deepEqual(said, [true, false, true])
})
test('Y8 gets both its ids once its script is there', () => {
  const ears = {},
    added = [],
    got = []
  y8(
    {
      addEventListener: (k, f) => {
        ears[k] = f
      },
      y8: {sdk: () => ({init: (...c) => got.push(c)})},
      document: {createElement: () => ({}), head: {append: s => added.push(s.src)}},
    },
    'abc',
    '7',
  )
  assert.deepEqual(added, [Y8_SCRIPT])
  assert.ok(PORTALS.y8.own.includes(Y8_SCRIPT))
  ears['y8sdk.ready']()
  assert.deepEqual(got, [
    [
      {appId: 'abc', autoLogin: false},
      {gameId: '7', preloadAdBreaks: 'auto'},
    ],
  ])
})
test('the corner leads to the arcade where links are allowed, and is empty elsewhere', () => {
  const html = readFileSync('index.html', 'utf8')
  assert.match(
    corner(html, 'itch'),
    /<a id="maker" href="https:\/\/openwebarcade\.com\/games\/spider-simulator\?utm_source=itch\.io/,
  )
  for (const name of ['gamepix', 'crazygames', 'y8'])
    assert.deepEqual(outside(corner(html, name), PORTALS[name].own), [], name)
  assert.deepEqual(outside('a "https://example.com/x" http://www.w3.org/2000/svg'), ['https://example.com/x'])
  const credits = unlinked(readFileSync('public/credits.txt', 'utf8'))
  assert.deepEqual(outside(credits), [])
  assert.match(credits, /Alarm Clock 01 by Yann Kervran/)
})

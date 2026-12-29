// Check the built game in an arcade frame against a protocol-v1 relay. Then
// exercise the complete route against the local relay with dev-only test hooks.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {preview} from 'vite'
import {execFileSync} from 'node:child_process'
import {client, mutedBrowser} from './check-journey.mjs'

const url = 'wss://rt.openwebarcade.test/v1/spider-simulator'
const bad = [], members = new Set(), visits = []
let next = 1
function relay(ws) {
  const send = msg => { try { ws.send(JSON.stringify(msg)) } catch {} }
  let me
  ws.onMessage(raw => {
    const m = JSON.parse(String(raw))
    if (m.t === 'hello') {
      visits.push(m.world)
      if (m.ticket === 'dev:Full') {
        send({t: 'error', code: 'full'})
        ws.close({code: 4503})
        return
      }
      me = {id: (next++).toString(36), name: String(m.ticket).slice(4), state: [], send}
      send({t: 'welcome', id: me.id, room: 'spider-simulator/' + m.world, players: [...members], cosmetics: true})
      for (const other of members) other.send({t: 'join', player: me})
      members.add(me)
    } else if (m.t === 'state' && me) {
      if (m.s.length !== 16 || !m.s.every(Number.isFinite)) bad.push('invalid player pose')
      me.state = m.s
    } else if (m.t === 'event' && me) {
      if (JSON.stringify(m.e).length > 480) bad.push('oversize relay event')
      for (const other of members) if (other !== me) other.send({t: 'event', from: me.id, e: m.e})
    }
  })
  ws.onClose(() => {
    if (members.delete(me)) for (const other of members) other.send({t: 'leave', id: me.id})
  })
}

const server = await preview({preview: {host: '127.0.0.1', port: 0}, logLevel: 'warn'})
const base = server.resolvedUrls.local[0]
const tick = setInterval(() => {
  const players = [...members].map(p => [p.id, ...p.state])
  for (const p of members) p.send({t: 'snap', time: Date.now(), players})
}, 50)
let browser
async function open(name, framed = false) {
  const page = await client(browser, bad)
  await page.routeWebSocket(url, relay)
  await page.addInitScript(({server, ticket}) => {
    window.OWA = {realtime: {session: async () => ({server, ticket})}}
  }, {server: url, ticket: 'dev:' + name})
  let game = page
  if (framed) {
    const host = base + 'test-frame.html'
    await page.route(host, r => r.fulfill({contentType: 'text/html',
      body: '<!doctype html><body style="margin:0"><iframe name="game" width="844" height="390" src="/?phone=1&room=legacy"></iframe></body>'}))
    await page.goto(host)
    game = page.frame({name: 'game'})
    assert.ok(game)
  } else await page.goto(base + '?phone=1', {waitUntil: 'commit'})
  await game.waitForFunction(() => document.body.dataset.screen === 'menu' && document.querySelector('#company').textContent,
    null, {timeout: 120000})
  assert.equal(await game.locator('#privateRoom,#rooms,#together').count(), 0)
  return game
}

try {
  browser = await mutedBrowser()
  const a = await open('Fern', true), b = await open('Oak')
  await b.click('#play')
  await b.waitForFunction(() => document.body.dataset.screen === 'play')
  await a.waitForFunction(() => document.querySelector('#company').textContent === '1 other here now')
  assert.equal(members.size, 2)
  assert.deepEqual(visits, ['kitchen-s', 'kitchen-s'])
  await a.click('#play')
  await a.waitForFunction(() => document.body.dataset.screen === 'play')
  await b.waitForFunction(() => document.querySelector('#rivals').textContent.includes('Fern'))
  console.log('ok  Old invite links and plain Play join one shared kitchen')
  await b.context().close()
  await a.page().context().close()
  const denied = await open('Full')
  await denied.waitForFunction(() => document.querySelector('#company').textContent === 'It is full right now' &&
    document.querySelector('#label').textContent === 'Reconnect')
  await Promise.all([denied.waitForNavigation({waitUntil: 'commit'}), denied.click('#play')])
  await denied.waitForFunction(() => document.body.dataset.screen === 'menu' &&
    document.querySelector('#company').textContent === 'It is full right now', null, {timeout: 120000})
  assert.equal(await denied.getAttribute('body', 'data-screen'), 'menu')
  assert.equal(visits.length, 4)
  assert.ok(visits.every(world => world === 'kitchen-s'))
  assert.deepEqual(bad, [])
  console.log('ok  A full room cannot start a solo hunt')
} catch (e) {
  console.error(bad)
  throw e
} finally {
  clearInterval(tick)
  await browser?.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}

// preview() sets NODE_ENV=production. Keep the dev-only hooks in a
// fresh process without changing the mode of the packaged game above.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  execFileSync(process.execPath, ['tools/check-journey.mjs'], {
    env: {...process.env, NODE_ENV: 'development'}, stdio: 'inherit'
  })

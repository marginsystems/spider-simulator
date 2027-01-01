import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {preview} from 'vite'
import {execFileSync} from 'node:child_process'
import {client, mutedBrowser} from './check-journey.ts'
import type {Browser, Frame, Page, WebSocketRoute} from 'playwright-core'
import type {ClientMessage} from '../src/net/wire.ts'
import type {RelayNote, RelayPlayer, RelayRow} from './check-journey.ts'

const url = 'wss://rt.openwebarcade.test/v1/spider-simulator'
type Member = RelayPlayer & {send: (msg: RelayNote) => void}

const bad: string[] = [],
  members = new Set<Member>(),
  visits: string[] = []
let next = 1,
  full = true,
  away = false
const lines = new Set<WebSocketRoute>()
function relay(ws: WebSocketRoute) {
  lines.add(ws)
  const send = (msg: RelayNote) => {
    try {
      ws.send(JSON.stringify(msg))
    } catch {}
  }
  let me: Member | undefined
  ws.onMessage(raw => {
    const m = JSON.parse(String(raw)) as ClientMessage
    if (m.t === 'hello') {
      visits.push(m.world)
      if (away) return
      if (full && m.ticket === 'dev:Late') {
        send({t: 'error', code: 'full'})
        void ws.close({code: 4503})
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
    lines.delete(ws)
    if (members.delete(me!)) for (const other of members) other.send({t: 'leave', id: me!.id})
  })
}

const server = await preview({preview: {host: '127.0.0.1', port: 0}, logLevel: 'warn'})
const base = server.resolvedUrls!.local[0]
const tick = setInterval(() => {
  const players = [...members].map((p): RelayRow => [p.id, ...p.state])
  for (const p of members) p.send({t: 'snap', time: Date.now(), players})
}, 50)
let browser: Browser | undefined
async function open(name: string, framed = false) {
  const page = await client(browser!, bad)
  await page.routeWebSocket(url, relay)
  await page.addInitScript(
    ({server, ticket}) => {
      window.OWA = {realtime: {session: async () => ({server, ticket})}}
    },
    {server: url, ticket: 'dev:' + name},
  )
  let game: Page | Frame = page
  if (framed) {
    const host = base + 'test-frame.html'
    await page.route(host, r =>
      r.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><body style="margin:0"><iframe name="game" width="844" height="390" src="/?phone=1&room=legacy"></iframe></body>',
      }),
    )
    await page.goto(host)
    game = page.frame({name: 'game'})!
    assert.ok(game)
  } else await page.goto(base + '?phone=1', {waitUntil: 'commit'})
  await game.waitForFunction(
    () => document.body.dataset.screen === 'menu' && document.querySelector('#company')!.textContent,
    null,
    {timeout: 120000},
  )
  assert.equal(await game.locator('#privateRoom,#rooms,#together').count(), 0)
  return game
}

try {
  browser = await mutedBrowser()
  const a = await open('Fern', true),
    b = await open('Oak')
  await b.click('#play')
  await b.waitForFunction(() => document.body.dataset.screen === 'play')
  await a.waitForFunction(() => document.querySelector('#company')!.textContent === '1 other here now')
  assert.equal(members.size, 2)
  assert.deepEqual(visits, ['kitchen-s', 'kitchen-s'])
  await a.click('#play')
  await a.waitForFunction(() => document.body.dataset.screen === 'play')
  await b.waitForFunction(() => document.querySelector('#rivals')!.textContent.includes('Fern'))
  console.log('ok  Old invite links and plain Play join one shared kitchen')
  const shows = (page: Page | Frame, text: string) =>
    page
      .waitForFunction(text => document.querySelector('#company')!.textContent!.startsWith(text), text, {
        timeout: 40000,
      })
      .catch(async e => {
        console.error(
          text,
          await page.evaluate(() =>
            ['#toast', '#company', '#rivals', '#label']
              .map((k): string | null | undefined => document.querySelector(k)!.textContent)
              .concat(document.body.dataset.screen),
          ),
        )
        throw e
      })
  await b.evaluate(() => {
    window.seen = []
    new MutationObserver(() => window.seen.push(document.body.dataset.screen)).observe(document.body, {
      attributes: true,
      attributeFilter: ['data-screen'],
    })
  })
  away = true
  const before = visits.length
  for (const line of [...lines]) await line.close({code: 1001})
  members.clear()
  await shows(b, 'On your own')
  for (const end = Date.now() + 20000; visits.length === before && Date.now() < end;)
    await new Promise(r => setTimeout(r, 100))
  assert.ok(visits.length > before)
  assert.equal(members.size, 0)
  await shows(b, 'On your own')
  const tried = visits.length
  away = false
  await shows(b, '1 other here now')
  assert.deepEqual(await b.evaluate(() => window.seen.filter(s => s !== 'play' && s !== 'over')), [])
  assert.ok(visits.length > tried)
  console.log('ok  A broken line keeps the hunt going, and leads back to the same kitchen')
  await (b as Page).context().close()
  await (a as Frame).page().context().close()
  members.clear()
  const late = await open('Late')
  await late.waitForFunction(
    () =>
      document.querySelector('#company')!.textContent!.startsWith('On your own') &&
      !document.querySelector<HTMLButtonElement>('#play')!.disabled,
  )
  assert.equal(await late.locator('#label').textContent(), 'Play')
  await late.click('#play')
  await late.waitForFunction(() => document.body.dataset.screen === 'play')
  assert.equal(members.size, 0)
  full = false
  for (const end = Date.now() + 45000; !members.size && Date.now() < end;) await new Promise(r => setTimeout(r, 200))
  assert.equal(members.size, 1)
  assert.ok(['play', 'over'].includes((await late.getAttribute('body', 'data-screen'))!))
  assert.ok(visits.every(world => world === 'kitchen-s'))
  assert.deepEqual(bad, [])
  console.log('ok  Whoever finds the kitchen full hunts alone until there is room')
} catch (e) {
  console.error(bad)
  throw e
} finally {
  clearInterval(tick)
  await browser?.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  execFileSync(process.execPath, ['tools/check-journey.ts'], {
    env: {...process.env, NODE_ENV: 'development'},
    stdio: 'inherit',
  })

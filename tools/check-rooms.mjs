// Two-client private-room browser check on the built game. Run `npm run build` first.
// Launches Chrome muted, stubs WebGL draw calls for speed on CPU-only runners, and runs a room-isolating WebSocket relay mock.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {preview} from 'vite'

const server = await preview({preview: {port: 0}, logLevel: 'warn'})
const url = server.resolvedUrls.local[0]
const wsUrl = 'wss://rt.openwebarcade.test/v1/spider-simulator'
const browser = await chromium.launch({
  ...(process.env.CHROME ? {executablePath: process.env.CHROME} : {channel: 'chrome'}),
  args: ['--mute-audio', '--enable-automation', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const cdp = await browser.newBrowserCDPSession()
assert.ok((await cdp.send('Browser.getBrowserCommandLine')).arguments.includes('--mute-audio'))
await cdp.detach()

const bad = []
const rooms = new Map() // world -> Set<{id, name, state, send}>
let nextId = 1, tick = 0, refuseWorld = ''

function relay(ws) {
  const send = msg => { try { ws.send(JSON.stringify(msg)) } catch {} }
  let me = null, world = ''
  ws.onMessage(raw => {
    const m = JSON.parse(String(raw))
    if (m.t === 'hello') {
      world = m.world
      if (refuseWorld && world === refuseWorld) {
        send({t: 'error', code: 'full', message: 'room full'})
        ws.close({code: 4503})
        return
      }
      if (!rooms.has(world)) rooms.set(world, new Set())
      const members = rooms.get(world)
      const name = String(m.ticket || '').replace(/^dev:/, '') || 'Guest'
      const id = (nextId++).toString(36)
      me = {id, name, profile: {}, state: [], send}
      const players = [...members].map(p => ({id: p.id, name: p.name, profile: p.profile, state: p.state}))
      send({t: 'welcome', id, room: 'spider-simulator/' + world, tickMs: 50, players, cosmetics: true})
      for (const peer of members) peer.send({t: 'join', player: {id: me.id, name: me.name, profile: me.profile, state: me.state}})
      members.add(me)
    } else if (m.t === 'state' && me) {
      me.state = m.s
      const members = rooms.get(world)
      if (!members) return
      const snap = {t: 'snap', tick: ++tick, time: Date.now(), players: [[me.id, ...me.state]]}
      for (const peer of members) peer.send(snap)
    } else if (m.t === 'event' && me) {
      const members = rooms.get(world)
      if (!members) return
      for (const peer of members) if (peer !== me) peer.send({t: 'event', from: me.id, e: m.e})
    }
  })
  ws.onClose(() => {
    if (!me) return
    const members = rooms.get(world)
    if (!members) return
    members.delete(me)
    for (const peer of members) peer.send({t: 'leave', id: me.id})
    if (members.size === 0) rooms.delete(world)
  })
}

async function openClient(name, framed) {
  const ctx = await browser.newContext({viewport: {width: 844, height: 390}})
  const page = await ctx.newPage()
  page.on('pageerror', e => bad.push(`${name}: ${e.message}`))
  page.on('console', m => { if (m.type() === 'error') bad.push(`${name}: ${m.text()} ${m.location().url}`) })
  await page.routeWebSocket(wsUrl, relay)
  await page.addInitScript(({wsUrl, name}) => {
    localStorage.setItem('spider-taught', '1')
    window.OWA = {realtime: {session: async () => ({server: wsUrl, ticket: 'dev:' + name})}}
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      WebGL2RenderingContext.prototype[k] = () => {}
    }
  }, {wsUrl, name})
  if (framed) {
    const hostUrl = url + '__host.html'
    await page.route(hostUrl, r => r.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><body style="margin:0"><iframe id="game" src="${url}" style="width:844px;height:390px;border:0"></iframe><script>window.roomEvents=[];window.addEventListener('message',e=>{if(e.data?.owa==='room')window.roomEvents.push(e.data)})</script></body>`,
    }))
    await page.goto(hostUrl, {waitUntil: 'commit'})
    await page.waitForSelector('#game')
    const frame = page.frames().find(f => f !== page.mainFrame())
    assert.ok(frame, 'iframe did not mount')
    await frame.waitForFunction(() => document.body?.dataset?.screen === 'menu' && !document.querySelector('#privateRoom')?.hidden, null, {timeout: 120000, polling: 100})
    return {ctx, page, target: frame}
  }
  await page.goto(url, {waitUntil: 'commit'})
  await page.waitForFunction(() => document.body.dataset.screen === 'menu' && !document.querySelector('#privateRoom').hidden, null, {timeout: 120000, polling: 100})
  return {ctx, page, target: page}
}

const step = label => console.log('ok  ' + label)
try {
  const clientA = await openClient('Pip', true)
  const a = clientA.target
  await a.waitForFunction(() => document.querySelector('#company').textContent && !document.querySelector('#company').textContent.startsWith('Opening'), null, {timeout: 30000})
  assert.equal(rooms.get('kitchen-s')?.size, 1)
  step('client A joins the open kitchen inside a host frame')

  // Typing game shortcut letters inside #roomCode must not trigger shortcuts or close the modal.
  await a.click('#privateRoom')
  await a.waitForSelector('#rooms[open]')
  await a.click('#roomCode')
  await a.type('#roomCode', 'mcjkx ')
  const guarded = await a.evaluate(() => ({
    open: document.querySelector('#rooms').open,
    value: document.querySelector('#roomCode').value,
    screen: document.body.dataset.screen,
    training: document.querySelector('#training').open,
    journalInert: document.querySelector('#journal').inert,
    closetInert: document.querySelector('#closet').inert,
  }))
  assert.deepEqual(guarded, {open: true, value: 'mcjkx ', screen: 'menu', training: false, journalInert: true, closetInert: true})
  step('typing shortcuts in #roomCode stays inside the room dialog')

  // Create private kitchen -> 45-bit word-token code, parent notified, status prefixed.
  await a.click('#roomCreate')
  await a.waitForFunction(() => !document.querySelector('#rooms').open && /^Room [a-z]+-[0-9a-z]{8} · (?!Opening)/.test(document.querySelector('#company').textContent), null, {timeout: 30000})
  await clientA.page.waitForFunction(() => window.roomEvents.length >= 1, null, {timeout: 10000})
  const eventsAfterCreate = await clientA.page.evaluate(() => window.roomEvents.slice())
  assert.equal(eventsAfterCreate.length, 1)
  const code = eventsAfterCreate[0].room
  assert.match(code, /^[a-z]+-[0-9a-z]{8}$/)
  const world = code + '-s'
  assert.equal(rooms.get(world)?.size, 1)
  assert.equal(rooms.has('kitchen-s'), false)
  step('creating a private kitchen switches rooms and notifies the parent host')

  // Client B starts in the public kitchen, isolated from Client A's private room.
  const clientB = await openClient('Fern', false)
  const b = clientB.target
  await b.waitForFunction(() => document.querySelector('#company').textContent && !document.querySelector('#company').textContent.startsWith('Opening'), null, {timeout: 30000})
  assert.equal(rooms.get('kitchen-s')?.size, 1)
  assert.equal(rooms.get(world)?.size, 1)
  step('a second player starts isolated in the public kitchen')

  // Client B pastes Client A's full invite URL to join the private room.
  await b.click('#privateRoom')
  await b.waitForSelector('#rooms[open]')
  await b.fill('#roomCode', `https://openwebarcade.com/games/spider-simulator?room=${code}`)
  await b.click('#roomForm button[type="submit"]')
  await b.waitForFunction(c => { const t = document.querySelector('#company').textContent; return t.startsWith(`Room ${c} · `) && !t.endsWith('Opening the kitchen') }, code, {timeout: 30000})
  assert.equal(rooms.get(world)?.size, 2)
  assert.equal(rooms.has('kitchen-s'), false)
  // Client B enters play so Client A sees 1 live rival in the shared private room.
  await b.click('#play')
  await b.waitForFunction(() => document.body.dataset.screen === 'play', null, {timeout: 30000})
  await a.waitForFunction(c => document.querySelector('#company').textContent === `Room ${c} · 1 other here now`, code, {timeout: 30000})
  step('joining via pasted invite URL connects both players in the same private room')

  // Client A returns to the open kitchen and notifies the parent host to clear ?room=.
  await a.click('#privateRoom')
  await a.waitForSelector('#rooms[open]')
  await a.click('#roomPublic')
  await a.waitForFunction(() => { const t = document.querySelector('#company').textContent; return t && !t.startsWith('Room ') && !t.startsWith('Opening') }, null, {timeout: 30000})
  await clientA.page.waitForFunction(() => window.roomEvents.length >= 2, null, {timeout: 10000})
  assert.equal(rooms.get('kitchen-s')?.size, 1)
  assert.equal(rooms.get(world)?.size, 1)
  const eventsAfterPublic = await clientA.page.evaluate(() => window.roomEvents.slice())
  assert.deepEqual(eventsAfterPublic.at(-1), {owa: 'room', room: ''})
  step('returning to the open kitchen leaves the private room and clears the host room')

  // Asynchronous server refusal (full room) resets active room to open kitchen and clears host ?room=.
  refuseWorld = 'full-room-s'
  await a.click('#privateRoom')
  await a.waitForSelector('#rooms[open]')
  await a.fill('#roomCode', 'full-room')
  await a.click('#roomForm button[type="submit"]')
  await a.waitForFunction(() => document.querySelector('#company').textContent === 'It is full right now', null, {timeout: 30000})
  await clientA.page.waitForFunction(() => window.roomEvents.length >= 4, null, {timeout: 10000})
  const eventsAfterRefusal = await clientA.page.evaluate(() => window.roomEvents.slice())
  assert.deepEqual(eventsAfterRefusal.slice(-2), [{owa: 'room', room: 'full-room'}, {owa: 'room', room: ''}])
  await a.click('#privateRoom')
  await a.waitForSelector('#rooms[open]')
  const afterRefusal = await a.evaluate(() => ({
    status: document.querySelector('#roomCurrent').textContent,
    publicHidden: document.querySelector('#roomPublic').hidden,
  }))
  assert.deepEqual(afterRefusal, {status: 'Not connected to a kitchen', publicHidden: true})
  step('asynchronous room refusal resets room state and notifies the parent host')

  // Leaving a private room via the Timed hunt toggle clears the host room too.
  refuseWorld = ''
  await a.fill('#roomCode', 'cedar-77')
  await a.click('#roomForm button[type="submit"]')
  await a.waitForFunction(() => { const t = document.querySelector('#company').textContent; return t.startsWith('Room cedar-77 · ') && !t.endsWith('Opening the kitchen') }, null, {timeout: 30000})
  await clientA.page.waitForFunction(() => window.roomEvents.length >= 5, null, {timeout: 10000})
  await a.click('#together')
  await a.waitForFunction(() => document.body.dataset.screen === 'play', null, {timeout: 30000})
  await clientA.page.waitForFunction(() => window.roomEvents.length >= 6, null, {timeout: 10000})
  assert.deepEqual(await clientA.page.evaluate(() => window.roomEvents.slice(-2)), [{owa: 'room', room: 'cedar-77'}, {owa: 'room', room: ''}])
  step('leaving a private room via Timed hunt clears the host room')

  await clientB.ctx.close()
  await clientA.ctx.close()
  assert.deepEqual(bad, [])
  step('no errors')
} catch (e) {
  console.error(e, '\nErrors on the page:', bad)
  process.exitCode = 1
} finally {
  await browser.close()
  await new Promise(r => server.httpServer.close(r))
}

// Functional browser checks. Use the real room clock, wire, controls and spider
// movement. Draw calls are stubs here, the visual pass runs separately.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {ORIGIN} from '../adventure/world.js'

export async function mutedBrowser() {
  const chrome = process.env.CHROME ? {executablePath: process.env.CHROME}
    : process.env.CI && !process.env.MERGESTORM_BOX ? {channel: 'chrome'} : {}
  const browser = await chromium.launch({...chrome, headless: true,
    args: ['--mute-audio', '--enable-automation', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
      '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']})
  try {
    const cdp = await browser.newBrowserCDPSession()
    const command = await cdp.send('Browser.getBrowserCommandLine')
    assert.ok(command.arguments.includes('--mute-audio'), 'must be muted before the first game page opens')
    await cdp.detach()
    return browser
  } catch (err) { await browser.close(); throw err }
}

export async function client(browser, bad) {
  const ctx = await browser.newContext({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true})
  const page = await ctx.newPage()
  const report = text => {
    if (!bad.includes(text)) { bad.push(text); console.error(text) }
  }
  page.on('pageerror', e => report(e.stack || e.message))
  page.on('console', m => { if (m.type() === 'error') report(m.text() + ' ' + m.location().url) })
  await page.addInitScript(() => {
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'off')
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'])
      WebGL2RenderingContext.prototype[k] = () => {}
  })
  return page
}

async function enter(page) {
  await page.click('#play')
  await page.waitForFunction(() => game.screen === 'play' && net.run.entered && net.status === 'online')
  return page.evaluate(() => ({id: net.me, life: net.run.life}))
}

async function descend(page, identity) {
  console.log('    Spider', identity.id, 'has not caught anything.')
  await page.evaluate(() => {
    flies.ahead = () => null // or one sits right in its way to help a beginner, and is caught in passing
    player.pos.set(.44, .0052, -.357)
    player.safe.copy(player.pos)
    player.vel.set(0, 0, 0)
    player.forward.set(0, 0, -1)
    cam.yaw = 0
    window.trail = []
    window.originScene = scene
    const record = () => {
      trail.push([player.pos.y, spider.root.position.y, player.pos.z, player.pos.x])
      if (!net.street && trail.length < 2000) requestAnimationFrame(record)
    }
    record()
  })
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(([x, y, z]) => net.street && player.pos.z <= z + 2.22 &&
      Math.abs(player.pos.x - x) < .1 && Math.abs(player.pos.y - y) < .02, ORIGIN.toArray(), {timeout: 45000})
  } finally { await page.keyboard.up('w') }
  const result = await page.evaluate(() => ({
    id: net.me, life: net.run.life, caught: game.caught, status: net.status, hidden: document.querySelector('#rivals').hidden,
    climbing: trail.filter(([y, body]) => [y, body].some(v => v < -.05 && v > -.7)).length,
    sameScene: scene === originScene && scene.getObjectById(spider.root.id) === spider.root,
    largestStep: trail.slice(1).reduce((max, [y,,z,x], i) => Math.max(max,
      Math.hypot(y - trail[i][0], z - trail[i][2], x - trail[i][3])), 0),
  }))
  assert.equal(result.id, identity.id)
  assert.equal(result.life, identity.life)
  assert.equal(result.caught, 0, 'nobody has to catch a fly first')
  assert.equal(result.status, 'online')
  assert.ok(!result.hidden, 'the list of players stays on the way down')
  assert.ok(result.sameScene, 'the original spider stays in the same scene')
  assert.ok(result.largestStep < .04, 'jump in towel path of ' + result.largestStep + ' m')
  assert.ok(result.climbing > 3, 'spider should traverse the towel over several frames')
  console.log('ok  Spider', identity.id, 'climbs down the towel over', result.climbing, 'frames without changing rooms')
}

export async function checkJourney() {
  const server = await createServer({server: {host: '127.0.0.1', port: 0, hmr: false}, logLevel: 'warn'})
  const bad = [], clients = [], worlds = []
  let browser
  try {
    await server.listen()
    browser = await mutedBrowser()
    const url = server.resolvedUrls.local[0] + '?test&phone=1'
    async function open() {
      const page = await client(browser, bad)
      clients.push(page)
      page.on('websocket', socket => socket.url().endsWith('/kitchen') && socket.on('framesent', ({payload}) => {
        const m = JSON.parse(String(payload))
        if (m.t === 'hello') worlds.push(m.world)
        if (m.t === 'event' && m.e?.k === 'raid' && JSON.stringify(m.e).length > 480) bad.push('oversize crossing packet')
      }))
      await page.goto(url, {waitUntil: 'commit'})
      await page.waitForFunction(() => window.net?.status === 'online' && window.journey && game.screen === 'menu', null, {timeout: 120000})
      // Keep both simulations running without uploading two complete copies
      // of the tunnel and street to a software GPU. Preserve matrix updates
      // needed for aim, camera tracking and the kitchen's visibility tests.
      console.log('    Connected spider', await page.evaluate(() => {
        const {renderer} = lens
        renderer.render = (scene, camera) => {
          scene.updateMatrixWorld()
          if (!camera.parent) camera.updateMatrixWorld()
        }
        renderer.setRenderTarget = renderer.clear = () => {}
        return net.me
      }))
      return page
    }
    const a = await open(), b = await open()
    // A load that breaks off leaves nothing behind for the next try to stand beside.
    // Once while its files come, once when it is all but there.
    await b.route('**/street/roach.glb', route => route.fulfill({body: 'not a model'}))
    // Only what the way down adds is looked at. The kitchen itself still changes behind the menu: a body for whoever comes
    // next joins it, and the backdrop of the loading screen leaves.
    await b.waitForFunction(() => performance.getEntriesByName('boot: others').length, null, {timeout: 120000, polling: 100})
    const early = await b.evaluate(async () => {
      window.fromBelow = []
      scene.add = function (...all) {
        if (new Error().stack.includes('/adventure/')) fromBelow.push(...all)
        return Object.getPrototypeOf(this).add.apply(this, all)
      }
      window.leftBehind = () => fromBelow.filter(o => o.parent).map(o => o.name || o.type)
      await journey.prepare()
      return {left: leftBehind(), ready: journey.ready}
    })
    await b.unroute('**/street/roach.glb')
    const late = await b.evaluate(async () => {
      const {rehearse} = lens
      lens.rehearse = () => { lens.rehearse = rehearse; throw new Error('Cut off by the check') }
      await journey.prepare()
      delete scene.add
      return {came: fromBelow.length, left: leftBehind(), ready: journey.ready}
    })
    assert.deepEqual(early, {left: [], ready: false})
    assert.ok(late.came, 'the second try has to get as far as the kitchen')
    assert.deepEqual([late.left, late.ready], [[], false])
    console.log('ok  A way down that broke off is cleared away')
    // At the menu, where no swatter gets a spider that sits and waits.
    await a.evaluate(() => { journey.prepare() })
    await a.waitForFunction(() => journey.ready, null, {timeout: 120000})
    const ia = await enter(a), ib = await enter(b)
    await a.waitForFunction(id => net.rivals.get(id)?.body?.shown, ib.id)
    await b.waitForFunction(id => net.rivals.get(id)?.body?.shown, ia.id)
    // The observer remains in the kitchen, sheltered while the other client
    // streams the route. This avoids a swat during a long CPU-only load.
    await b.click('#pause')
    await b.waitForFunction(() => game.screen === 'pause')
    await descend(a, ia)
    assert.deepEqual(await enter(b), ib)
    await b.waitForFunction(id => {
      const r = net.rivals.get(id)
      const floor = net.streetView().players.get(id)
      return !net.street && r?.street && floor && Math.abs(floor.pos.z - 2.22) < .08 &&
        !r.body && r.tag?.isConnected && r.tag.classList.contains('apart') && r.tag.far.textContent.startsWith('↓') && !r.silk && !net.foes.some(f => f.foe === id)
    }, ia.id)
    assert.equal(await a.evaluate(() => net.streetView().players.size), 0)
    await a.waitForFunction(id => net.rivals.get(id)?.body?.shown && !net.foes.length, ib.id)
    console.log('ok  Spiders remain visible across the table and floor without mixing contacts or silk')
    const watching = a.waitForFunction(id => {
      const body = net.rivals.get(id)?.body
      return body?.shown && body.drawn.visible && body.pos.y < -.65 && body.pos.y > -.77
    }, ib.id, {timeout: 150000})
    await Promise.all([watching, descend(b, ib)])
    console.log('ok  A spider at floor level sees the other reaching the bottom of the towel')
    for (const [page, other] of [[a, ib], [b, ia]]) {
      await page.waitForFunction(id => {
        const view = net.streetView(), visitor = view.players.get(id)
        return visitor && Math.abs(visitor.pos.x) < .1 && Math.abs(visitor.pos.y) < .02 &&
          Math.abs(visitor.pos.z - 2.22) < .08 && view.actors.length === 2 && view.time > 0
      }, other.id)
    }
    assert.deepEqual(worlds, ['kitchen-s', 'kitchen-s'])
    const clocks = await Promise.all(clients.map(p => p.evaluate(() => ({time: net.streetView().time, host: net.table.host}))))
    assert.equal(clocks[0].host, clocks[1].host)
    assert.ok(Math.abs(clocks[0].time - clocks[1].time) < .6)
    const [leader, next] = clocks[0].host === ia.id ? [a, b] : [b, a]
    await leader.context().close()
    await next.waitForFunction(() => net.table.hosting() && net.streetView().actors.length === 2 && !net.streetView().players.size)
    console.log('ok  Both clients see one another and the same patrol, and the patrol survives host departure')
    await next.keyboard.down('s')
    try { await next.waitForFunction(() => !net.street && !player.outside && player.pos.y > 0 &&
      Math.abs(player.pos.x - .44) < .1 && player.pos.z > -.39, null, {timeout: 45000}) }
    finally { await next.keyboard.up('s') }
    assert.deepEqual(await next.evaluate(() => ({id: net.me, life: net.run.life})), next === a ? ia : ib)
    // A fly may sit right where it comes up. Beginners who go without for long get calm ones, and walking into one is a catch.
    assert.ok(await next.evaluate(() => scene === originScene && game.caught < 2 && !document.querySelector('#rivals').hidden &&
      game.screen === 'play' && net.status === 'online'))
    assert.deepEqual(worlds, ['kitchen-s', 'kitchen-s'])
    assert.deepEqual(bad, [])
    console.log('ok  Walking back to the towel returns to the kitchen with the same life')
  } catch (error) {
    for (const p of clients) if (!p.isClosed()) console.error(await p.evaluate(() => ({
      screen: document.body.dataset.screen, company: document.querySelector('#company')?.textContent,
      pos: window.player?.pos.toArray(), caught: window.game?.caught, ready: window.journey?.ready, street: window.net?.street,
      host: window.net?.table.host, id: window.net?.me, trail: window.trail?.slice(-5)
    })).catch(() => null))
    console.error(bad)
    throw error
  } finally {
    await browser?.close()
    await server.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await checkJourney()

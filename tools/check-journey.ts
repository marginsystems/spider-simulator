import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {ORIGIN} from '../adventure/world.ts'
import type {Browser, Page} from 'playwright-core'
import type {Scene} from 'three'
import type {Flies} from '../src/flies.ts'
import type {ClientMessage} from '../src/net/wire.ts'
import type {TrailPoint} from './hooks.d.ts'

export async function mutedBrowser() {
  const chrome = process.env.CHROME
    ? {executablePath: process.env.CHROME}
    : process.env.CI && !process.env.MERGESTORM_BOX
      ? {channel: 'chrome'}
      : {}
  const browser = await chromium.launch({
    ...chrome,
    headless: true,
    args: [
      '--mute-audio',
      '--enable-automation',
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
      '--ignore-gpu-blocklist',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
    ],
  })
  try {
    const cdp = await browser.newBrowserCDPSession()
    const command = await cdp.send('Browser.getBrowserCommandLine')
    assert.ok(command.arguments.includes('--mute-audio'), 'must be muted before the first game page opens')
    await cdp.detach()
    return browser
  } catch (err) {
    await browser.close()
    throw err
  }
}

export async function client(browser: Browser, bad: string[]) {
  const ctx = await browser.newContext({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true})
  const page = await ctx.newPage()
  const report = (text: string) => {
    if (!bad.includes(text)) {
      bad.push(text)
      console.error(text)
    }
  }
  page.on('pageerror', e => report(e.stack || e.message))
  page.on('console', m => {
    if (m.type() === 'error') report(m.text() + ' ' + m.location().url)
  })
  await page.addInitScript(() => {
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'off')
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const)
      WebGL2RenderingContext.prototype[k] = () => {}
  })
  return page
}

export type RelayPlayer = {id: string; name: string; state: readonly number[]}
export type RelayRow = [id: string, ...state: number[]]
export type RelayNote =
  | {t: 'welcome'; id: string; room: string; players: RelayPlayer[]; cosmetics?: boolean; tickMs?: number}
  | {t: 'join'; player: RelayPlayer}
  | {t: 'leave'; id: string}
  | {t: 'event'; from: string; e: {k: string}}
  | {t: 'snap'; time: number; tick?: number; players: RelayRow[]}
  | {t: 'error'; code: string}
type Identity = Awaited<ReturnType<typeof enter>>
type Trail = TrailPoint[]

async function enter(page: Page) {
  await page.click('#play')
  await page.waitForFunction(
    () => window.game.screen === 'play' && window.net.run.entered && window.net.status === 'online',
  )
  return page.evaluate(() => ({id: window.net.me, life: window.net.run.life}))
}

async function descend(page: Page, identity: Identity) {
  console.log('    Spider', identity.id, 'has not caught anything.')
  await page.evaluate(() => {
    window.unnoticed = 0
    window.player.pos.set(0.44, 0.0052, -0.357)
    window.player.safe.copy(window.player.pos)
    window.player.vel.set(0, 0, 0)
    window.player.forward.set(0, 0, -1)
    window.cam.yaw = 0
    window.trail = []
    window.originScene = window.scene
    const record = () => {
      ;(window.trail as Trail).push([
        window.player.pos.y,
        window.spider.root.position.y,
        window.player.pos.z,
        window.player.pos.x,
      ])
      if (!window.net.street && (window.trail as Trail).length < 2000) requestAnimationFrame(record)
    }
    record()
  })
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(
      ([x, y, z]) =>
        window.net.street &&
        window.player.pos.z <= z + 2.22 &&
        Math.abs(window.player.pos.x - x) < 0.1 &&
        Math.abs(window.player.pos.y - y) < 0.02,
      ORIGIN.toArray(),
      {timeout: 45000},
    )
  } finally {
    await page.keyboard.up('w')
  }
  const result = await page.evaluate(() => ({
    id: window.net.me,
    life: window.net.run.life,
    caught: window.game.caught,
    unnoticed: window.unnoticed,
    status: window.net.status,
    hidden: document.querySelector<HTMLElement>('#rivals')!.hidden,
    climbing: (window.trail as Trail).filter(([y, body]) => [y, body].some(v => v < -0.05 && v > -0.7)).length,
    sameScene:
      window.scene === window.originScene && window.scene.getObjectById(window.spider.root.id) === window.spider.root,
    largestStep: (window.trail as Trail)
      .slice(1)
      .reduce(
        (max, [y, , z, x], i) =>
          Math.max(
            max,
            Math.hypot(
              y - (window.trail as Trail)[i][0],
              z - (window.trail as Trail)[i][2],
              x - (window.trail as Trail)[i][3],
            ),
          ),
        0,
      ),
  }))
  assert.equal(result.id, identity.id)
  assert.equal(result.life, identity.life)
  assert.ok(result.unnoticed, 'the game no longer tells the flies here where the spider is')
  assert.equal(result.caught, 0, 'nobody has to catch a fly first')
  assert.equal(result.status, 'online')
  assert.ok(!result.hidden, 'the list of players stays on the way down')
  assert.ok(result.sameScene, 'the original spider stays in the same scene')
  assert.ok(result.largestStep < 0.04, 'jump in towel path of ' + result.largestStep + ' m')
  assert.ok(result.climbing > 3, 'spider should traverse the towel over several frames')
  console.log('ok  Spider', identity.id, 'climbs down the towel over', result.climbing, 'frames without changing rooms')
}

export async function checkJourney() {
  const server = await createServer({server: {host: '127.0.0.1', port: 0, hmr: false}, logLevel: 'warn'})
  const bad: string[] = [],
    clients: Page[] = [],
    worlds: string[] = []
  let browser: Browser | undefined
  try {
    await server.listen()
    browser = await mutedBrowser()
    const url = server.resolvedUrls!.local[0] + '?test&phone=1'
    async function open() {
      const page = await client(browser!, bad)
      clients.push(page)
      page.on(
        'websocket',
        socket =>
          socket.url().endsWith('/kitchen') &&
          socket.on('framesent', ({payload}) => {
            const m = JSON.parse(String(payload)) as ClientMessage
            if (m.t === 'hello') worlds.push(m.world)
            if (m.t === 'event' && m.e?.k === 'raid' && JSON.stringify(m.e).length > 480)
              bad.push('oversize crossing packet')
          }),
      )
      await page.goto(url, {waitUntil: 'commit'})
      await page.waitForFunction(
        () => window.net?.status === 'online' && window.journey && window.game.screen === 'menu',
        null,
        {timeout: 120000},
      )
      console.log(
        '    Connected spider',
        await page.evaluate(() => {
          const {renderer} = window.lens,
            kitchen = Object.getPrototypeOf(window.flies) as Flies,
            {update} = kitchen,
            away = new window.T.Vector3(0, -9, 0)
          window.unnoticed = 0
          kitchen.update = (dt, time, spider, ...rest) => {
            if (spider.y > away.y) window.unnoticed++
            return update(dt, time, away, ...rest)
          }
          renderer.render = (scene, camera) => {
            scene.updateMatrixWorld()
            if (!camera.parent) camera.updateMatrixWorld()
          }
          renderer.setRenderTarget = renderer.clear = () => {}
          return window.net.me
        }),
      )
      return page
    }
    const a = await open(),
      b = await open()
    await b.route('**/street/roach.glb', route => route.fulfill({body: 'not a model'}))
    await b.waitForFunction(() => performance.getEntriesByName('boot: others').length, null, {
      timeout: 120000,
      polling: 100,
    })
    const early = await b.evaluate(async () => {
      window.fromBelow = []
      window.scene.add = function (...all) {
        if (new Error().stack!.includes('/adventure/')) window.fromBelow.push(...all)
        return (Object.getPrototypeOf(this) as Scene).add.apply(this, all)
      }
      window.leftBehind = () => window.fromBelow.filter(o => o.parent).map(o => o.name || o.type)
      await window.journey.prepare()
      return {left: window.leftBehind(), ready: window.journey.ready}
    })
    await b.unroute('**/street/roach.glb')
    const late = await b.evaluate(async () => {
      const {rehearse} = window.lens
      window.lens.rehearse = () => {
        window.lens.rehearse = rehearse
        throw new Error('Cut off by the check')
      }
      await window.journey.prepare()
      delete (window.scene as Partial<Scene>).add
      return {came: window.fromBelow.length, left: window.leftBehind(), ready: window.journey.ready}
    })
    assert.deepEqual(early, {left: [], ready: false})
    assert.ok(late.came, 'the second try has to get as far as the kitchen')
    assert.deepEqual([late.left, late.ready], [[], false])
    console.log('ok  A way down that broke off is cleared away')
    await a.evaluate(() => {
      void window.journey.prepare()
    })
    await a.waitForFunction(() => window.journey.ready, null, {timeout: 120000})
    const ia = await enter(a),
      ib = await enter(b)
    await a.waitForFunction(id => window.net.rivals.get(id)?.body?.shown, ib.id)
    await b.waitForFunction(id => window.net.rivals.get(id)?.body?.shown, ia.id)
    await b.click('#pause')
    await b.waitForFunction(() => window.game.screen === 'pause')
    await descend(a, ia)
    assert.deepEqual(await enter(b), ib)
    await b.waitForFunction(id => {
      const r = window.net.rivals.get(id)
      const floor = window.net.streetView().players.get(id)
      return (
        !window.net.street &&
        r?.street &&
        floor &&
        Math.abs(floor.pos.z - 2.22) < 0.08 &&
        !r.body &&
        r.tag?.isConnected &&
        r.tag.classList.contains('apart') &&
        r.tag.far.textContent.startsWith('↓') &&
        !r.silk &&
        !window.net.foes.some(f => f.foe === id)
      )
    }, ia.id)
    assert.equal(await a.evaluate(() => window.net.streetView().players.size), 0)
    await a.waitForFunction(id => window.net.rivals.get(id)?.body?.shown && !window.net.foes.length, ib.id)
    console.log('ok  Spiders remain visible across the table and floor without mixing contacts or silk')
    const watching = a.waitForFunction(
      id => {
        const body = window.net.rivals.get(id)?.body
        return body?.shown && body.drawn.visible && body.pos.y < -0.65 && body.pos.y > -0.77
      },
      ib.id,
      {timeout: 150000},
    )
    await Promise.all([watching, descend(b, ib)])
    console.log('ok  A spider at floor level sees the other reaching the bottom of the towel')
    for (const [page, other] of [
      [a, ib],
      [b, ia],
    ] as const) {
      await page.waitForFunction(id => {
        const view = window.net.streetView(),
          visitor = view.players.get(id)
        return (
          visitor &&
          Math.abs(visitor.pos.x) < 0.1 &&
          Math.abs(visitor.pos.y) < 0.02 &&
          Math.abs(visitor.pos.z - 2.22) < 0.08 &&
          view.actors.length === 2 &&
          view.time > 0
        )
      }, other.id)
    }
    assert.deepEqual(worlds, ['kitchen-s', 'kitchen-s'])
    const clocks = await Promise.all(
      clients.map(p => p.evaluate(() => ({time: window.net.streetView().time, host: window.net.table.host}))),
    )
    assert.equal(clocks[0].host, clocks[1].host)
    assert.ok(Math.abs(clocks[0].time - clocks[1].time) < 0.6)
    const [leader, next] = clocks[0].host === ia.id ? [a, b] : [b, a]
    await leader.context().close()
    await next.waitForFunction(
      () =>
        window.net.table.hosting() &&
        window.net.streetView().actors.length === 2 &&
        !window.net.streetView().players.size,
    )
    console.log('ok  Both clients see one another and the same patrol, and the patrol survives host departure')
    await next.keyboard.down('s')
    try {
      await next.waitForFunction(
        () =>
          !window.net.street &&
          !window.player.outside &&
          window.player.pos.y > 0 &&
          Math.abs(window.player.pos.x - 0.44) < 0.1 &&
          window.player.pos.z > -0.39,
        null,
        {timeout: 45000},
      )
    } finally {
      await next.keyboard.up('s')
    }
    assert.deepEqual(await next.evaluate(() => ({id: window.net.me, life: window.net.run.life})), next === a ? ia : ib)
    assert.ok(
      await next.evaluate(
        () =>
          window.scene === window.originScene &&
          !window.game.caught &&
          !document.querySelector<HTMLElement>('#rivals')!.hidden &&
          window.game.screen === 'play' &&
          window.net.status === 'online',
      ),
    )
    assert.deepEqual(worlds, ['kitchen-s', 'kitchen-s'])
    assert.deepEqual(bad, [])
    console.log('ok  Walking back to the towel returns to the kitchen with the same life')
  } catch (error) {
    for (const p of clients)
      if (!p.isClosed())
        console.error(
          await p
            .evaluate(() => ({
              screen: document.body.dataset.screen,
              company: document.querySelector('#company')?.textContent,
              pos: window.player?.pos.toArray(),
              caught: window.game?.caught,
              ready: window.journey?.ready,
              street: window.net?.street,
              host: window.net?.table.host,
              id: window.net?.me,
              trail: (window.trail as Trail | undefined)?.slice(-5),
            }))
            .catch(() => null),
        )
    console.error(bad)
    throw error
  } finally {
    await browser?.close()
    await server.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await checkJourney()

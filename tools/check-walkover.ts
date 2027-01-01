import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import type {Browser, Page, WebSocketRoute} from 'playwright-core'
import type {ClientMessage} from '../src/net/wire.ts'
import type {Swatter} from '../src/swatter.ts'
import type {RelayNote, RelayPlayer, RelayRow} from './check-journey.ts'

const external = process.env.WALKOVER_RELAY
if (external) assert.match(external, /^ws:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//)
const server = await createServer({server: {host: '127.0.0.1', hmr: false}, logLevel: 'warn'})
const peers = new Map<RelayPlayer, (note: RelayNote) => void>(),
  errors: string[] = [],
  pages: Page[] = []
const both = <R>(fn: (page: Page, i: number) => Promise<R>) => Promise.all(pages.map(fn))
let browser: Browser | undefined,
  beat: NodeJS.Timeout | undefined,
  tick = 0

function relay(ws: WebSocketRoute) {
  const send = (m: RelayNote) => ws.send(JSON.stringify(m))
  let me: RelayPlayer
  ws.onMessage(raw => {
    const m = JSON.parse(raw as string) as ClientMessage
    if (m.t === 'hello') {
      const name = m.ticket.slice(4),
        id = name === 'Pip' ? '1' : '2'
      me = {id, name, state: []}
      send({t: 'welcome', room: m.world, id, tickMs: 50, players: [...peers.keys()]})
      for (const tell of peers.values()) tell({t: 'join', player: me})
      peers.set(me, send)
    } else if (m.t === 'state') me.state = m.s
    else if (m.t === 'event') {
      for (const [peer, tell] of peers) if (peer !== me) tell({t: 'event', from: me.id, e: m.e})
    }
  })
  ws.onClose(() => peers.delete(me))
}

async function open(name: string) {
  const url = server.resolvedUrls!.local[0],
    mp = external || url.replace('http:', 'ws:') + 'relay'
  const page = await browser!.newPage({viewport: {width: 720, height: 405}})
  page.on('pageerror', e => errors.push(name + ': ' + e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(name + ': ' + m.text())
  })
  await page.route('**/*', r => (r.request().url().startsWith(url) ? r.continue() : r.abort()))
  if (!external) await page.routeWebSocket(mp, relay)
  await page.addInitScript(() => {
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'off')
    for (const draw of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const)
      WebGL2RenderingContext.prototype[draw] = () => {}
  })
  await page.goto(url + '?' + new URLSearchParams({test: '1', phone: '1', room: 'walkover', name, mp}), {
    waitUntil: 'commit',
  })
  await page.waitForFunction(() => window.game?.screen === 'menu' && window.net?.status === 'online', null, {
    timeout: 150000,
  })
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  page.setDefaultTimeout(12000)
  return page
}

async function cross(moving: boolean) {
  const [walker, base] = pages
  await both((page, i) =>
    page.evaluate(
      z => {
        window.player.reset()
        window.player.pos.set(-0.245, 0.0052, z)
        window.player.forward.set(0, 0, -1)
        window.cam.yaw = window.game.idle = 0
        window.cam.free = 10
        window.view.reset()
      },
      i ? 0.372 : 0.418,
    ),
  )
  await both((page, i) =>
    page.waitForFunction(
      z => {
        const r = window.net.rivals.get(window.other)
        return (
          r?.grown === 1 &&
          r.body?.shown &&
          Math.abs(r.body.pos.z - z) < 0.001 &&
          r.body.pose!.speed < 0.001 &&
          !window.player.onBack &&
          Math.abs(window.player.pos.y - 0.0052) < 0.001
        )
      },
      i ? 0.418 : 0.372,
    ),
  )
  await both(page =>
    page.evaluate(() => {
      const s: Window['crossing'] = (window.crossing = {
        high: 0,
        remoteHigh: 0,
        closest: Infinity,
        aligned: true,
        step: 0,
        supported: 0,
        minHP: 3,
        ground: true,
      })
      let previous = window.player.pos.y
      function sample() {
        const r = window.net.rivals.get(window.other)
        s.high = Math.max(s.high, window.player.pos.y)
        s.remoteHigh = Math.max(s.remoteHigh, r?.body?.pos.y || 0)
        const seen = r?.body?.spider.root.position
        if ((seen?.y as number) > 0.013) {
          s.closest = Math.min(s.closest, Math.hypot(seen!.x - window.player.pos.x, seen!.z - window.player.pos.z))
          s.aligned &&= window.player.crowd.some(o => o.id === window.other && o.pos.distanceTo(seen!) < 0.0001)
        }
        s.step = Math.max(s.step, Math.abs(window.player.pos.y - previous))
        previous = window.player.pos.y
        if (window.player.onBack?.id === window.other) s.supported++
        s.minHP = Math.min(s.minHP, window.net.nerve.left)
        s.ground &&= window.player.mode === 'ground' && !window.game.over
        window.sampler = requestAnimationFrame(sample)
      }
      sample()
    }),
  )
  try {
    if (moving) {
      await base.keyboard.down('ShiftLeft')
      await base.keyboard.down('KeyW')
    }
    await walker.keyboard.down('KeyW')
    await walker.waitForFunction(() => window.player.pos.z < window.net.rivals.get(window.other)!.state!.at[2] - 0.028)
  } finally {
    await walker.keyboard.up('KeyW')
    if (moving) {
      await base.keyboard.up('KeyW')
      await base.keyboard.up('ShiftLeft')
    }
  }
  await both(page =>
    page.waitForFunction(() => {
      const r = window.net.rivals.get(window.other)
      return (
        window.player.vel.length() < 0.001 &&
        !window.player.onBack &&
        Math.abs(window.player.pos.y - 0.0052) < 0.001 &&
        r?.body?.shown &&
        r.body.pose!.speed < 0.001 &&
        Math.abs(r.body.pos.y - 0.0052) < 0.001 &&
        Math.abs(r.body.pos.z - r.state!.at[2]) < 0.001
      )
    }),
  )
  const [a, b] = await both(page =>
    page.evaluate(() => {
      cancelAnimationFrame(window.sampler)
      return {...window.crossing, z: window.player.pos.z, deaths: window.net.nerve.deaths, wins: window.net.nerve.wins}
    }),
  )
  console.log(moving ? 'Overtaking a stalking player' : 'Passing a stationary player', {walker: a, base: b})
  assert.ok(a.supported >= 2 && a.high > 0.012 && a.step < 0.0111, 'expected a gradual climb onto the other spider')
  assert.ok(b.closest < 0.012, 'the rider must appear directly overhead on the lower player’s screen')
  assert.ok(b.aligned, 'the contact center must track the displayed rider')
  assert.ok(b.remoteHigh > 0.01, 'the second client never saw the climb')
  assert.ok(b.high < 0.007 && a.z < b.z - 0.02, 'only the overtaking player should rise and finish ahead')
  assert.ok(moving ? b.z < 0.36 : Math.abs(b.z - 0.372) < 0.001, 'unexpected movement of the lower spider')
  for (const s of [a, b]) assert.deepEqual([s.ground, s.minHP, s.deaths, s.wins], [true, 3, 0, 0])
}

try {
  await server.listen()
  const args = [
    '--mute-audio',
    '--enable-automation',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ]
  browser = await chromium.launch({
    args,
    ...(process.env.CHROME ? {executablePath: process.env.CHROME} : {channel: 'chrome'}),
  })
  const cdp = await browser.newBrowserCDPSession()
  assert.ok((await cdp.send('Browser.getBrowserCommandLine')).arguments.includes('--mute-audio'))
  await cdp.detach()
  if (!external)
    beat = setInterval(() => {
      const players = [...peers.keys()].map((p): RelayRow => [p.id, ...p.state])
      const snap: RelayNote = {t: 'snap', time: Date.now(), tick: ++tick, players}
      for (const tell of peers.values()) tell(snap)
    }, 50)
  pages.push(...(await Promise.all(['Pip', 'Fern'].map(open))))
  const ids = await both(page => page.evaluate(() => window.net.me))
  await both(async (page, i) => {
    await page.evaluate(
      id => {
        window.other = id
        const tool = Object.getPrototypeOf(window.net.swatter) as Pick<Swatter, 'reset' | 'start'>
        tool.reset()
        tool.start = () => {}
      },
      ids[1 - i],
    )
    await page.click('#play')
    await page.waitForFunction(() => {
      const r = window.net.rivals.get(window.other)
      return (
        window.game.screen === 'play' &&
        window.net.here === 1 &&
        r?.body?.shown &&
        !r.state!.safe &&
        !window.net.nerve.safe
      )
    })
  })
  await cross(false)
  await cross(true)
  assert.deepEqual(errors, [])
} catch (error) {
  console.error(
    errors,
    await both(p =>
      p
        .evaluate(() => ({
          sample: window.crossing,
          pos: window.player.pos.toArray(),
          screen: window.game.screen,
          nerve: window.net.nerve,
        }))
        .catch(() => null),
    ),
  )
  throw error
} finally {
  clearInterval(beat)
  await browser?.close()
  await server.close()
}

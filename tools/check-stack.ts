// @ts-nocheck
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {pack} from '../src/net/track.ts'

const server = await createServer({server: {host: '127.0.0.1', hmr: false}, logLevel: 'warn'})
const errors = [],
  states = []
let browser,
  page,
  beat,
  moveAt = Infinity

function tower(t) {
  const z = 0.372 - 0.04 * Math.max(0, Math.min(1, (t - moveAt) / 1000))
  return Array.from({length: 7}, (_, i) => {
    const level = 7 - i,
      id = level + 1
    const state = pack({
      t,
      at: [-0.245, 0.0052 + 0.011 * (level - 1), z],
      q: [0, 1, 0, 0],
      mode: 'ground',
      flight: 0,
      crouch: 0,
      ready: 0,
      here: true,
      chosen: true,
      level: 1,
      nerve: 0,
      score: 0,
      run: 1,
      caught: 0,
      colour: id,
    })
    if (level > 1) {
      state[9] = (level - 1) * 10
      state[11] = 51 + 2
    }
    return {id: String(id), name: 'Seat ' + level, state}
  })
}

function relay(ws) {
  const send = m => ws.send(JSON.stringify(m))
  ws.onMessage(raw => {
    const m = JSON.parse(raw)
    if (m.t === 'hello') {
      send({t: 'welcome', room: m.world, id: '1', tickMs: 50, players: tower(Date.now())})
      let tick = 0
      beat = setInterval(() => {
        const time = Date.now(),
          players = tower(time).map(p => [p.id, ...p.state])
        send({t: 'snap', time, tick: ++tick, players})
      }, 50)
    } else if (m.t === 'state') states.push(m.s)
  })
  ws.onClose(() => clearInterval(beat))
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
  const url = server.resolvedUrls.local[0],
    mp = url.replace('http:', 'ws:') + 'relay'
  page = await browser.newPage({viewport: {width: 720, height: 405}, serviceWorkers: 'block'})
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.route('**/*', r => (r.request().url().startsWith(url) ? r.continue() : r.abort()))
  await page.routeWebSocket(mp, relay)
  await page.addInitScript(() => {
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'off')
    for (const draw of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'])
      WebGL2RenderingContext.prototype[draw] = () => {}
  })
  await page.goto(url + '?' + new URLSearchParams({test: '1', phone: '1', room: 'stack', name: 'Walker', mp}), {
    waitUntil: 'commit',
  })
  await page.waitForFunction(() => window.game?.screen === 'menu' && window.net?.status === 'online', null, {
    timeout: 150000,
  })
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  page.setDefaultTimeout(20000)
  await page.evaluate(() => {
    const tool = Object.getPrototypeOf(net.swatter)
    tool.reset()
    tool.start = () => {}
  })
  await page.click('#play')
  await page.waitForFunction(
    () =>
      game.screen === 'play' &&
      net.here === 7 &&
      [...net.rivals.values()].every(r => r.grown === 1 && r.body?.shown && r.body.pose.mode === 'ground'),
  )
  await page.evaluate(() => {
    player.reset()
    player.pos.set(-0.245, 0.0052, 0.418)
    player.forward.set(0, 0, -1)
    cam.yaw = game.idle = 0
    cam.free = 10
    view.reset()
    const s = (window.stackRun = {
      phase: 'approach',
      ground: true,
      stable: true,
      frames: 0,
      gap: 0,
      minHP: 3,
      air: false,
    })
    function sample() {
      s.minHP = Math.min(s.minHP, net.nerve.left)
      if (s.phase !== 'jump') s.ground &&= player.mode === 'ground' && !game.over
      if (s.phase === 'ride') {
        const top = net.rivals.get(8).body.display
        s.frames++
        s.stable &&= player.stackLevel === 8 && player.onBack?.id === 8 && player.pos.y > 0.075
        s.gap = Math.max(s.gap, Math.hypot(player.pos.x - top.x, player.pos.z - top.z))
      }
      if (
        s.phase === 'jump' &&
        player.mode === 'air' &&
        !player.onBack &&
        player.stackLevel === 1 &&
        player.launch.y > 0.07
      )
        s.air = true
      window.sampler = requestAnimationFrame(sample)
    }
    sample()
  })
  await page.keyboard.down('KeyW')
  await page.waitForFunction(() => player.stackLevel === 8 && player.onBack?.id === 8 && player.pos.y > 0.075)
  await page.keyboard.up('KeyW')
  const start = await page.evaluate(() => {
    window.stackRun.phase = 'ride'
    return player.pos.z
  })
  moveAt = Date.now()
  await page.waitForFunction(() => net.rivals.get(8).body.display.z < 0.333 && player.pos.z < 0.343)
  const end = await page.evaluate(() => player.pos.z)
  assert.ok(start - end > 0.03, 'expected the base to carry the player at least 3 cm')
  assert.ok(
    states.some(s => s.length === 16 && !(s[8] & 3) && s[9] === 70 && s[11] === 53),
    'missing level-eight snapshot on root #2',
  )
  await page.keyboard.down('Space')
  await page.waitForFunction(() => player.charging && player.ready > 0.15 && player.stackLevel === 8)
  await page.evaluate(() => {
    window.stackRun.phase = 'jump'
  })
  await page.keyboard.up('Space')
  await page.waitForFunction(
    () => window.stackRun.air && player.mode === 'ground' && !player.onBack && player.stackLevel === 1 && !game.over,
  )
  const result = await page.evaluate(() => {
    cancelAnimationFrame(window.sampler)
    return {...window.stackRun, deaths: net.nerve.deaths, wins: net.nerve.wins}
  })
  console.log('Riding seven spiders and jumping off', {start, end, ...result})
  assert.ok(
    result.frames >= 3 && result.stable && result.gap < 0.012,
    'expected continuous contact above the seventh spider',
  )
  assert.deepEqual([result.ground, result.air, result.minHP, result.deaths, result.wins], [true, true, 3, 0, 0])
  assert.deepEqual(errors, [])
} catch (error) {
  console.error(
    errors,
    await page
      ?.evaluate(() => ({
        sample: window.stackRun,
        screen: game.screen,
        pos: player.pos.toArray(),
        mode: player.mode,
        level: player.stackLevel,
        support: player.onBack?.id,
        peers: net.here,
      }))
      .catch(() => null),
  )
  throw error
} finally {
  clearInterval(beat)
  await browser?.close()
  await server.close()
}

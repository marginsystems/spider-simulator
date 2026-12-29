// node tools/check-walkover.mjs. Two live Vite clients, with a 20 Hz loopback
// relay like check-social.mjs, or WALKOVER_RELAY=ws://127.0.0.1:8798/v1/spider-simulator.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'

const external = process.env.WALKOVER_RELAY
if (external) assert.match(external, /^ws:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//)
const server = await createServer({server: {host: '127.0.0.1', hmr: false}, logLevel: 'warn'})
const peers = new Map(), errors = [], pages = []
const both = fn => Promise.all(pages.map(fn))
let browser, beat, tick = 0

function relay(ws) {
  const send = m => ws.send(JSON.stringify(m))
  let me
  ws.onMessage(raw => {
    const m = JSON.parse(raw)
    if (m.t === 'hello') {
      const name = m.ticket.slice(4), id = name === 'Pip' ? '1' : '2'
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

async function open(name) {
  const url = server.resolvedUrls.local[0], mp = external || url.replace('http:', 'ws:') + 'relay'
  const page = await browser.newPage({viewport: {width: 720, height: 405}})
  page.on('pageerror', e => errors.push(name + ': ' + e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(name + ': ' + m.text()) })
  await page.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort())
  if (!external) await page.routeWebSocket(mp, relay)
  await page.addInitScript(() => {
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'off')
    for (const draw of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[draw] = () => {}
  })
  await page.goto(url + '?' + new URLSearchParams({test: '1', phone: '1', room: 'walkover', name, mp}), {waitUntil: 'commit'})
  await page.waitForFunction(() => window.game?.screen === 'menu' && window.net?.status === 'online', null, {timeout: 150000})
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  page.setDefaultTimeout(12000)
  return page
}

async function cross(moving) {
  const [walker, base] = pages
  // Face along the same strip of bare tabletop. Wait for BOTH remote tracks
  // to settle after placement before measuring. From now on only keys move them.
  await both((page, i) => page.evaluate(z => {
    player.reset()
    player.pos.set(-.245, .0052, z)
    player.forward.set(0, 0, -1)
    cam.yaw = game.idle = 0
    cam.free = 10
    view.reset()
  }, i ? .372 : .418))
  await both((page, i) => page.waitForFunction(z => {
    const r = net.rivals.get(window.other)
    return r?.grown === 1 && r.body?.shown && Math.abs(r.body.pos.z - z) < .001 && r.body.pose.speed < .001 &&
      !player.onBack && Math.abs(player.pos.y - .0052) < .001
  }, i ? .418 : .372))
  await both(page => page.evaluate(() => {
    const s = window.crossing = {high: 0, remoteHigh: 0, closest: Infinity, aligned: true, step: 0, supported: 0, minHP: 3, ground: true}
    let previous = player.pos.y
    function sample() {
      const r = net.rivals.get(window.other)
      s.high = Math.max(s.high, player.pos.y)
      s.remoteHigh = Math.max(s.remoteHigh, r?.body?.pos.y || 0)
      const seen = r?.body?.spider.root.position
      if (seen?.y > .013) {
        s.closest = Math.min(s.closest, Math.hypot(seen.x - player.pos.x, seen.z - player.pos.z))
        s.aligned &&= player.crowd.some(o => o.id === window.other && o.pos.distanceTo(seen) < .0001)
      }
      s.step = Math.max(s.step, Math.abs(player.pos.y - previous))
      previous = player.pos.y
      if (player.onBack?.id === window.other) s.supported++
      s.minHP = Math.min(s.minHP, net.nerve.left)
      s.ground &&= player.mode === 'ground' && !game.over
      window.sampler = requestAnimationFrame(sample)
    }
    sample()
  }))
  try {
    if (moving) {
      await base.keyboard.down('ShiftLeft')
      await base.keyboard.down('KeyW')
    }
    await walker.keyboard.down('KeyW')
    await walker.waitForFunction(() => player.pos.z < net.rivals.get(window.other).state.at[2] - .028)
  } finally {
    await walker.keyboard.up('KeyW')
    if (moving) { await base.keyboard.up('KeyW'); await base.keyboard.up('ShiftLeft') }
  }
  await both(page => page.waitForFunction(() => {
    const r = net.rivals.get(window.other)
    return player.vel.length() < .001 && !player.onBack && Math.abs(player.pos.y - .0052) < .001 &&
      r?.body?.shown && r.body.pose.speed < .001 && Math.abs(r.body.pos.y - .0052) < .001 &&
      Math.abs(r.body.pos.z - r.state.at[2]) < .001
  }))
  const [a, b] = await both(page => page.evaluate(() => {
    cancelAnimationFrame(window.sampler)
    return {...window.crossing, z: player.pos.z, deaths: net.nerve.deaths, wins: net.nerve.wins}
  }))
  console.log(moving ? 'Overtaking a stalking player' : 'Passing a stationary player', {walker: a, base: b})
  assert.ok(a.supported >= 2 && a.high > .012 && a.step < .0111, 'expected a gradual climb onto the other spider')
  assert.ok(b.closest < .012, 'the rider must appear directly overhead on the lower player’s screen')
  assert.ok(b.aligned, 'the contact center must track the displayed rider')
  assert.ok(b.remoteHigh > .010, 'the second client never saw the climb')
  assert.ok(b.high < .007 && a.z < b.z - .02, 'only the overtaking player should rise and finish ahead')
  assert.ok(moving ? b.z < .36 : Math.abs(b.z - .372) < .001, 'unexpected movement of the lower spider')
  for (const s of [a, b]) assert.deepEqual([s.ground, s.minHP, s.deaths, s.wins], [true, 3, 0, 0])
}

try {
  await server.listen()
  const args = ['--mute-audio', '--enable-automation', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  browser = await chromium.launch({args, ...(process.env.CHROME ? {executablePath: process.env.CHROME} : {channel: 'chrome'})})
  const cdp = await browser.newBrowserCDPSession()
  assert.ok((await cdp.send('Browser.getBrowserCommandLine')).arguments.includes('--mute-audio'))
  await cdp.detach()
  if (!external) beat = setInterval(() => {
    const players = [...peers.keys()].map(p => [p.id, ...p.state])
    const snap = {t: 'snap', time: Date.now(), tick: ++tick, players}
    for (const tell of peers.values()) tell(snap)
  }, 50)
  pages.push(...await Promise.all(['Pip', 'Fern'].map(open)))
  const ids = await both(page => page.evaluate(() => net.me))
  await both(async (page, i) => {
    await page.evaluate(id => {
      window.other = id
      // Keep random swats out of this contact test. Leave PvP enabled.
      const tool = Object.getPrototypeOf(net.swatter)
      tool.reset()
      tool.start = () => {}
    }, ids[1 - i])
    await page.click('#play')
    await page.waitForFunction(() => {
      const r = net.rivals.get(window.other)
      return game.screen === 'play' && net.here === 1 && r?.body?.shown && !r.state.safe && !net.nerve.safe
    })
  })
  await cross(false)
  await cross(true)
  assert.deepEqual(errors, [])
} catch (error) {
  console.error(errors, await both(p => p.evaluate(() => ({sample: window.crossing, pos: player.pos.toArray(), screen: game.screen, nerve: net.nerve})).catch(() => null)))
  throw error
} finally {
  clearInterval(beat)
  await browser?.close()
  await server.close()
}

// Two real game clients on the local Vite server. Playwright acts as the relay,
// without a production room, credentials, recording service or leaderboard.
// node tools/check-social.mjs writes screenshots to media/social. SOCIAL_FAST=1
// skips drawing on CPU-only machines, as in check.mjs.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'

const fast = process.env.SOCIAL_FAST === '1', windows = process.platform === 'win32'
const chrome = process.env.CHROME ? {executablePath: process.env.CHROME} : process.platform === 'linux' ? {} : {channel: 'chrome'}
const args = ['--mute-audio', '--enable-automation', '--ignore-gpu-blocklist', '--enable-gpu']
if (process.env.SOCIAL_SWIFT === '1') args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader')
else if (process.env.MERGESTORM_BOX === '1' && !windows) args.push('--use-gl=angle', '--use-angle=gl-egl')
const server = await createServer({server: {host: '127.0.0.1', hmr: false}, logLevel: 'warn'})
const peers = new Map(), errors = [], hits = [], pages = []
let browser, beat

// Pass each event to the other client and broadcast the latest states at 20 Hz.
function relay(socket) {
  const send = m => socket.send(JSON.stringify(m))
  let me
  socket.onMessage(raw => {
    const m = JSON.parse(raw)
    if (m.t === 'hello') {
      const name = m.ticket.slice(4), id = name === 'Pip' ? '1' : '2'
      me = {id, name, state: []}
      send({t: 'welcome', room: m.world, id, players: [...peers.keys()]})
      for (const tell of peers.values()) tell({t: 'join', player: me})
      peers.set(me, send)
    } else if (m.t === 'state') me.state = m.s
    else if (m.t === 'event') {
      if (['h', 'r'].includes(m.e.k)) hits.push(m.e)
      for (const [peer, tell] of peers) if (peer !== me) tell({t: 'event', from: me.id, e: m.e})
    }
  })
  socket.onClose(() => peers.delete(me))
}

async function open(phone) {
  const url = server.resolvedUrls.local[0], mp = url.replace('http:', 'ws:') + 'relay'
  const page = await browser.newPage({isMobile: phone, hasTouch: phone, viewport: phone ? {width: 390, height: 844} : {width: 1280, height: 720}})
  pages.push(page)
  page.setDefaultTimeout(12000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  })
  console.log(renderer)
  if (!fast && windows && process.env.MERGESTORM_BOX === '1') assert.match(renderer, /NVIDIA/i)
  await page.route('**/*', route => route.request().url().startsWith(url) ? route.continue() : route.abort())
  await page.routeWebSocket(mp, relay)
  await page.addInitScript(({skip, phone}) => {
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'off')
    // One hit short of the next level. The real pounce must earn it.
    if (!phone) localStorage.setItem('spider-skills-v1', JSON.stringify({xp: 5}))
    if (skip) for (const draw of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[draw] = () => {}
  }, {skip: fast, phone})
  const q = new URLSearchParams({test: '1', room: 'kitchen', name: phone ? 'Fern' : 'Pip', mp})
  if (fast) q.set('phone', '1')
  await page.goto(url + '?' + q, {waitUntil: 'commit'})
  await page.waitForFunction(() => window.game?.screen === 'menu' && window.net?.status === 'online', null, {timeout: 120000})
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  return page
}

const both = run => Promise.all(pages.map(run))
const shot = (page, name) => fast ? null : page.screenshot({path: 'media/social/' + name + '.jpg', quality: 94})

// Line up on bare tabletop, facing each other. All movement from there uses
// game input and the same snapshots, collision, pounce and scoring code as play.
async function lineUp() {
  await both(p => p.evaluate(() => {
    const dir = net.me === 1 ? 1 : -1
    player.reset()
    player.pos.set(-.245, player.pos.y, .366 + dir * .034)
    player.forward.set(0, 0, -dir)
    cam.yaw = dir === 1 ? 0 : Math.PI
    cam.free = 5
    game.idle = 0
    view.reset()
  }))
  await both(p => p.waitForFunction(() => {
    const r = net.rivals.get(3 - net.me)
    return r?.body?.shown && r.grown === 1 && Math.abs(r.body.pos.distanceTo(player.pos) - .068) < .001
  }))
}

// Fern stays 6.8 cm due north of Pip. Turning left puts her to the right
// of the camera. The roster must update even when nobody scores or moves.
async function checkBearing(desk) {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 0]) {
    await desk.evaluate(angle => {
      cam.yaw = angle
      cam.free = 5
      game.idle = 0
      view.reset()
    }, yaw)
    await desk.waitForFunction(expected => {
      const row = [...document.querySelectorAll('#rivals li')].find(li => li.textContent.includes('Fern'))
      const arrow = row?.querySelector('.bearing'), range = row?.querySelector('.range')
      const visible = el => el?.checkVisibility({checkOpacity: true, checkVisibilityCSS: true})
      if (!visible(arrow) || !visible(range)) return false
      const angle = arrow.style.transform.match(/^rotate\((.+)rad\)$/)
      const cm = range.textContent.trim().match(/^(\d+(?:\.\d+)?)\s*cm$/i)
      return angle && Math.cos(Number(angle[1]) - expected) > .99 && cm && Math.abs(Number(cm[1]) - 6.8) <= .5
    }, yaw)
  }
  console.log('Rival arrow points ahead, right, behind, left and ahead again at 7 cm')
}

try {
  await server.listen()
  browser = await chromium.launch({...chrome, args, headless: !windows})
  const cdp = await browser.newBrowserCDPSession()
  assert.ok((await cdp.send('Browser.getBrowserCommandLine')).arguments.includes('--mute-audio'))
  beat = setInterval(() => {
    const snap = {t: 'snap', time: Date.now(), players: [...peers.keys()].map(p => [p.id, ...p.state])}
    for (const tell of peers.values()) tell(snap)
  }, 50)
  const [desk, phone] = await Promise.all([open(false), open(true)])
  await both(p => p.click('#play'))
  await both(p => p.waitForFunction(() => net.here === 1 && net.rivals.get(3 - net.me)?.body?.shown && game.screen === 'play'))
  await lineUp()
  await checkBearing(desk)
  await desk.keyboard.down('KeyW')
  const distance = await desk.evaluate(() => new Promise(resolve => {
    let frames = 0, gap = Infinity, touch = 0
    const start = performance.now()
    function sample() {
      gap = Math.min(gap, player.pos.z - net.rivals.get(2).body.pos.z)
      touch = Math.max(touch, player.touch)
      if (++frames >= 15 && performance.now() - start >= 650) resolve({frames, gap, touch})
      else requestAnimationFrame(sample)
    }
    sample()
  }))
  await desk.keyboard.up('KeyW')
  console.log('Walking into a stationary rival', distance)
  assert.ok(distance.gap >= .012 && distance.gap <= .025 && distance.touch > 0)

  await lineUp()
  await both(p => p.waitForFunction(() => net.foes.some(f => f.foe === 3 - net.me) && !net.nerve.safe))
  const sentAt = Date.now()
  await desk.keyboard.press('Digit2')
  await phone.waitForFunction(() => {
    const r = net.rivals.get(1), signal = r.tag.querySelector('.signal')
    return r.state.signal === 2 && signal?.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}) && Number(r.tag.style.opacity) > 0
  })
  await shot(phone, 'emote')
  await phone.tap('#signals button:first-child')
  await desk.waitForFunction(() => net.rivals.get(2).tag.querySelector('.signal')?.textContent === 'Wave')
  console.log('Emotes visible in both directions, including a wave from touch controls')
  const before = await desk.evaluate(() => game.score), nerve = await phone.evaluate(() => net.nerve.left)
  await desk.keyboard.down('Space')
  await desk.waitForFunction(() => player.charging && player.ready > .15 && player.prey && game.prey?.foe === 2)
  await shot(desk, 'pounce')
  await desk.keyboard.up('Space')
  await Promise.all([desk.waitForFunction(n => game.score >= n + 50, before), phone.waitForFunction(n => net.nerve.left === n - 1, nerve)])
  assert.equal(hits.filter(e => e.k === 'h').length, 1)
  assert.equal(hits.filter(e => e.k === 'r' && e.r === 1).length, 1)
  await phone.waitForFunction(() => net.rivals.get(1).state.level >= 2)
  const xp = await desk.evaluate(() => JSON.parse(localStorage.getItem('spider-skills-v1')).xp)
  assert.ok(xp >= 10)
  console.log('One confirmed pounce and a level visible to the second player', await desk.evaluate(() => ({points: game.score, level: document.querySelector('#level').textContent})), {xp})
  await both(p => p.waitForFunction(() => player.mode === 'ground'))
  // Place a fly by the injured spider. Let the normal collision and host verdict
  // award it, then check the actual HUD and the HP shared back to the attacker.
  await desk.waitForFunction(() => net.rivals.get(2).state.nerve === 2)
  const catches = await phone.evaluate(() => game.caught)
  await both(p => p.evaluate(() => {
    if (!net.table.hosting()) return
    const at = net.me === 2 ? player.pos.toArray() : net.rivals.get(2).state.at.slice()
    const fly = net.table.flies[0]
    net.table.flies[0] = {...fly, kind: 0, v: fly.v + 1, from: at, home: at, t: 0, dur: 0, by: 0}
    net.table.greet()
  }))
  await phone.waitForFunction(n => game.caught === n + 1 && net.nerve.left === 3 &&
    document.querySelector('#hpValue').textContent === '3/3' &&
    document.querySelector('#floaters small')?.textContent === '+1 HP', catches)
  await desk.waitForFunction(() => net.rivals.get(2).state.nerve === 3)
  console.log('A confirmed fly restored 2/3 to 3/3 HP on mobile and the rival saw the heal')
  await desk.keyboard.press('KeyJ')
  await desk.waitForSelector('#journal[open]')
  await phone.waitForFunction(() => net.rivals.get(1).tag.dataset.badge === 'Paused' &&
    [...document.querySelectorAll('#rivals li')].some(li => li.textContent.includes('Pip') && li.textContent.includes('paused')))
  assert.equal(await desk.textContent('#records div:nth-child(2) b'), '1')
  await desk.click('#titles button:first-child')
  assert.equal(await desk.getAttribute('#titles button:first-child', 'aria-pressed'), 'true')
  await shot(desk, 'journal')
  await desk.keyboard.press('Escape')
  await desk.click('#play')
  await phone.waitForFunction(() => net.rivals.get(1).tag.dataset.title === 'Pouncer')
  console.log('One confirmed hit earns the Pouncer title, visible to the other client')
  await phone.keyboard.press('KeyP')
  await phone.tap('#mySpider')
  assert.equal(await phone.textContent('#records div:nth-child(2) b'), '0', 'the defender does not earn the hit')
  await phone.tap('#journalBack')
  await phone.tap('#skills')
  await phone.tap('#peace')
  assert.equal(await phone.getAttribute('#peace', 'aria-pressed'), 'true')
  await shot(phone, 'peace')
  await phone.tap('#skillsBack')
  await phone.tap('#play')
  await lineUp()
  await both(p => p.waitForFunction(() => {
    const r = net.rivals.get(3 - net.me)
    return game.screen === 'play' && r.here && !r.state.over && r.body.shown && !net.foes.some(f => f.foe === r.id)
  }))
  await desk.waitForFunction(() => net.rivals.get(2).tag.dataset.badge === 'Peaceful')
  console.log('Both stay in the kitchen and neither can target the other')
  // A peaceful neighbour won't trigger a proximity display. Only the emote
  // should lift the front legs, and only while the bubble is present.
  await desk.waitForFunction(t => Date.now() - t > 2800, sentAt)
  await desk.keyboard.press('Digit3')
  await phone.waitForFunction(() => {
    const r = net.rivals.get(1)
    return r.state.signal === 3 && r.state.threat && r.tag.querySelector('.signal')?.textContent === 'Duel?'
  })
  await phone.waitForFunction(() => {
    const r = net.rivals.get(1)
    return !r.state.signal && !r.state.threat && !r.tag.querySelector('.signal')
  })
  console.log('Duel display reached the second client and cleared with the emote')
  const peerArrows = phone.locator('#rivals li .bearing')
  assert.equal(await peerArrows.count(), 1)
  await desk.evaluate(() => {
    Object.defineProperty(document, 'hidden', {value: true, configurable: true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await phone.waitForFunction(() => net.here === 0 && !net.rivals.get(1).body && !document.querySelector('#rivals').textContent.includes('Pip') && net.table.hosting())
  assert.equal(await peerArrows.count(), 0, 'a sleeping peer leaves no direction marker')
  await desk.evaluate(() => {
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await desk.waitForSelector('body[data-screen=pause]')
  await desk.click('#play')
  await phone.waitForFunction(() => net.here === 1 && net.rivals.get(1).body?.shown && document.querySelector('#rivals').textContent.includes('Pip'))
  await peerArrows.first().waitFor({state: 'attached'})
  assert.equal(await peerArrows.count(), 1, 'exactly one direction marker returns on resume')
  console.log('The sleeping host leaves the scoreboard, hands off the kitchen and returns on resume')
  await desk.reload({waitUntil: 'commit'})
  await desk.waitForSelector('#mySpider:enabled', {timeout: 120000})
  await desk.click('#mySpider')
  assert.equal(await desk.getAttribute('#titles button:first-child', 'aria-pressed'), 'true')
  assert.equal(await desk.textContent('#records div:nth-child(2) b'), '1')
  console.log('Career and title survive a reload')
  assert.deepEqual(errors, [])
} catch (e) {
  console.error('Browser errors', errors, 'Hit events', hits)
  console.error(await both(p => p.evaluate(() => window.net && ({
    board: document.querySelector('#rivals')?.outerHTML, away: net.run.away, here: net.here, me: net.me, nerve: net.nerve, screen: game.screen, pos: player.pos.toArray(), mode: player.mode, yaw: cam.yaw,
    score: game.score, foes: net.foes.map(f => f.foe), target: game.prey?.foe, tags: [...document.querySelectorAll('.tag')].map(el => el.outerHTML)
  })).catch(() => null)))
  throw e
} finally {
  clearInterval(beat)
  await browser?.close()
  await server.close()
}

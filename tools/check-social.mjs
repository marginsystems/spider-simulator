// Two real game clients on the local Vite server. Playwright acts as the relay,
// without a production room, credentials, recording service or leaderboard.
// node tools/check-social.mjs writes screenshots to media/social. SOCIAL_FAST=1
// skips drawing on CPU-only machines, as in check.mjs. SOCIAL_PORTRAIT=1
// captures the fully equipped rival through the second client's real lens.
// SOCIAL_SILK=1 SOCIAL_CHASE=1 tests two spiders sharing the same silk.
import assert from 'node:assert/strict'
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'

const fast = process.env.SOCIAL_FAST === '1', portrait = process.env.SOCIAL_PORTRAIT === '1', windows = process.platform === 'win32'
const silkTest = process.env.SOCIAL_SILK === '1', chase = silkTest && process.env.SOCIAL_CHASE === '1'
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
  page.setDefaultTimeout(portrait ? 180000 : 12000)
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
  await page.addInitScript(({skip, phone, silkTest, chase}) => {
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'off')
    // One hit short of the next level. The real pounce must earn it.
    if (silkTest || !phone) localStorage.setItem('spider-skills-v1', JSON.stringify({xp: chase && !phone ? 230 : silkTest ? 40 : 5}))
    if (skip) for (const draw of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[draw] = () => {}
  }, {skip: fast && !(phone && portrait), phone, silkTest, chase})
  const q = new URLSearchParams({test: '1', room: 'kitchen', name: phone ? 'Fern' : 'Pip', mp})
  if (phone && portrait) q.set('phone', '0')
  else if (fast) q.set('phone', '1')
  await page.goto(url + '?' + q, {waitUntil: 'commit'})
  await page.waitForFunction(() => window.game?.screen === 'menu' && window.net?.status === 'online', null, {timeout: portrait ? 240000 : 120000})
  // Keep all startup draws (sun, reflection probe, eyes). On CPU runners
  // skip only the gameplay frames between loading and the portrait.
  if (phone && portrait) await page.evaluate(skip => {
    lens.adapt = () => {}
    if (!skip) return
    const gl = WebGL2RenderingContext.prototype, originals = {}
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) originals[name] = gl[name]
    window.drawFrames = on => { for (const name in originals) gl[name] = on ? originals[name] : () => {} }
    window.drawFrames(false)
  }, fast)
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  page.setDefaultTimeout(18000)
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
    // Keep both marks clear of the old spawn during delayed playback.
    player.pos.set(-.245, .0052, .404 + dir * .034)
    player.forward.set(0, 0, -dir)
    cam.yaw = dir === 1 ? 0 : Math.PI
    cam.free = 5
    game.idle = 0
    view.reset()
  }))
  // Resetting after a walk-over teleports the walker back across its peer.
  // Let that old path leave both playback buffers before fixing the marks.
  await both(p => p.waitForFunction(() => {
    const r = net.rivals.get(3 - net.me), z = net.me === 1 ? .37 : .438
    return r?.body?.shown && Math.abs(r.body.pos.z - z) < .024 && !r.body.pose.speed && !player.vel.length()
  }))
  await both(p => p.evaluate(() => {
    player.pos.set(-.245, .0052, net.me === 1 ? .438 : .37)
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

async function photographRival(phone) {
  await both(p => p.evaluate(() => { window.__manual = 1 }))
  try {
    await phone.setViewportSize({width: 1200, height: 760})
    await phone.waitForFunction(() => lens.size()[0] === 1200 && lens.size()[1] === 760)
    const png = await phone.evaluate(() => {
      tick(.01) // apply the new dimensions to the fur and shadow uniforms too
      const rival = net.rivals.get(1).body
      const at = rival.pos.clone(), eye = at.clone().add(new T.Vector3(.004, .022, .044))
      const sunlit = !world.bvh.raycastFirst(new T.Ray(at, world.sunDir), T.DoubleSide)
      window.drawFrames?.(true)
      lens.forget()
      // Accumulate subpixel samples on one pose without advancing the match.
      for (let i = 0; i < 5; i++) window.shot(eye.toArray(), at.toArray(), 33, eye.distanceTo(at), sunlit ? .85 : 1.35, .55)
      return lens.renderer.domElement.toDataURL('image/png')
    })
    await mkdir('media/social', {recursive: true})
    await writeFile('media/social/rival-bionic.png', Buffer.from(png.split(',')[1], 'base64'))
  } finally {
    await phone.setViewportSize({width: 390, height: 844})
    await both(p => p.evaluate(() => {
      window.drawFrames?.(false); window.__manual = 0
      // The first frame after a long pause clears any pending swat.
      return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    }))
    await phone.waitForFunction(() => net.rivals.get(1).body?.shown && net.rivals.get(1).state.bionic)
  }
}

async function checkEquipment(desk, phone) {
  // Visit the active sites rather than setting any inventory flags. Each
  // pickup must pass through the shared clock, collision and outgoing pose.
  await desk.waitForFunction(() => net.supply.pos && net.legSupply.pos && !game.over && swatter.phase === 'away')
  for (const [key, icon] of [['supply', '#guard'], ['legSupply', '#boost']]) {
    await desk.evaluate(key => {
      const site = net[key].pos
      player.pos.set(site.x, player.pos.y, site.z)
    }, key)
    await desk.waitForSelector(icon)
  }
  assert.ok(await desk.evaluate(() => net.nerve.shield && net.nerve.bionic && player.bionic &&
    document.querySelector('#nerve.armed.bionic')?.getAttribute('aria-label').includes('Bionic legs')))
  await both(p => p.evaluate(() => {
    const desk = net.me === 1
    player.vel.set(0, 0, 0)
    game.walked = 0
    player.pos.set(-.245, .0052, desk ? .34 : .408)
    if (desk) player.forward.set(-.86, 0, .51).normalize()
    game.idle = 0
    cam.yaw = 0; cam.free = 5; view.reset()
  }))
  await phone.waitForFunction(() => {
    const r = net.rivals.get(1)
    return r.state.shield && r.state.bionic && r.shell && r.legs && r.body?.drawn.visible &&
      Math.abs(r.body.pos.z - .34) < .018 && r.body.pose.speed < .005
  })
  console.log('The desktop HUD and the other client both show the shell and bionic legs')
  if (portrait) {
    // The camera stays on the receiving client. Give the plates time to seat.
    await phone.waitForFunction(t => performance.now() - t > 1500, await phone.evaluate(() => performance.now()))
    await photographRival(phone)
  }
  const life = await desk.evaluate(() => net.run.life)
  const swat = () => desk.evaluate(() => {
    game.walked = .1
    swatter.start(player.pos, 3)
  })
  await swat()
  await desk.waitForFunction(() => !net.nerve.shield && player.bionic && swatter.phase === 'away')
  await phone.waitForFunction(() => !net.rivals.get(1).state.shield && net.rivals.get(1).state.bionic)
  await swat()
  await desk.waitForFunction(() => game.reason === 'swat' && game.over && !player.bionic)
  await desk.waitForFunction(n => net.run.life === n + 1 && !game.over, life)
  assert.equal(await desk.isVisible('#guard'), false)
  assert.equal(await desk.isVisible('#boost'), false)
  await phone.waitForFunction(n => {
    const r = net.rivals.get(1)
    return r.state.run === n + 1 && !r.state.shield && !r.state.bionic && r.body?.shown
  }, life)
  console.log('The shield took one swat, the legs stayed active, and both clients saw a clean respawn')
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
  // Only the two scripted swats in checkEquipment should fire here. A random
  // host strike (or its old locked target) can otherwise redirect either one.
  if (!silkTest) await both(p => p.evaluate(() => {
    Object.defineProperty(net.table, 'strike', {get: () => null, set() {}})
  }))
  await both(p => p.click('#play'))
  await both(p => p.waitForFunction(() => net.here === 1 && net.rivals.get(3 - net.me)?.body?.shown && game.screen === 'play'))
  if (silkTest) await checkLine(desk, phone)
  else if (portrait) await checkEquipment(desk, phone)
  else await checkPlay(desk, phone)
  assert.deepEqual(errors, [])
} catch (e) {
  await diagnostics()
  throw e
} finally {
  clearInterval(beat)
  await browser?.close()
  await server.close()
}

// A touch player weaves and drives its spider about on the line while a desktop peer watches.
async function checkLine(desk, phone) {
  // Isolate this timed movement check from random table strikes. The
  // multiplayer wrapper calls start on the underlying swatter directly.
  await both(p => p.evaluate(() => {
    const tool = Object.getPrototypeOf(net.swatter)
    tool.reset()
    tool.start = () => {}
  }))
  await phone.evaluate(() => {
    player.pos.set(-.599876, .357681, -.210055)
    cam.yaw = -3 * Math.PI / 4
    cam.free = 99
    view.reset()
  })
  const session = await phone.context().newCDPSession(phone), fingers = new Map()
  const send = (type, touches = fingers) => session.send('Input.dispatchTouchEvent', {type, touchPoints: [...touches].map(([id, at]) => ({id, ...at}))})
  const middle = async selector => {
    const b = await phone.locator(selector).boundingBox()
    return {x: b.x + b.width / 2, y: b.y + b.height / 2}
  }
  const down = async (id, selector) => { fingers.set(id, await middle(selector)); await send('touchStart') }
  // Only the finger that is named here leaves the glass, the others stay down.
  const up = async id => { const at = fingers.get(id); fingers.delete(id); await send('touchEnd', [[id, at]]) }
  // The stick: 1 is all the way up, -1 all the way down.
  const stick = async way => {
    if (!way) return up(3)
    if (!fingers.has(3)) await down(3, '#stick')
    const at = await middle('#stick')
    fingers.set(3, {x: at.x, y: at.y - way * 38})
    await send('touchMove')
  }
  // What the peer draws of the other spider, and where that really is.
  const seen = (test, arg) => desk.waitForFunction(([test, arg]) => {
    const r = net.rivals.get(2)
    return r?.body?.shown && Function('r', 'ride', 'arg', 'return ' + test)(r, r.body.riding || {}, arg)
  }, [test, arg])
  const at = () => phone.evaluate(() => player.riding?.at)
  const [LEAP, WEAVE] = [1, 2]

  await down(LEAP, '#leap')
  await phone.waitForFunction(() => player.charging)
  await down(WEAVE, '#weave')
  await phone.waitForFunction(() => player.weave && player.charging)
  await up(WEAVE)
  await phone.waitForFunction(() => player.weave && player.charge >= .99)
  await up(LEAP)
  await phone.waitForFunction(() => strand.path && player.mode === 'ground')
  await desk.waitForFunction(() => net.lines.length === 1 && net.lines[0].points.length === 48)
  console.log('One thumb held Pounce while the other tapped Weave, and the strand reached the second client')
  if (chase) return checkChase(desk, phone, stick)

  await phone.tap('#weave')
  await stick(1)
  await phone.waitForFunction(() => player.riding?.at < player.riding?.line.length * .6)
  await seen('r.state.mode === "silk" && ride.at && r.body.spider.gait.holds >= 3')
  await stick(0)
  await phone.waitForFunction(() => player.riding?.hang === 1 && player.riding.v === 0)
  await seen('Math.abs(ride.at - arg) < .004 && r.body.spider.gait.holds >= 6', await at())
  console.log('Let go of the stick: it hangs, and the peer sees it hang in the same place')

  const high = await at()
  await stick(-1)
  await phone.waitForFunction(high => player.riding?.at > high + .06, high)
  await seen('ride.at > arg + .03', high)
  await stick(1)
  await phone.waitForFunction(high => player.riding?.at < high, high)
  await stick(0)
  await phone.waitForFunction(() => player.riding?.v === 0)
  await seen('Math.abs(ride.at - arg) < .004', await at())
  console.log('It turned round twice on the strand, and the peer followed')

  // Straight up and off, then the silk button is held until the claws have it again.
  await phone.evaluate(() => {
    const p = strand.path.points, a = p.at(-1), b = p[0]
    cam.yaw = Math.atan2(a.x - b.x, a.z - b.z) + .55
    cam.pitch = -.35
    cam.free = 99
  })
  const left = () => phone.evaluate(() => [strand.frame(net, true).left, performance.now() / 1000])
  const [before, since] = await left()
  await down(LEAP, '#leap')
  await phone.waitForFunction(() => player.charge > .8 && player.mode === 'silk')
  await up(LEAP)
  await phone.waitForFunction(() => player.mode === 'air')
  await down(WEAVE, '#weave')
  await seen('r.state.mode === "air" && r.state.reach')
  await phone.waitForFunction(() => player.mode === 'silk')
  await up(WEAVE)
  await phone.waitForFunction(() => player.riding?.hang === 1)
  await seen('r.state.mode === "silk" && Math.abs(ride.at - arg) < .012', await at())
  const [after, then] = await left()
  assert.ok(Math.abs(before - after - (then - since)) < .05, `the countdown ran ${before - after} s in ${then - since} s`)
  console.log('It leapt off and caught the strand again, without winning any time')

  // Pausing shares an inactive pose (over). The owner keeps the countdown,
  // but peers stop drawing this spider's silk until play resumes.
  const remaining = await desk.evaluate(() => net.lines[0].left)
  await phone.click('#pause')
  await phone.waitForFunction(() => game.screen === 'pause' && strand.path)
  await desk.waitForFunction(() => net.rivals.get(2)?.state.over && net.lines.length === 0)
  await phone.click('#play')
  await desk.waitForFunction(left => !net.rivals.get(2)?.state.over && net.lines[0]?.left < left, remaining)
  await phone.waitForFunction(() => player.mode === 'silk')
  console.log('Paused silk was hidden from the peer and resumed without a timer reset')

  // It stays there until the time is up, and then the strand gives way for both.
  await phone.waitForFunction(() => player.mode !== 'silk' && !strand.path, null, {timeout: 50000})
  await seen('r.state.mode !== "silk"')
  await desk.waitForFunction(() => net.lines.length === 0)
  await phone.waitForFunction(() => player.mode === 'ground')
  console.log('Its time ran out under it: the spider fell and the strand went, on both clients')
}

async function checkChase(desk, phone, stick) {
  await both(p => p.waitForFunction(() => {
    const rows = [...document.querySelectorAll('#rivals li')]
    const badge = selector => {
      const el = document.querySelector('#rivals ' + selector + ' .level')
      return el?.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}) && el.textContent
    }
    return rows.length === 2 && badge('li.me') === (net.me === 1 ? 'Lv 6' : 'Lv 3') &&
      badge('li:not(.me)') === (net.me === 1 ? 'Lv 3' : 'Lv 6')
  }))
  // Count the strands handed to the real renderer, including any accidental local copy.
  await both(p => p.evaluate(() => {
    const draw = silk.lines
    window.chaseFrame = {max: 0}
    silk.lines = list => {
      chaseFrame.max = Math.max(chaseFrame.max, list.length)
      chaseFrame.line = list[0]?.sway
      draw(list)
    }
  }))
  // Start Pip's fall just before the real keydown reaches the game so even a
  // slow test runner cannot miss the short interval in reach of Fern's silk.
  await desk.evaluate(() => addEventListener('keydown', () => {
    const line = net.lines[0]
    player.reset()
    line.sway.at(line.length * .74, player.pos)
    player.pos.y += .06
    player.vel.set(0, -.25, 0)
    player.mode = 'air'
    player.airTime = .12
    view.reset()
  }, {capture: true, once: true}))
  await phone.tap('#weave')
  await stick(1)
  await phone.waitForFunction(() => player.riding?.t < .64 && player.riding.v < -.1)
  await desk.keyboard.down('KeyF')
  await desk.waitForFunction(() => player.riding?.flying && player.riding.t > .55 && player.riding.t < .9)
  await desk.keyboard.up('KeyF')
  await desk.keyboard.down('KeyW')
  await Promise.all([
    phone.waitForFunction(() => player.riding?.t < .41).then(() => stick(0)),
    desk.waitForFunction(() => player.riding?.t < .53 && player.riding.v < -.1).then(() => desk.keyboard.up('KeyW'))
  ])
  await both(p => p.waitForFunction(() => player.riding?.hang === 1 && player.riding.v === 0))
  const rider = p => p.evaluate(() => ({at: player.riding.at, pos: player.pos.toArray()}))
  const [pip, fern] = await Promise.all([rider(desk), rider(phone)])
  assert.ok(pip.at > fern.at, 'Pip is following Fern up the line')
  await both(async p => {
    const peer = p === desk ? fern : pip
    await p.evaluate(pos => {
      const d = player.pos.clone().sub(new T.Vector3(...pos)).normalize()
      cam.yaw = Math.atan2(d.x, d.z) + .68; cam.pitch = Math.asin(d.y) * .76; cam.free = 99
      view.reset()
    }, peer.pos)
    await p.waitForFunction(at => {
      const r = net.rivals.get(3 - net.me), line = player.riding?.line
      return line && line === chaseFrame.line && r.state.mode === 'silk' && r.body.drawn.visible &&
        r.body.riding?.line === line && Math.abs(r.body.riding.at - at) < .005 && r.body.spider.gait.holds >= 6
    }, peer.at)
    assert.deepEqual(await p.evaluate(() => [chaseFrame.max, !!strand.path, net.lines.length]), p === phone ? [1, true, 0] : [1, false, 1])
  })
  await Promise.all([shot(desk, 'chase-up'), shot(phone, 'chase-down')])
  console.log('Both rosters showed the two levels. Pip caught Fern’s silk in midair and followed her up. Both saw two spiders gripping one strand.')
  await phone.click('#pause')
  await desk.waitForFunction(() => net.rivals.get(2)?.state.over && !net.lines.length && !player.riding && !chaseFrame.line)
  console.log('Pausing the owner released the other spider and removed the line')
}

async function checkPlay(desk, phone) {
  await lineUp()
  await checkBearing(desk)
  await desk.keyboard.down('KeyW')
  const distance = await desk.evaluate(() => new Promise(resolve => {
    let frames = 0, gap = Infinity, touch = 0, peak = 0
    const start = performance.now()
    function sample() {
      gap = Math.min(gap, player.pos.z - net.rivals.get(2).body.pos.z)
      touch = Math.max(touch, player.touch)
      peak = Math.max(peak, player.backStep)
      if (++frames >= 15 && performance.now() - start >= 650) resolve({frames, gap, touch, peak})
      else requestAnimationFrame(sample)
    }
    sample()
  }))
  await desk.keyboard.up('KeyW')
  console.log('Walking into a stationary rival', distance)
  assert.ok(distance.gap < -.02 && distance.peak > .6 && !distance.touch)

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
  await phone.waitForFunction(() => player.vel.length() < .001)
  await desk.waitForFunction(() => net.rivals.get(2).body.pose.speed === 0)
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
  await desk.waitForSelector('body[data-screen=spider]')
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
  await phone.waitForSelector('body[data-screen=pause]')
  await phone.tap('#mySpider')
  await phone.waitForSelector('body[data-screen=spider]')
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
  await checkEquipment(desk, phone)
  await desk.reload({waitUntil: 'commit'})
  await desk.waitForSelector('#mySpider:enabled', {timeout: 120000})
  await desk.click('#mySpider')
  assert.equal(await desk.getAttribute('#titles button:first-child', 'aria-pressed'), 'true')
  assert.equal(await desk.textContent('#records div:nth-child(2) b'), '1')
  console.log('Career and title survive a reload')
}

async function diagnostics() {
  console.error('Browser errors', errors, 'Hit events', hits)
  console.error(await both(p => p.evaluate(() => window.net && ({
    board: document.querySelector('#rivals')?.outerHTML, away: net.run.away, here: net.here, me: net.me, nerve: net.nerve, screen: game.screen, pos: player.pos.toArray(), mode: player.mode, yaw: cam.yaw,
    chase: window.chaseFrame && {at: player.riding?.at, peer: net.rivals.get(3 - net.me)?.body?.riding?.at, max: chaseFrame.max, owned: !!strand.path, lines: net.lines.length},
    gear: [...net.rivals.values()].map(r => [r.state.bionic, r.state.shield, !!r.legs, !!r.shell, r.body?.drawn.visible, r.body?.pose?.speed, r.body?.pos.z].join('/')),
    score: game.score, foes: net.foes.map(f => f.foe), target: game.prey?.foe, tags: [...document.querySelectorAll('.tag')].map(el => el.outerHTML)
  })).catch(() => null)))
}

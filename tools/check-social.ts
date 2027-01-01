import assert from 'node:assert/strict'
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import type {Browser, Page, WebSocketRoute} from 'playwright-core'
import type {Other} from '../src/net/join.ts'
import type {Point} from '../src/net/track.ts'
import type {ClientMessage, FightEvent, GameEvent} from '../src/net/wire.ts'
import type {Swatter} from '../src/swatter.ts'
import type {Guest, RoomMessage} from './release/relay.ts'

type Spot = {x: number; y: number}
type Draw = 'drawElements' | 'drawArrays' | 'drawElementsInstanced' | 'drawArraysInstanced'
type Draws = Record<Draw, (...args: never[]) => void>
type Look = (r: Other, ride: Partial<NonNullable<NonNullable<Other['body']>['riding']>>, arg?: number) => boolean
type Crossing = {frames: number; gap: number; touch: number; peak: number}

const fast = process.env.SOCIAL_FAST === '1',
  portrait = process.env.SOCIAL_PORTRAIT === '1',
  windows = process.platform === 'win32'
const silkTest = process.env.SOCIAL_SILK === '1',
  chase = silkTest && process.env.SOCIAL_CHASE === '1'
const chrome = process.env.CHROME
  ? {executablePath: process.env.CHROME}
  : process.platform === 'linux'
    ? {}
    : {channel: 'chrome'}
const args = ['--mute-audio', '--enable-automation', '--ignore-gpu-blocklist', '--enable-gpu']
if (process.env.SOCIAL_SWIFT === '1') args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader')
else if (process.env.MERGESTORM_BOX === '1' && !windows) args.push('--use-gl=angle', '--use-angle=gl-egl')
const server = await createServer({server: {host: '127.0.0.1', hmr: false}, logLevel: 'warn'})
const peers = new Map<Guest, (message: RoomMessage) => void>(),
  errors: string[] = [],
  hits: FightEvent[] = [],
  pages: Page[] = []
let browser: Browser | undefined, beat: ReturnType<typeof setInterval> | undefined

function relay(socket: WebSocketRoute) {
  const send = (m: RoomMessage) => socket.send(JSON.stringify(m))
  let me: Guest
  socket.onMessage(raw => {
    const m = JSON.parse(raw as string) as ClientMessage
    if (m.t === 'hello') {
      const name = m.ticket.slice(4),
        id = name === 'Pip' ? '1' : '2'
      me = {id, name, state: []}
      send({t: 'welcome', room: m.world, id, players: [...peers.keys()]})
      for (const tell of peers.values()) tell({t: 'join', player: me})
      peers.set(me, send)
    } else if (m.t === 'state') me.state = m.s as number[]
    else if (m.t === 'event') {
      if (['h', 'r'].includes(m.e.k)) hits.push(m.e as FightEvent)
      for (const [peer, tell] of peers) if (peer !== me) tell({t: 'event', from: me.id, e: m.e as GameEvent})
    }
  })
  socket.onClose(() => peers.delete(me))
}

async function open(phone: boolean) {
  const url = server.resolvedUrls!.local[0],
    mp = url.replace('http:', 'ws:') + 'relay'
  const page = await browser!.newPage({
    isMobile: phone,
    hasTouch: phone,
    viewport: phone ? {width: 390, height: 844} : {width: 1280, height: 720},
  })
  pages.push(page)
  page.setDefaultTimeout(portrait ? 180000 : 12000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')!
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL) as string
  })
  console.log(renderer)
  if (!fast && windows && process.env.MERGESTORM_BOX === '1') assert.match(renderer, /NVIDIA/i)
  await page.route('**/*', route => (route.request().url().startsWith(url) ? route.continue() : route.abort()))
  await page.routeWebSocket(mp, relay)
  await page.addInitScript(
    ({skip, phone, silkTest, chase}) => {
      localStorage.setItem('spider-taught', '1')
      localStorage.setItem('spider-tips', 'off')
      if (silkTest || !phone)
        localStorage.setItem('spider-skills-v1', JSON.stringify({xp: chase && !phone ? 230 : silkTest ? 40 : 5}))
      if (skip)
        for (const draw of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const)
          WebGL2RenderingContext.prototype[draw] = () => {}
    },
    {skip: fast && !(phone && portrait), phone, silkTest, chase},
  )
  const q = new URLSearchParams({test: '1', room: 'kitchen', name: phone ? 'Fern' : 'Pip', mp})
  if (phone && portrait) q.set('phone', '0')
  else if (fast) q.set('phone', '1')
  await page.goto(url + '?' + q, {waitUntil: 'commit'})
  await page.waitForFunction(() => window.game?.screen === 'menu' && window.net?.status === 'online', null, {
    timeout: portrait ? 240000 : 120000,
  })
  if (phone && portrait)
    await page.evaluate(skip => {
      window.lens.adapt = () => {}
      if (!skip) return
      const gl = WebGL2RenderingContext.prototype as Draws,
        originals = {} as Draws
      for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const)
        originals[name] = gl[name]
      window.drawFrames = on => {
        for (const name in originals) gl[name as Draw] = on ? originals[name as Draw] : () => {}
      }
      window.drawFrames(false)
    }, fast)
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  page.setDefaultTimeout(18000)
  return page
}

const both = <Result>(run: (page: Page) => Promise<Result>) => Promise.all(pages.map(run))
const shot = (page: Page, name: string) =>
  fast ? null : page.screenshot({path: 'media/social/' + name + '.jpg', quality: 94})

async function lineUp() {
  await both(p =>
    p.evaluate(() => {
      const dir = window.net.me === 1 ? 1 : -1
      window.player.reset()
      window.player.pos.set(-0.245, 0.0052, 0.404 + dir * 0.034)
      window.player.forward.set(0, 0, -dir)
      window.cam.yaw = dir === 1 ? 0 : Math.PI
      window.cam.free = 5
      window.game.idle = 0
      window.view.reset()
    }),
  )
  await both(p =>
    p.waitForFunction(() => {
      const r = window.net.rivals.get(3 - window.net.me),
        z = window.net.me === 1 ? 0.37 : 0.438
      return r?.body?.shown && Math.abs(r.body.pos.z - z) < 0.024 && !r.body.pose!.speed && !window.player.vel.length()
    }),
  )
  await both(p =>
    p.evaluate(() => {
      window.player.pos.set(-0.245, 0.0052, window.net.me === 1 ? 0.438 : 0.37)
    }),
  )
  await both(p =>
    p.waitForFunction(() => {
      const r = window.net.rivals.get(3 - window.net.me)
      return r?.body?.shown && r.grown === 1 && Math.abs(r.body.pos.distanceTo(window.player.pos) - 0.068) < 0.001
    }),
  )
}

async function checkBearing(desk: Page) {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 0]) {
    await desk.evaluate(angle => {
      window.cam.yaw = angle
      window.cam.free = 5
      window.game.idle = 0
      window.view.reset()
    }, yaw)
    await desk.waitForFunction(expected => {
      const row = [...document.querySelectorAll('#rivals li')].find(li => li.textContent.includes('Fern'))
      const arrow = row?.querySelector<HTMLElement>('.bearing'),
        range = row?.querySelector('.range')
      const visible = (el?: Element | null) => el?.checkVisibility({checkOpacity: true, checkVisibilityCSS: true})
      if (!visible(arrow) || !visible(range)) return false
      const angle = arrow!.style.transform.match(/^rotate\((.+)rad\)$/)
      const cm = range!.textContent.trim().match(/^(\d+(?:\.\d+)?)\s*cm$/i)
      return angle && Math.cos(Number(angle[1]) - expected) > 0.99 && cm && Math.abs(Number(cm[1]) - 6.8) <= 0.5
    }, yaw)
  }
  console.log('Rival arrow points ahead, right, behind, left and ahead again at 7 cm')
}

async function photographRival(phone: Page) {
  await both(p =>
    p.evaluate(() => {
      window.__manual = 1
    }),
  )
  try {
    await phone.setViewportSize({width: 1200, height: 760})
    await phone.waitForFunction(() => window.lens.size()[0] === 1200 && window.lens.size()[1] === 760)
    const png = await phone.evaluate(() => {
      window.tick(0.01)
      const rival = window.net.rivals.get(1)!.body!
      const at = rival.pos.clone(),
        eye = at.clone().add(new window.T.Vector3(0.004, 0.022, 0.044))
      const sunlit = !window.world.bvh.raycastFirst(new window.T.Ray(at, window.world.sunDir), window.T.DoubleSide)
      window.drawFrames?.(true)
      window.lens.forget()
      for (let i = 0; i < 5; i++)
        window.shot(eye.toArray(), at.toArray(), 33, eye.distanceTo(at), sunlit ? 0.85 : 1.35, 0.55)
      return window.lens.renderer.domElement.toDataURL('image/png')
    })
    await mkdir('media/social', {recursive: true})
    await writeFile('media/social/rival-bionic.png', Buffer.from(png.split(',')[1], 'base64'))
  } finally {
    await phone.setViewportSize({width: 390, height: 844})
    await both(p =>
      p.evaluate(() => {
        window.drawFrames?.(false)
        window.__manual = 0
        return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      }),
    )
    await phone.waitForFunction(() => window.net.rivals.get(1)!.body?.shown && window.net.rivals.get(1)!.state!.bionic)
  }
}

async function checkEquipment(desk: Page, phone: Page) {
  await desk.waitForFunction(
    () => window.net.supply.pos && window.net.legSupply.pos && !window.game.over && window.swatter.phase === 'away',
  )
  for (const [key, icon] of [
    ['supply', '#guard'],
    ['legSupply', '#boost'],
  ] as const) {
    await desk.evaluate(key => {
      const site = window.net[key].pos!
      window.player.pos.set(site.x, window.player.pos.y, site.z)
    }, key)
    await desk.waitForSelector(icon)
  }
  assert.ok(
    await desk.evaluate(
      () =>
        window.net.nerve.shield &&
        window.net.nerve.bionic &&
        window.player.bionic &&
        document.querySelector('#nerve.armed.bionic')?.getAttribute('aria-label')!.includes('Bionic legs'),
    ),
  )
  await both(p =>
    p.evaluate(() => {
      const desk = window.net.me === 1
      window.player.vel.set(0, 0, 0)
      window.game.walked = 0
      window.player.pos.set(-0.245, 0.0052, desk ? 0.34 : 0.408)
      if (desk) window.player.forward.set(-0.86, 0, 0.51).normalize()
      window.game.idle = 0
      window.cam.yaw = 0
      window.cam.free = 5
      window.view.reset()
    }),
  )
  await phone.waitForFunction(() => {
    const r = window.net.rivals.get(1)!
    return (
      r.state!.shield &&
      r.state!.bionic &&
      r.shell &&
      r.legs &&
      r.body?.drawn.visible &&
      Math.abs(r.body.pos.z - 0.34) < 0.018 &&
      r.body.pose!.speed < 0.005
    )
  })
  console.log('The desktop HUD and the other client both show the shell and bionic legs')
  if (portrait) {
    await phone.waitForFunction(t => performance.now() - t > 1500, await phone.evaluate(() => performance.now()))
    await photographRival(phone)
  }
  const life = await desk.evaluate(() => window.net.run.life)
  const swat = () =>
    desk.evaluate(() => {
      window.game.walked = 0.1
      window.swatter.start(window.player.pos, 3)
    })
  await swat()
  await desk.waitForFunction(() => !window.net.nerve.shield && window.player.bionic && window.swatter.phase === 'away')
  await phone.waitForFunction(() => !window.net.rivals.get(1)!.state!.shield && window.net.rivals.get(1)!.state!.bionic)
  await swat()
  await desk.waitForFunction(() => window.game.reason === 'swat' && window.game.over && !window.player.bionic)
  await desk.waitForFunction(n => window.net.run.life === n + 1 && !window.game.over, life)
  assert.equal(await desk.isVisible('#guard'), false)
  assert.equal(await desk.isVisible('#boost'), false)
  await phone.waitForFunction(n => {
    const r = window.net.rivals.get(1)!
    return r.state!.run === n + 1 && !r.state!.shield && !r.state!.bionic && r.body?.shown
  }, life)
  console.log('The shield took one swat, the legs stayed active, and both clients saw a clean respawn')
}

try {
  await server.listen()
  browser = await chromium.launch({...chrome, args, headless: !windows})
  const cdp = await browser.newBrowserCDPSession()
  assert.ok((await cdp.send('Browser.getBrowserCommandLine')).arguments.includes('--mute-audio'))
  beat = setInterval(() => {
    const snap: RoomMessage = {t: 'snap', time: Date.now(), players: [...peers.keys()].map(p => [p.id, ...p.state])}
    for (const tell of peers.values()) tell(snap)
  }, 50)
  const [desk, phone] = await Promise.all([open(false), open(true)])
  if (!silkTest)
    await both(p =>
      p.evaluate(() => {
        Object.defineProperty(window.net.table, 'strike', {get: () => null, set() {}})
      }),
    )
  await both(p => p.click('#play'))
  await both(p =>
    p.waitForFunction(
      () =>
        window.net.here === 1 && window.net.rivals.get(3 - window.net.me)?.body?.shown && window.game.screen === 'play',
    ),
  )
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

async function checkLine(desk: Page, phone: Page) {
  await both(p =>
    p.evaluate(() => {
      const tool = Object.getPrototypeOf(window.net.swatter) as Swatter
      tool.reset()
      tool.start = () => {}
    }),
  )
  await phone.evaluate(() => {
    window.player.pos.set(-0.599876, 0.357681, -0.210055)
    window.cam.yaw = (-3 * Math.PI) / 4
    window.cam.free = 99
    window.view.reset()
  })
  const session = await phone.context().newCDPSession(phone),
    fingers = new Map<number, Spot>()
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touches: Iterable<[number, Spot]> = fingers) =>
    session.send('Input.dispatchTouchEvent', {type, touchPoints: [...touches].map(([id, at]) => ({id, ...at}))})
  const middle = async (selector: string) => {
    const b = (await phone.locator(selector).boundingBox())!
    return {x: b.x + b.width / 2, y: b.y + b.height / 2}
  }
  const down = async (id: number, selector: string) => {
    fingers.set(id, await middle(selector))
    await send('touchStart')
  }
  const up = async (id: number) => {
    const at = fingers.get(id)!
    fingers.delete(id)
    await send('touchEnd', [[id, at]])
  }
  const stick = async (way: number) => {
    if (!way) return up(3)
    if (!fingers.has(3)) await down(3, '#stick')
    const at = await middle('#stick')
    fingers.set(3, {x: at.x, y: at.y - way * 38})
    await send('touchMove')
  }
  const seen = (test: string, arg?: number) =>
    desk.waitForFunction(
      ([test, arg]) => {
        const r = window.net.rivals.get(2)
        return r?.body?.shown && (Function('r', 'ride', 'arg', 'return ' + test) as Look)(r, r.body.riding || {}, arg)
      },
      [test, arg] as [string, number | undefined],
    )
  const at = () => phone.evaluate(() => window.player.riding?.at)
  const [LEAP, WEAVE] = [1, 2]

  await down(LEAP, '#leap')
  await phone.waitForFunction(() => window.player.charging)
  await down(WEAVE, '#weave')
  await phone.waitForFunction(() => window.player.weave && window.player.charging)
  await up(WEAVE)
  await phone.waitForFunction(() => window.player.weave && window.player.charge >= 0.99)
  await up(LEAP)
  await phone.waitForFunction(() => window.strand.path && window.player.mode === 'ground')
  await desk.waitForFunction(() => window.net.lines.length === 1 && window.net.lines[0].points.length === 48)
  console.log('One thumb held Pounce while the other tapped Weave, and the strand reached the second client')
  if (chase) return checkChase(desk, phone, stick)

  await phone.tap('#weave')
  await stick(1)
  await phone.waitForFunction(
    () => (window.player.riding?.at as number) < (window.player.riding?.line.length as number) * 0.6,
  )
  await seen('r.state.mode === "silk" && ride.at && r.body.spider.gait.holds >= 3')
  await stick(0)
  await phone.waitForFunction(() => window.player.riding?.hang === 1 && window.player.riding.v === 0)
  await seen('Math.abs(ride.at - arg) < .004 && r.body.spider.gait.holds >= 6', await at())
  console.log('Let go of the stick: it hangs, and the peer sees it hang in the same place')

  const high = await at()
  await stick(-1)
  await phone.waitForFunction(high => (window.player.riding?.at as number) > high! + 0.06, high)
  await seen('ride.at > arg + .03', high)
  await stick(1)
  await phone.waitForFunction(high => (window.player.riding?.at as number) < high!, high)
  await stick(0)
  await phone.waitForFunction(() => window.player.riding?.v === 0)
  await seen('Math.abs(ride.at - arg) < .004', await at())
  console.log('It turned round twice on the strand, and the peer followed')

  await phone.evaluate(() => {
    const p = window.strand.path!.points,
      a = p.at(-1)!,
      b = p[0]
    window.cam.yaw = Math.atan2(a.x - b.x, a.z - b.z) + 0.55
    window.cam.pitch = -0.35
    window.cam.free = 99
  })
  const left = () => phone.evaluate(() => [window.strand.frame(window.net, true)!.left, performance.now() / 1000])
  const [before, since] = await left()
  await down(LEAP, '#leap')
  await phone.waitForFunction(() => window.player.charge > 0.8 && window.player.mode === 'silk')
  await up(LEAP)
  await phone.waitForFunction(() => window.player.mode === 'air')
  await down(WEAVE, '#weave')
  await seen('r.state.mode === "air" && r.state.reach')
  await phone.waitForFunction(() => window.player.mode === 'silk')
  await up(WEAVE)
  await phone.waitForFunction(() => window.player.riding?.hang === 1)
  await seen('r.state.mode === "silk" && Math.abs(ride.at - arg) < .012', await at())
  const [after, then] = await left()
  assert.ok(
    Math.abs(before - after - (then - since)) < 0.05,
    `the countdown ran ${before - after} s in ${then - since} s`,
  )
  console.log('It leapt off and caught the strand again, without winning any time')

  const remaining = await desk.evaluate(() => window.net.lines[0].left)
  await phone.click('#pause')
  await phone.waitForFunction(() => window.game.screen === 'pause' && window.strand.path)
  await desk.waitForFunction(() => window.net.rivals.get(2)?.state!.over && window.net.lines.length === 0)
  await phone.click('#play')
  await desk.waitForFunction(
    left => !window.net.rivals.get(2)?.state!.over && (window.net.lines[0]?.left as number) < left!,
    remaining,
  )
  await phone.waitForFunction(() => window.player.mode === 'silk')
  console.log('Paused silk was hidden from the peer and resumed without a timer reset')

  await phone.waitForFunction(() => window.player.mode !== 'silk' && !window.strand.path, null, {timeout: 50000})
  await seen('r.state.mode !== "silk"')
  await desk.waitForFunction(() => window.net.lines.length === 0)
  await phone.waitForFunction(() => window.player.mode === 'ground')
  console.log('Its time ran out under it: the spider fell and the strand went, on both clients')
}

async function checkChase(desk: Page, phone: Page, stick: (way: number) => Promise<void>) {
  await both(p =>
    p.waitForFunction(() => {
      const rows = [...document.querySelectorAll('#rivals li')]
      const badge = (selector: string) => {
        const el = document.querySelector('#rivals ' + selector + ' .level')
        return el?.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}) && el.textContent
      }
      return (
        rows.length === 2 &&
        badge('li.me') === (window.net.me === 1 ? 'Lv 6' : 'Lv 3') &&
        badge('li:not(.me)') === (window.net.me === 1 ? 'Lv 3' : 'Lv 6')
      )
    }),
  )
  await both(p =>
    p.evaluate(() => {
      const draw = window.silk.lines
      window.chaseFrame = {max: 0}
      window.silk.lines = list => {
        window.chaseFrame.max = Math.max(window.chaseFrame.max, list.length)
        window.chaseFrame.line = list[0]?.sway
        draw(list)
      }
    }),
  )
  await desk.evaluate(() =>
    addEventListener(
      'keydown',
      () => {
        const line = window.net.lines[0]
        window.player.reset()
        line.sway.at(line.length * 0.74, window.player.pos)
        window.player.pos.y += 0.06
        window.player.vel.set(0, -0.25, 0)
        window.player.mode = 'air'
        window.player.airTime = 0.12
        window.view.reset()
      },
      {capture: true, once: true},
    ),
  )
  await phone.tap('#weave')
  await stick(1)
  await phone.waitForFunction(() => (window.player.riding?.t as number) < 0.64 && window.player.riding!.v < -0.1)
  await desk.keyboard.down('KeyF')
  await desk.waitForFunction(
    () => window.player.riding?.flying && window.player.riding.t > 0.55 && window.player.riding.t < 0.9,
  )
  await desk.keyboard.up('KeyF')
  await desk.keyboard.down('KeyW')
  await Promise.all([
    phone.waitForFunction(() => (window.player.riding?.t as number) < 0.41).then(() => stick(0)),
    desk
      .waitForFunction(() => (window.player.riding?.t as number) < 0.53 && window.player.riding!.v < -0.1)
      .then(() => desk.keyboard.up('KeyW')),
  ])
  await both(p => p.waitForFunction(() => window.player.riding?.hang === 1 && window.player.riding.v === 0))
  const rider = (p: Page) => p.evaluate(() => ({at: window.player.riding!.at, pos: window.player.pos.toArray()}))
  const [pip, fern] = await Promise.all([rider(desk), rider(phone)])
  assert.ok(pip.at > fern.at, 'Pip is following Fern up the line')
  await both(async p => {
    const peer = p === desk ? fern : pip
    await p.evaluate(pos => {
      const d = window.player.pos
        .clone()
        .sub(new window.T.Vector3(...pos))
        .normalize()
      window.cam.yaw = Math.atan2(d.x, d.z) + 0.68
      window.cam.pitch = Math.asin(d.y) * 0.76
      window.cam.free = 99
      window.view.reset()
    }, peer.pos)
    await p.waitForFunction(at => {
      const r = window.net.rivals.get(3 - window.net.me)!,
        line = window.player.riding?.line
      return (
        line &&
        line === window.chaseFrame.line &&
        r.state!.mode === 'silk' &&
        r.body!.drawn.visible &&
        r.body!.riding?.line === line &&
        Math.abs(r.body!.riding.at - at) < 0.005 &&
        r.body!.spider.gait.holds >= 6
      )
    }, peer.at)
    assert.deepEqual(
      await p.evaluate(() => [window.chaseFrame.max, !!window.strand.path, window.net.lines.length]),
      p === phone ? [1, true, 0] : [1, false, 1],
    )
  })
  await Promise.all([shot(desk, 'chase-up'), shot(phone, 'chase-down')])
  console.log(
    'Both rosters showed the two levels. Pip caught Fern’s silk in midair and followed her up. Both saw two spiders gripping one strand.',
  )
  await phone.click('#pause')
  await desk.waitForFunction(
    () =>
      window.net.rivals.get(2)?.state!.over &&
      !window.net.lines.length &&
      !window.player.riding &&
      !window.chaseFrame.line,
  )
  console.log('Pausing the owner released the other spider and removed the line')
}

async function checkPlay(desk: Page, phone: Page) {
  await lineUp()
  await checkBearing(desk)
  await desk.keyboard.down('KeyW')
  const distance = await desk.evaluate(
    () =>
      new Promise<Crossing>(resolve => {
        let frames = 0,
          gap = Infinity,
          touch = 0,
          peak = 0
        const start = performance.now()
        function sample() {
          gap = Math.min(gap, window.player.pos.z - window.net.rivals.get(2)!.body!.pos.z)
          touch = Math.max(touch, window.player.touch)
          peak = Math.max(peak, window.player.backStep)
          if (++frames >= 15 && performance.now() - start >= 650) resolve({frames, gap, touch, peak})
          else requestAnimationFrame(sample)
        }
        sample()
      }),
  )
  await desk.keyboard.up('KeyW')
  console.log('Walking into a stationary rival', distance)
  assert.ok(distance.gap < -0.02 && distance.peak > 0.6 && !distance.touch)

  await lineUp()
  await both(p =>
    p.waitForFunction(() => window.net.foes.some(f => f.foe === 3 - window.net.me) && !window.net.nerve.safe),
  )
  const sentAt = Date.now()
  await desk.keyboard.press('Digit2')
  await phone.waitForFunction(() => {
    const r = window.net.rivals.get(1)!,
      signal = r.tag!.querySelector('.signal')
    return (
      r.state!.signal === 2 &&
      signal?.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}) &&
      Number(r.tag!.style.opacity) > 0
    )
  })
  await shot(phone, 'emote')
  await phone.tap('#signals button:first-child')
  await desk.waitForFunction(() => window.net.rivals.get(2)!.tag!.querySelector('.signal')?.textContent === 'Wave')
  console.log('Emotes visible in both directions, including a wave from touch controls')
  const before = await desk.evaluate(() => window.game.score),
    nerve = await phone.evaluate(() => window.net.nerve.left)
  await desk.keyboard.down('Space')
  await desk.waitForFunction(
    () => window.player.charging && window.player.ready > 0.15 && window.player.prey && window.game.prey?.foe === 2,
  )
  await shot(desk, 'pounce')
  await desk.keyboard.up('Space')
  await Promise.all([
    desk.waitForFunction(n => window.game.score >= n + 50, before),
    phone.waitForFunction(n => window.net.nerve.left === n - 1, nerve),
  ])
  assert.equal(hits.filter(e => e.k === 'h').length, 1)
  assert.equal(hits.filter(e => e.k === 'r' && e.r === 1).length, 1)
  await phone.waitForFunction(() => window.net.rivals.get(1)!.state!.level! >= 2)
  const xp = await desk.evaluate(() => (JSON.parse(localStorage.getItem('spider-skills-v1')!) as {xp: number}).xp)
  assert.ok(xp >= 10)
  console.log(
    'One confirmed pounce and a level visible to the second player',
    await desk.evaluate(() => ({points: window.game.score, level: document.querySelector('#level')!.textContent})),
    {xp},
  )
  await both(p => p.waitForFunction(() => window.player.mode === 'ground'))
  await desk.waitForFunction(() => window.net.rivals.get(2)!.state!.nerve === 2)
  await phone.waitForFunction(() => window.player.vel.length() < 0.001)
  await desk.waitForFunction(() => window.net.rivals.get(2)!.body!.pose!.speed === 0)
  const catches = await phone.evaluate(() => window.game.caught)
  await both(p =>
    p.evaluate(() => {
      if (!window.net.table.hosting()) return
      const at = (
        window.net.me === 2 ? window.player.pos.toArray() : window.net.rivals.get(2)!.state!.at.slice()
      ) as Point
      const fly = window.net.table.flies[0]!
      window.net.table.flies[0] = {...fly, kind: 0, v: fly.v + 1, from: at, home: at, t: 0, dur: 0, by: 0}
      window.net.table.greet()
    }),
  )
  await phone.waitForFunction(
    n =>
      window.game.caught === n + 1 &&
      window.net.nerve.left === 3 &&
      document.querySelector('#hpValue')!.textContent === '3/3' &&
      document.querySelector('#floaters small')?.textContent === '+1 HP',
    catches,
  )
  await desk.waitForFunction(() => window.net.rivals.get(2)!.state!.nerve === 3)
  console.log('A confirmed fly restored 2/3 to 3/3 HP on mobile and the rival saw the heal')
  await desk.keyboard.press('KeyJ')
  await desk.waitForSelector('body[data-screen=spider]')
  await phone.waitForFunction(
    () =>
      window.net.rivals.get(1)!.tag!.dataset.badge === 'Paused' &&
      [...document.querySelectorAll('#rivals li')].some(
        li => li.textContent.includes('Pip') && li.textContent.includes('paused'),
      ),
  )
  assert.equal(await desk.textContent('#records div:nth-child(2) b'), '1')
  await desk.click('#titles button:first-child')
  assert.equal(await desk.getAttribute('#titles button:first-child', 'aria-pressed'), 'true')
  await shot(desk, 'journal')
  await desk.keyboard.press('Escape')
  await desk.click('#play')
  await phone.waitForFunction(() => window.net.rivals.get(1)!.tag!.dataset.title === 'Pouncer')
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
  await both(p =>
    p.waitForFunction(() => {
      const r = window.net.rivals.get(3 - window.net.me)!
      return (
        window.game.screen === 'play' &&
        r.here &&
        !r.state!.over &&
        r.body!.shown &&
        !window.net.foes.some(f => f.foe === r.id)
      )
    }),
  )
  await desk.waitForFunction(() => window.net.rivals.get(2)!.tag!.dataset.badge === 'Peaceful')
  console.log('Both stay in the kitchen and neither can target the other')
  await desk.waitForFunction(t => Date.now() - t > 2800, sentAt)
  await desk.keyboard.press('Digit3')
  await phone.waitForFunction(() => {
    const r = window.net.rivals.get(1)!
    return r.state!.signal === 3 && r.state!.threat && r.tag!.querySelector('.signal')?.textContent === 'Duel?'
  })
  await phone.waitForFunction(() => {
    const r = window.net.rivals.get(1)!
    return !r.state!.signal && !r.state!.threat && !r.tag!.querySelector('.signal')
  })
  console.log('Duel display reached the second client and cleared with the emote')
  const peerArrows = phone.locator('#rivals li .bearing')
  assert.equal(await peerArrows.count(), 1)
  await desk.evaluate(() => {
    Object.defineProperty(document, 'hidden', {value: true, configurable: true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await phone.waitForFunction(
    () =>
      window.net.here === 0 &&
      !window.net.rivals.get(1)!.body &&
      !document.querySelector('#rivals')!.textContent.includes('Pip') &&
      window.net.table.hosting(),
  )
  assert.equal(await peerArrows.count(), 0, 'a sleeping peer leaves no direction marker')
  await desk.evaluate(() => {
    delete (document as {hidden?: boolean}).hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await desk.waitForSelector('body[data-screen=pause]')
  await desk.click('#play')
  await phone.waitForFunction(
    () =>
      window.net.here === 1 &&
      window.net.rivals.get(1)!.body?.shown &&
      document.querySelector('#rivals')!.textContent.includes('Pip'),
  )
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
  console.error(
    await both(p =>
      p
        .evaluate(
          () =>
            window.net && {
              board: document.querySelector('#rivals')?.outerHTML,
              away: window.net.run.away,
              here: window.net.here,
              me: window.net.me,
              nerve: window.net.nerve,
              screen: window.game.screen,
              pos: window.player.pos.toArray(),
              mode: window.player.mode,
              yaw: window.cam.yaw,
              chase: window.chaseFrame && {
                at: window.player.riding?.at,
                peer: window.net.rivals.get(3 - window.net.me)?.body?.riding?.at,
                max: window.chaseFrame.max,
                owned: !!window.strand.path,
                lines: window.net.lines.length,
              },
              gear: [...window.net.rivals.values()].map(r =>
                [
                  r.state!.bionic,
                  r.state!.shield,
                  !!r.legs,
                  !!r.shell,
                  r.body?.drawn.visible,
                  r.body?.pose?.speed,
                  r.body?.pos.z,
                ].join('/'),
              ),
              score: window.game.score,
              foes: window.net.foes.map(f => f.foe),
              target: window.game.prey?.foe,
              tags: [...document.querySelectorAll('.tag')].map(el => el.outerHTML),
            },
        )
        .catch(() => null),
    ),
  )
}

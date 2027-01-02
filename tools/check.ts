import {SOFT, STORY} from '../src/together.ts'
import {chromium} from 'playwright-core'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {JUMPS, NOTES, told} from '../src/notes.ts'
import {SAY} from '../src/return-line.ts'
import {encode} from '../src/net/tape.ts'
import {arcade} from './arcade.ts'
import {kitchen} from './beginner.ts'
import {play} from './recorded.ts'
import {checkCoats, fitCoats} from './check-coats.ts'
import {checkBadge, checkSpider, fitSpider} from './check-spider.ts'
import type {GuestMessage} from './release/relay.ts'
import type {Page} from 'playwright-core'

type Size = [width: number, height: number]
type Fitting = [...Size, who?: Page]
type Row = [name: string, value: string | number]
type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>
type Rolling = HTMLElement & {rolled?: Animation | null}
type Setting = string | number | boolean | Int32Array | Float32Array | null
type Upload = (
  this: WebGL2RenderingContext,
  ...a: Parameters<WebGL2RenderingContext['compressedTexSubImage2D']>
) => void
type Hidden = HTMLElement['hidden']
type Touch = {id: number; x: number; y: number}

const BOXES: Size[] = [
  [793, 446],
  [857, 482],
  [966, 543],
  [1083, 609],
]
const parts = {panels, hunt, company, screens},
  wanted = process.argv.slice(2),
  unknown = wanted.filter(name => !Object.hasOwn(parts, name))
if (unknown.length) {
  console.error(`No such part: ${unknown.join(', ')}. There are ${Object.keys(parts).join(', ')}.`)
  process.exit(1)
}
const server = await preview({
    build: {outDir: process.env.CHECK_OUT_DIR || 'dist'},
    preview: {host: '127.0.0.1', port: 0},
    logLevel: 'warn',
  }),
  url = server.resolvedUrls!.local[0]
const browser = await chromium.launch({
  ...(process.env.CHROME ? {executablePath: process.env.CHROME} : {channel: 'chrome'}),
  args: [
    '--mute-audio',
    '--enable-automation',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
})
const session = await browser.newBrowserCDPSession()
assert.ok((await session.send('Browser.getBrowserCommandLine')).arguments.includes('--mute-audio'))
await session.detach()
const bad: string[] = []
async function open(phone?: boolean, soft?: boolean) {
  const page = await (
    await browser.newContext({viewport: {width: 844, height: 390}, isMobile: phone, hasTouch: phone})
  ).newPage()
  page.on('pageerror', e => bad.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') bad.push(m.text() + ' ' + m.location().url)
  })
  await page.addInitScript(() => {
    const still = new CSSStyleSheet()
    still.replaceSync('#menu,#notes,#closet,#journal{transition:none!important}')
    document.adoptedStyleSheets = [still]
    window.draws = 0
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const)
      WebGL2RenderingContext.prototype[k] = () => {
        window.draws++
      }
  })
  if (!soft)
    await page.addInitScript(() => {
      const ask = WebGL2RenderingContext.prototype.getParameter
      WebGL2RenderingContext.prototype.getParameter = function (k: number) {
        return k === 37446 ? 'A graphics card' : (ask.call(this, k) as Setting)
      }
    })
  return page
}
const at = (page: Page, screen: string) =>
  page.waitForFunction(
    s => {
      if (document.body.dataset.screen !== s) return false
      if (s !== 'menu') return true
      const status = document.querySelector('#company')!.textContent
      return (
        !document.querySelector<HTMLButtonElement>('#play')!.disabled &&
        document.querySelector('#label')!.textContent === 'Play' &&
        !!status &&
        !/Opening|Connecting|Trying to reconnect/.test(status)
      )
    },
    screen,
    {timeout: 120000, polling: 100},
  )
const drawn = async (page: Page) => {
  const n = await page.evaluate(() => window.draws)
  await page.waitForFunction(n => window.draws > n + 1000, n, {timeout: 30000, polling: 100})
}
const expected = (what: RegExp) => {
  for (let i = bad.length; i--;) if (what.test(bad[i])) bad.splice(i, 1)
}
const step = (name: string) => console.log('ok  ' + name)
const fact = (p: Page) =>
  p.evaluate((): [said: string, shown: string | false] => [
    document.querySelector('#cardTitle')!.textContent,
    document.querySelector('#card')!.classList.contains('on') &&
      getComputedStyle(document.querySelector('#card')!).visibility,
  ])
try {
  for (const name of wanted.length ? wanted : Object.keys(parts)) {
    await parts[name as keyof typeof parts]()
    assert.deepEqual(bad, [])
    step('no errors in ' + name)
  }
} catch (e) {
  console.error(e, '\nErrors on the page:', bad)
  process.exitCode = 1
} finally {
  await browser.close()
  await new Promise(r => server.httpServer.close(r))
}

async function panels() {
  await checkSpider(await open(), url)
  step('My spider opens beside the animal, hands over to Coats and gives the menu back')
  await checkBadge(await open(), url)
  step('the Supporter badge can be tried on before it is bought')
  await checkCoats(await open(), url)
  step('a catch earns a coat, which stays on through a reload alongside a separate goal')
}

async function hunt() {
  const page = await open()
  let cut = 0,
    arrive!: () => void
  const held = new Promise<void>(r => {
    arrive = r
  })
  await page.route('**/data/pictures-3.*', async r => {
    await held
    await r.continue()
  })
  await page.route('**/data/sky.webp', r => (cut++ ? r.continue() : r.abort()))
  let release!: () => void
  const gate = new Promise<void>(r => {
    release = r
  })
  await page.route('**/data/kitchen.0.glb', async r => {
    await gate
    await r.continue()
  })
  const requested = page.waitForRequest('**/data/sky.webp', {timeout: 30000})
  try {
    await page.goto(url, {waitUntil: 'commit'})
    await requested
  } finally {
    release()
  }
  await at(page, 'menu')
  assert.equal(cut, 2)
  step('overlaps geometry and sky, and asks again for a file that failed')
  expected(/ERR_FAILED.*\/data\/sky\.webp$/)
  await drawn(page)
  step('draws the menu')
  await page.keyboard.press('Enter')
  await at(page, 'play')
  await page.keyboard.down('KeyW')
  await drawn(page)
  await page.keyboard.up('KeyW')
  step('starts a round and walks')
  await page.waitForFunction(() => document.pointerLockElement, null, {timeout: 10000})
  await page.evaluate(() => document.exitPointerLock())
  await at(page, 'pause')
  await page.keyboard.press('Enter')
  await at(page, 'play')
  step('catches the mouse, and holds still when it gets away')
  await page.keyboard.down('Space')
  await page.waitForFunction(
    () =>
      document.querySelector('#lab')!.classList.contains('on') &&
      /^\d+\.\d cm$/.test(document.querySelector('#gap')!.textContent) &&
      document.querySelector<HTMLElement>('#reticle')!.style.getPropertyValue('--o') === '1' &&
      document.querySelector<HTMLElement>('#prey')!.style.getPropertyValue('--o') === '1',
    null,
    {timeout: 30000},
  )
  step('shows the leap while it takes aim')
  await page.keyboard.up('Space')
  await page.waitForFunction(() => document.querySelector('#labTitle')!.textContent === 'Landed', null, {
    timeout: 30000,
    polling: 30,
  })
  step('leaps and lands')
  await page.waitForFunction(() => document.querySelector('#card.on'), null, {timeout: 30000})
  const since = Date.now(),
    [said] = await fact(page)
  assert.ok(said)
  await page.setViewportSize({width: 900, height: 482})
  await page.keyboard.press('KeyP')
  await at(page, 'pause')
  await page.waitForTimeout(600)
  assert.deepEqual(await fact(page), [said, 'visible'], 'gone in the pause')
  await page.setViewportSize({width: 844, height: 390})
  await page.keyboard.press('Enter')
  await at(page, 'play')
  await page.waitForTimeout(Math.max(0, 9500 - (Date.now() - since)))
  assert.deepEqual(await fact(page), [said, 'visible'], 'gone by itself')
  await page.keyboard.press('KeyP')
  await at(page, 'pause')
  await page.click('#open')
  await at(page, 'notes')
  await page.waitForFunction(
    t => document.querySelector('#fact')!.textContent === t && !document.querySelector('#card.on'),
    said,
    {timeout: 5000},
  )
  await page.click('#back')
  await at(page, 'pause')
  await page.keyboard.press('Enter')
  await at(page, 'play')
  step('a fact stays until it is closed, and the notebook opens at it')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#leap.down'), null, {timeout: 10000})
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {value: true, configurable: true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await at(page, 'pause')
  await page.waitForFunction(() => !document.querySelector('#leap.down'), null, {timeout: 5000})
  await page.keyboard.up('Space')
  step('holds still out of sight, and lets go')
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {value: false, configurable: true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.exposeFunction('arrive', () => arrive())
  await page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>('#world')!,
      x = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!,
      on = (name: string) => new Promise(r => canvas.addEventListener(name, r, {once: true}))
    for (let i = 0; i < 2; i++) {
      const gone = on('webglcontextlost'),
        back = on('webglcontextrestored')
      x.loseContext()
      await gone
      setTimeout(() => x.restoreContext(), 100)
      await back
      if (i) window.arrive()
      await new Promise(r => setTimeout(r, 200))
    }
  })
  await drawn(page)
  step('draws again after a graphics reset')
  await page.close()
  const unlucky = await open()
  let missing = 1
  await unlucky.route('**/data/kitchen.1.glb', r => (missing-- > 0 ? r.fulfill({status: 404}) : r.continue()))
  await unlucky.goto(url, {waitUntil: 'commit'})
  await unlucky.waitForFunction(
    () =>
      document.querySelector('#label')!.textContent === 'Try again' &&
      !document.querySelector<HTMLButtonElement>('#play')!.disabled,
    null,
    {timeout: 60000},
  )
  expected(/404.*\/data\/kitchen\.1\.glb/)
  await unlucky.click('#play')
  await at(unlucky, 'menu')
  step('tries again when the kitchen did not arrive')
  const tips = () => unlucky.getAttribute('#tips', 'aria-pressed')
  assert.equal(await tips(), 'true')
  await unlucky.click('#tips')
  assert.equal(await tips(), 'false')
  await unlucky.reload({waitUntil: 'commit'})
  await at(unlucky, 'menu')
  assert.equal(await tips(), 'false')
  await unlucky.addStyleTag({content: '#hud,#lab,#card,#hint{transition:none!important}'})
  const panels = () =>
    unlucky.evaluate(() =>
      [...document.querySelectorAll('#lab,#card,#hint')]
        .filter(e => e.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}))
        .map(e => e.id),
    )
  await unlucky.click('#play')
  await at(unlucky, 'play')
  await unlucky.keyboard.down('Space')
  await unlucky.waitForFunction(
    () => document.querySelector<HTMLElement>('#reticle')!.style.getPropertyValue('--o') === '1',
  )
  await drawn(unlucky)
  assert.deepEqual(await panels(), [])
  await unlucky.keyboard.up('Space')
  await unlucky.waitForFunction(() => parseInt(document.querySelector('#have')!.textContent, 10) > 0)
  await drawn(unlucky)
  assert.deepEqual(await panels(), [])
  await unlucky.keyboard.press('KeyP')
  await at(unlucky, 'pause')
  await unlucky.click('#open')
  await at(unlucky, 'notes')
  const jump = NOTES.findIndex(n => n.id === 'pump')
  await unlucky.click(`#marks button.have:nth-child(${jump + 1})`)
  await unlucky.waitForFunction(title => document.querySelector('#fact')!.textContent === title, NOTES[jump].title)
  await unlucky.click('#back')
  await at(unlucky, 'pause')
  await unlucky.click('#tips')
  assert.equal(await tips(), 'true')
  await unlucky.click('#play')
  await at(unlucky, 'play')
  await unlucky.keyboard.down('Space')
  await unlucky.waitForSelector('#lab.on')
  assert.ok((await panels()).includes('lab'))
  await unlucky.keyboard.up('Space')
  await unlucky.close()
  step('tips stay off after a reload, discoveries stay in the notebook, and tips can return at pause')
  const guest = await open(),
    worlds: (string | undefined)[] = []
  guest.on('websocket', socket =>
    socket.on('framesent', ({payload}) => {
      const m = JSON.parse(String(payload)) as GuestMessage
      if (m!.t === 'hello') worlds.push(m!.world)
    }),
  )
  await guest.goto(url + '?room=tea', {waitUntil: 'commit'})
  await at(guest, 'menu')
  assert.deepEqual(await guest.evaluate(() => ['#label', '#story'].map(k => document.querySelector(k)!.textContent)), [
    'Play',
    STORY,
  ])
  assert.equal(await guest.locator('#privateRoom,#rooms,#together').count(), 0)
  assert.doesNotMatch((await guest.textContent('#company'))!, /Room tea/)
  await guest.click('#play')
  await at(guest, 'play')
  assert.equal(await guest.isVisible('#clock'), false)
  await guest.keyboard.press('KeyP')
  await at(guest, 'pause')
  assert.equal(await guest.evaluate(() => document.querySelector<HTMLElement>('#again')!.hidden), true)
  await guest.keyboard.press('KeyR')
  await guest.waitForTimeout(300)
  assert.equal(await guest.evaluate(() => document.body.dataset.screen), 'pause', 'R starts over in the open kitchen')
  await guest.click('#play')
  await at(guest, 'play')
  assert.deepEqual(worlds, ['kitchen-s'])
  step('Play and old invitations keep one kitchen across pause and resume')
  await guest.close()
}

async function company() {
  const bvh = await kitchen(),
    rounds = [1, 2, 3, 4, 5]
      .map(n => play(bvh, n))
      .filter(round => round !== null)
      .slice(0, 2)
      .map(encode)
  assert.equal(rounds.length, 2)
  const lonely = await open()
  await lonely.addInitScript(arcade, rounds)
  await lonely.addInitScript(() => localStorage.setItem('spider-taught', '1'))
  await lonely.goto(url, {waitUntil: 'commit'})
  await at(lonely, 'menu')
  await lonely.waitForFunction(() => document.querySelector('#company')!.textContent === '2 recorded rivals', null, {
    timeout: 30000,
  })
  await lonely.waitForTimeout(3000)
  await lonely.click('#play')
  await at(lonely, 'play')
  await lonely.keyboard.down('KeyS')
  await lonely.waitForFunction(() => (window.shared?.[3] as number) >= 36000)
  await lonely.keyboard.up('KeyS')
  await lonely.evaluate(() => {
    const story: (string | undefined)[] = (window.story = []),
      $ = (s: string) => document.querySelector(s)!,
      key = (type: string) => dispatchEvent(new KeyboardEvent(type, {code: 'Space', bubbles: true}))
    let next = 0
    new MutationObserver(() => story.push(document.body.dataset.screen)).observe(document.body, {
      attributes: true,
      attributeFilter: ['data-screen'],
    })
    setInterval(() => {
      const dead = story.includes('swatted')
      if (!dead && $('#toast').textContent.startsWith('Swatted')) story.push('swatted')
      if (dead && !story.includes('leap')) {
        if ($('#lab').classList.contains('on')) story.push('leap')
        else if (performance.now() > next) {
          next = performance.now() + 1500
          key('keyup')
          key('keydown')
        }
      }
    }, 100)
  })
  await lonely.waitForFunction(
    () => [...document.querySelectorAll('#rivals .recorded b')].some(b => b.textContent !== '0'),
    null,
    {timeout: 60000, polling: 100},
  )
  await lonely.waitForSelector('#nerve:not([hidden]) #hpBar b:nth-child(3)')
  assert.deepEqual(
    await lonely.evaluate(() => [
      document.querySelectorAll('#rivals li').length,
      [...document.querySelectorAll('#rivals .recorded')]
        .map(e => e.querySelector('span')!.textContent + ' ' + e.querySelector('small')!.textContent)
        .sort(),
      document.querySelectorAll('.tag.recorded').length,
    ]),
    [3, ['Guest-17D1 recorded', 'Mara recorded'], 2],
  )
  step('recorded rivals hunt in an empty kitchen')
  await lonely.waitForFunction(() => window.story.includes('leap'), null, {timeout: 120000, polling: 100})
  assert.deepEqual(await lonely.evaluate(() => window.story), ['swatted', 'leap'])
  step('the swatter ends a life, and the next one begins by itself')
  await lonely.evaluate(() => {
    window.flags = 4
    const sit = () =>
      window.friend([Date.now() % 1e7, -20000, 400, 20000, 0, 0, 0, 1000, window.flags, 0, 0, 0, 4400, 1, 0, 3])
    sit()
    window.sending = setInterval(sit, 66)
  })
  await lonely.waitForFunction(
    () => !document.querySelector('.recorded') && document.querySelectorAll('#rivals li').length === 2,
    null,
    {timeout: 20000},
  )
  step('recorded rivals make room for a friend')
  await lonely.evaluate(() => {
    window.flags |= 32
  })
  await lonely.waitForFunction(
    () =>
      !document.querySelector('#rivals')!.textContent.includes('Friend') &&
      !document.querySelector('.tag:not(.recorded)'),
  )
  await lonely.waitForSelector('#rivals li.recorded')
  step('a hidden tab loses its score row and body and gives practice rivals their places back')
  await lonely.evaluate(() => {
    window.flags = 4
  })
  await lonely.waitForFunction(
    () =>
      !document.querySelector('.recorded') &&
      [...document.querySelectorAll('#rivals li')].some(
        li =>
          li.querySelector('.bearing') &&
          li.textContent.includes('Friend') &&
          li.querySelector('b')!.textContent === '4,400',
      ),
  )
  await lonely.evaluate(() => clearInterval(window.sending))
  await lonely.waitForFunction(
    () =>
      !document.querySelector('#rivals')!.textContent.includes('Friend') &&
      !document.querySelector('.tag:not(.recorded)'),
  )
  step('a returning player keeps their score, then expires even if the relay repeats the last pose')
  await lonely.close()
  const first = await open()
  await first.addInitScript(arcade, [])
  await first.addInitScript(() => {
    window.warned = false
    setInterval(() => {
      if (document.querySelector('#toast')?.textContent === 'Move!') window.warned = true
    }, 50)
  })
  await first.goto(url, {waitUntil: 'commit'})
  await at(first, 'menu')
  await first.click('#play')
  await at(first, 'play')
  const began = Date.now()
  await first.waitForFunction(
    () =>
      document.querySelectorAll('#rivals .recorded').length === 2 &&
      [...document.querySelectorAll('#rivals .recorded b')].some(b => b.textContent !== '0'),
    null,
    {timeout: 60000, polling: 100},
  )
  assert.deepEqual(
    await first.evaluate(() =>
      [...document.querySelectorAll('#rivals .recorded small, .tag.recorded small')].map(e => e.textContent),
    ),
    ['bot', 'bot', 'bot', 'bot'],
  )
  step('bots hunt along where nobody has been recorded')
  await first.waitForTimeout(Math.max(0, 24_000 + began - Date.now()))
  assert.deepEqual(
    await first.evaluate(() => [
      window.warned,
      document.querySelector('#card.on')?.textContent || '',
      document.querySelector('#hint')!.textContent,
    ]),
    [false, '', 'WASD to crawl, mouse to look'],
  )
  step('the swatter and the facts wait while somebody new reads the controls')
  await first.keyboard.press('KeyP')
  await at(first, 'pause')
  assert.equal(await first.evaluate(() => document.querySelector('#company')!.textContent), 'You and 2 bots')
  await first.close()
  const slow = await open(false, true)
  await slow.addInitScript(() => {
    const raf = requestAnimationFrame.bind(window),
      wide = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width')!
    let at = 0,
      time = 0,
      emptied = -1
    window.sizes = new Set()
    window.black = 0
    Object.defineProperty(HTMLCanvasElement.prototype, 'width', {
      ...wide,
      set(this: HTMLCanvasElement, v: number) {
        wide.set!.call(this, v)
        if (this.id === 'world') {
          emptied = window.draws
          window.sizes.add(v)
        }
      },
    })
    window.requestAnimationFrame = f =>
      raf(t => {
        if (t !== at) {
          at = t
          time += 30
        }
        f(time)
      })
    const look = () => {
      raf(look)
      if (emptied === window.draws) window.black++
      emptied = -1
    }
    raf(look)
  })
  await slow.goto(url, {waitUntil: 'commit'})
  await at(slow, 'menu')
  assert.equal(await slow.textContent('#story'), SOFT)
  step('a browser without the graphics card says so')
  await slow.evaluate(() => {
    window.sizes.clear()
    window.black = 0
  })
  await slow.waitForFunction(() => window.sizes.size > 2, null, {timeout: 60000})
  assert.equal(await slow.evaluate(() => window.black), 0, 'an empty picture was shown')
  step('the picture is never empty when its sharpness changes')
  await slow.keyboard.press('Enter')
  await at(slow, 'play')
  await slow.keyboard.down('Space')
  await slow.waitForFunction(
    () =>
      document.querySelector('#lab.on') &&
      document.querySelector<HTMLElement>('#reticle')!.style.getPropertyValue('--o') === '1',
  )
  await slow.keyboard.up('Space')
  await slow.waitForFunction(() => document.querySelector('#card.on'), null, {timeout: 30000})
  await slow.keyboard.press('KeyX')
  assert.equal((await fact(slow))[1], false)
  step('X closes a fact')
  await slow.close()
}

async function screens() {
  const pocket = await open(true),
    asked: string[] = []
  pocket.on('request', r => asked.push(new URL(r.url()).pathname))
  await pocket.addInitScript(() => {
    localStorage.setItem('spider-skills-v1', '{"xp":35}')
    const proto: {compressedTexSubImage2D: Upload} = WebGL2RenderingContext.prototype,
      send = proto.compressedTexSubImage2D
    window.sent = 0
    window.resets = 0
    proto.compressedTexSubImage2D = function (...a) {
      send.apply(this, a)
      if (++window.sent !== 500) return
      const x = this.getExtension('WEBGL_lose_context')!
      this.canvas.addEventListener('webglcontextlost', () => setTimeout(() => x.restoreContext(), 100), {once: true})
      this.canvas.addEventListener('webglcontextrestored', () => {
        window.resets++
      })
      x.loseContext()
    }
  })
  await pocket.goto(url, {waitUntil: 'commit'})
  await at(pocket, 'menu')
  await fitSpider(pocket)
  step('My spider fits every window and leaves the animal in view')
  await fitCoats(pocket)
  step('all the coat controls fit on phones')
  await pocket.tap('#play')
  await at(pocket, 'play')
  await drawn(pocket)
  assert.ok(
    asked.includes('/data/pictures-1.0.bin') &&
      asked.includes('/data/phone/light.webp') &&
      asked.includes('/data/sky.webp') &&
      !asked.some(p => /pictures-3|^\/data\/(light|phone\/sky)/.test(p)),
  )
  assert.equal(await pocket.evaluate(() => window.resets), 1)
  step('a phone plays with the shared sky after a graphics reset while loading')
  const touch = await pocket.context().newCDPSession(pocket)
  const send = (type: 'touchStart' | 'touchEnd' | 'touchMove' | 'touchCancel', ...touchPoints: Touch[]) =>
    touch.send('Input.dispatchTouchEvent', {type, touchPoints})
  const [left, right] = await pocket.evaluate(() =>
    ['#stick', '#leap'].map((selector, id) => {
      const b = document.querySelector(selector)!.getBoundingClientRect()
      return {id: id + 1, x: b.left + b.width / 2, y: b.top + b.height / 2}
    }),
  )
  await send('touchStart', left)
  await send('touchStart', left, right)
  await send('touchMove', {...left, y: left.y - 18}, {...right, x: right.x - 72})
  await pocket.waitForFunction(
    () =>
      document.querySelector('#leap.down') &&
      document.querySelector<HTMLElement>('#stick i')!.style.transform &&
      document.querySelector<HTMLElement>('#reticle')!.style.getPropertyValue('--o') === '1',
  )
  await send('touchCancel')
  await pocket.waitForFunction(
    () =>
      !document.querySelector('#leap.down') &&
      !document.querySelector<HTMLElement>('#stick i')!.style.transform &&
      document.querySelector<HTMLElement>('#reticle')!.style.getPropertyValue('--o') === '0',
  )
  await send('touchStart', right)
  await send('touchMove', {...right, x: right.x + 72})
  await pocket.waitForFunction(
    () => document.querySelector<HTMLElement>('#reticle')!.style.getPropertyValue('--o') === '1',
  )
  await send('touchEnd')
  await touch.detach()
  await pocket.waitForFunction(() => document.querySelector('#labTitle')!.textContent === 'Landed')
  step('two thumbs steer and aim, cancel safely and release Pounce outside the button')
  await pocket.waitForFunction(
    () => document.querySelector('#card.on') && getComputedStyle(document.querySelector('#card')!).opacity === '1',
    null,
    {timeout: 30000},
  )
  await pocket.tap('#shut')
  assert.equal((await fact(pocket))[1], false)
  step('a tap on the cross closes a fact')
  const other = await open()
  await other.addInitScript(arcade, [])
  await other.goto(url, {waitUntil: 'commit'})
  await at(other, 'menu')
  await other.click('#play')
  await at(other, 'play')
  await other.waitForSelector('#nerve:not([hidden]) #hpBar b:nth-child(3)')
  const vitality = await other.innerHTML('#nerve')
  await other.close()
  const desk = await open(false)
  await desk.goto(url, {waitUntil: 'commit'})
  await at(desk, 'menu')
  await desk.click('#play')
  await at(desk, 'play')
  for (const p of [pocket, desk])
    await p.addStyleTag({content: '*{transition:none!important;animation:none!important}'})
  for (const p of [pocket, desk])
    await p.evaluate(() => {
      const list = document.createElement('ul')
      list.id = 'rivals'
      list.className = 'playing'
      document.querySelector('#rivals')!.replaceWith(list)
      list.innerHTML = ['You', 'Maximiliana the Great', 'Guest-17D1', 'Guest-B48A', 'Guest-6DE1', 'Guest-A0C2']
        .map(
          (name, i) =>
            `<li style="--c:#7ab8ff" class="${i === 1 ? 'recorded' : ''}"><i></i><span>${name}</span>${i === 1 ? '<small>recorded</small>' : ''}<b>${(12840 - i * 610).toLocaleString('en')}</b></li>`,
        )
        .join('')
    })
  for (const [width, height, who = pocket] of [
    [390, 800],
    [375, 553],
    [360, 640],
    [320, 568],
    [844, 390],
    [820, 280],
    [734, 283],
    [667, 375],
    [667, 331],
    [568, 320],
    [568, 360],
    [480, 360],
    [366, 229],
    [340, 213],
    [1024, 768],
    [1024, 600],
    [390, 844, desk],
    [540, 960, desk],
    [760, 900, desk],
    [800, 450, desk],
    [640, 360, desk],
  ] as Fitting[]) {
    await who.setViewportSize({width, height})
    assert.deepEqual(
      await who.evaluate(
        async ([notes, why, vitality, long]) => {
          const $ = (s: string) => document.querySelector<HTMLElement>(s)!,
            hits = new Set<string>()
          document.body.dataset.screen = 'play'
          const put = (o: Record<string, string>) => {
            for (const k in o) {
              $(k).textContent = o[k]
            }
          }
          put({
            '#points': '1840',
            '#combo': 'x4',
            '#labTitle': 'Slowed 10 times',
            '#gap': '12.3 cm',
            '#speed': '0.88 m/s',
            '#angle': '42°',
            '#air': '120 ms',
            '#why': why,
            '#toast': 'Saved by the dragline',
          })
          const health = () => {
            $('#nerve').innerHTML = vitality
            $('#nerve').className = 'safe armed'
            $('#hpBar').lastElementChild!.className = 'lost'
            $('#winStreak').hidden = false
            put({'#hpValue': '2/3', '#kd': '21/12', '#streakCount': '12'})
          }
          health()
          for (const k of ['#combo', '#lab', '#toast']) $(k).classList.add('on')
          $('#toast').classList.add('low')
          $('#level span')?.remove()
          const news = document.createElement('span')
          news.innerHTML = '<b>Level 12 · </b>+1 skill point'
          $('#level').append(news)
          const words = (e: Element) => {
              const r = document.createRange()
              r.selectNodeContents(e)
              return r.getBoundingClientRect()
            },
            meet = (a: DOMRect, b: DOMRect) =>
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
          const offer = $('#nestFind'),
            hidden = offer.hidden
          offer.hidden = false
          offer.querySelector('span')!.innerHTML = '<svg viewBox="0 0 48 48"></svg>'
          const look = (card: boolean, hint: boolean) => {
            ;($('#cardText') as Rolling).rolled?.cancel()
            $('#card').classList.toggle('on', card)
            $('#hint').classList.toggle('on', hint)
            const seen = [
              '#card',
              '#hint',
              '#lab',
              '#toast',
              '#eyes',
              '#leap',
              '#stick',
              '#clock',
              '#score',
              '#level',
              '#level span',
              '#nerve',
              '#signals',
              '#corner',
              '#nestFind',
              '#rivals',
              '#weave',
              '#tracker',
            ]
              .filter(k => {
                const css = getComputedStyle($(k))
                if (k === '#nestFind' && (css.position !== 'fixed' || css.visibility === 'hidden')) return false
                if (k === '#signals' && css.visibility === 'hidden') return false
                return css.display !== 'none' && css.opacity !== '0'
              })
              .map((k): [string, DOMRect] => [k, $(k).getBoundingClientRect()])
            if (!card && !seen.some(([k]) => k === '#rivals')) hits.add('#rivals is missing')
            if (document.body.classList.contains('world')) {
              for (const part of ['#nerve', '#hpValue', '#hpBar b', '#guard', '#kd', '#winStreak', '#signals']) {
                const r = $(part).getBoundingClientRect()
                if (!r.width || !r.height) hits.add(part + ' is missing')
              }
            }
            seen.forEach(([k, a], i) => {
              if (a.left < -1 || a.right > innerWidth + 1 || a.top < -1 || a.bottom > innerHeight + 1)
                hits.add(k + ' leaves the screen')
              for (const [l, b] of seen.slice(i + 1)) if (meet(a, b)) hits.add(k + ' on ' + l)
            })
            if (card && matchMedia('(pointer:coarse)').matches) {
              const {offsetWidth: w, offsetHeight: h} = $('#shut'),
                {top, left} = getComputedStyle($('#shut'), ':after'),
                size = [w - 2 * parseFloat(left), h - 2 * parseFloat(top)]
              if (!(Math.min(...size) >= 44)) hits.add('#shut is too small for a finger: ' + size)
            }
            if (card) {
              $('#leap').classList.add('down')
              const {opacity, visibility} = getComputedStyle($('#shut').parentElement!)
              if (opacity === '0' && visibility !== 'hidden') hits.add('#shut can be tapped unseen')
              $('#leap').classList.remove('down')
            }
            if (card)
              for (const k of ['#cardFigure', '#cardTitle', '#cardText'])
                if (meet($('#shut').getBoundingClientRect(), words($(k)))) hits.add('#shut on ' + k)
          }
          for (const world of [false, true])
            for (const arcade of [false, true]) {
              document.body.classList.toggle('world', world)
              $('#nerve').hidden = !world
              document.body.classList.toggle('arcade', arcade)
              $('#lab').classList.remove('on')
              look(false, false)
              $('#lab').classList.add('on')
              for (const n of notes) {
                put({
                  '#cardFigure': n.figure,
                  '#cardTitle': n.title,
                  '#cardText': n.text,
                  '#hint': 'Left thumb crawls, right thumb looks',
                })
                look(true, true)
              }
              for (const text of [
                'Close enough. Hold Pounce to crouch',
                'Got it! Drag Pounce to aim again',
                'Got it! Now mind the swatter',
                'WASD to crawl, mouse to look',
                'It heard you run. Hold Shift to creep',
                'Pounce on another spider to fight it',
              ]) {
                put({'#hint': text, '#toast': 'You saved Maximilia…'})
                look(false, true)
              }
              for (const [first, second] of [
                ['They lost you', 'Hold still'],
                ['Shell broke', 'Swat blocked'],
              ]) {
                put({'#toast': first + ' ', '#hint': 'Got it! Now mind the swatter'})
                const line = document.createElement('small')
                line.textContent = second
                $('#toast').append(line)
                look(false, true)
              }
              put({'#toast': 'Saved by the dragline'})
            }
          const weave = $('#weave'),
            tracker = $('#tracker'),
            label = weave.querySelector('strong')!,
            timer = weave.querySelector('small')!,
            was: [label: string, timer: string, untimed: Hidden, bare: Hidden, untracked: Hidden] = [
              label.textContent,
              timer.textContent,
              timer.hidden,
              weave.hidden,
              tracker.hidden,
            ],
            task = tracker.innerHTML
          const ride = (text: string) => {
            health()
            $('#nerve').hidden = weave.hidden = tracker.hidden = timer.hidden = false
            weave.classList.add('lit')
            label.textContent = 'On silk'
            timer.textContent = '45s'
            tracker.innerHTML =
              '<span><svg viewBox="0 0 34 34"></svg></span><div><strong>New coat · Hairy-legged jumper</strong><small>Fighting spider  ·  Best 1480 / 1500</small></div>'
            put({'#points': '1840', '#combo': 'x4', '#toast': 'Saved by the dragline', '#hint': text})
            for (const k of ['#combo', '#hint']) $(k).classList.add('on')
          }
          for (const text of long) {
            for (let i = 0; i < 20; i++) {
              ride(text)
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
              if ($('#hint').textContent === text && $('#hint').classList.contains('on')) break
            }
            ride(text)
            for (const jump of [true, false]) {
              $('#lab').classList.toggle('on', jump)
              $('#toast').classList.toggle('on', jump)
              look(false, true)
              for (const n of notes) {
                put({'#cardFigure': n.figure, '#cardTitle': n.title, '#cardText': n.text})
                look(true, true)
              }
            }
          }
          ;[label.textContent, timer.textContent, timer.hidden, weave.hidden, tracker.hidden] = was
          weave.classList.remove('lit')
          tracker.innerHTML = task
          news.textContent = 'New title · Shapeshifter'
          look(false, true)
          document.body.classList.remove('world')
          $('#nerve').hidden = true
          news.remove()
          offer.hidden = hidden
          return [...hits]
        },
        [
          NOTES.map(({figure, title, text}) => ({figure, title, text})),
          JUMPS.reduce((a, b) => (b.length > a.length ? b : a)),
          vitality,
          [
            ...Object.values(SAY).map(t => t[+(who === pocket)]),
            who === pocket
              ? 'Aim at a spider. Hold Pounce, then release.'
              : 'Aim at a spider. Hold Space, then release.',
          ],
        ] as const,
      ),
      [],
      width + ' by ' + height + (who === desk ? ' with a mouse' : ''),
    )
  }
  for (const [width, height, who = pocket] of [
    [390, 800],
    [390, 620],
    [360, 600],
    [390, 760],
    [375, 553],
    [320, 568],
    [844, 390],
    [734, 283],
    [667, 331],
    [568, 320],
    [366, 229],
    [340, 213],
    [390, 844, desk],
    [540, 960, desk],
    [760, 900, desk],
    [366, 229, desk],
    ...BOXES.map(s => [...s, desk]),
  ] as Fitting[]) {
    await who.setViewportSize({width, height})
    assert.deepEqual(
      await who.evaluate(
        ([notes, STORY, SOFT]) => {
          const $ = (s: string) => document.querySelector<HTMLElement>(s)!,
            hits = new Set<string>(),
            put = (o: Record<string, string>) => {
              for (const k in o) $(k).textContent = o[k]
            }
          const box = (e: HTMLElement) => {
            const r = e.getBoundingClientRect(),
              words = document.createRange()
            words.selectNodeContents(e)
            const w = e.matches('button,a,#marks,#corner,#rivals,#card') ? r : words.getBoundingClientRect()
            return {left: w.left, right: w.right, top: r.top, bottom: r.bottom}
          }
          const look = (name: string, parts: string[]) => {
            const seen = parts
              .map((k): [string, HTMLElement] => [k, $(k)])
              .filter(([, e]) => e.getBoundingClientRect().height > 1 && getComputedStyle(e).opacity !== '0')
              .map(([k, e]): [string, Box] => [k, box(e)])
            seen.forEach(([k, a], i) => {
              if (a.left < -1 || a.right > innerWidth + 1 || a.top < -1 || a.bottom > innerHeight + 1)
                hits.add(name + ': ' + k + ' leaves the screen')
              for (const [l, b] of seen.slice(i + 1))
                if (
                  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
                )
                  hits.add(name + ': ' + k + ' on ' + l)
            })
          }
          const menu = (
            screen: string,
            a: string,
            b: string,
            story: string,
            label: string,
            results: Row[] = [],
            company = '11 others here now',
          ) => {
            document.body.dataset.screen = $('#menu').dataset.at = screen
            $('#rivals').className = ''
            $('#menu').classList.toggle('round', screen !== 'menu')
            $('#again').hidden = true
            $('#table').hidden = $('#invite').hidden = false
            $('#goals').classList.toggle('show', screen === 'pause')
            if (screen === 'pause')
              $('#goals')
                .querySelectorAll('button')
                .forEach((e, i) => {
                  e.hidden = false
                  e.querySelector('span')!.textContent = [
                    'Reach level 10',
                    'Score 1,500 in one life',
                    'Today: land 5 jumps of 6 cm',
                    'Tomorrow: Sun crown coat',
                  ][i]
                  e.querySelector('b')!.textContent = ['239 / 240 XP', '1499 / 1500', '4 / 5', '+175 XP'][i]
                  e.querySelector('small')!.textContent = [
                    '+1 skill point',
                    'Ant-walking jumper coat',
                    '+25 XP',
                    'Day 2 of 7  ·  Sun crown coat on day 7',
                  ][i]
                })
            put({
              '#titleA': a,
              '#titleB': b,
              '#story': story,
              '#label': label,
              '#have': '36/36',
              '#inviteLabel': 'Invite a friend',
              '#company': company,
            })
            $('#results').classList.toggle('show', results.length > 0)
            $('#results').innerHTML = results.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
            const shortcut = $('#nestShortcut')
            shortcut.classList.add('new')
            shortcut.querySelector('span')!.innerHTML = '<svg viewBox="0 0 48 48"></svg>'
            const parts = [
              '#menu h1',
              '#story',
              '#results',
              '#goals',
              '#play',
              '#again',
              '#open',
              '#mySpider',
              '#nestShortcut',
              '#dailyHint',
              '#invite',
              '#company',
              '#keys',
              '#maker',
              '#corner',
              '#collection',
              '#skills',
              '#tips',
              '#rivals',
              '#card',
            ]
            look(screen, parts)
            if (screen === 'pause') {
              $('#again').hidden = false
              $('#table').hidden = true
              $('#rivals').classList.add('off')
              look('solo pause', parts)
              $('#again').hidden = true
              $('#table').hidden = false
              $('#rivals').classList.remove('off')
            }
            if (!$('#card').classList.contains('on')) {
              document.body.classList.add('quiet')
              look(screen + ' without tips', parts)
              document.body.classList.remove('quiet')
            }
          }
          const fits = (innerWidth >= 900 && innerHeight >= 481) || (innerWidth < innerHeight && innerHeight >= 720),
            facts = (...how: Parameters<typeof menu>) => {
              ;($('#cardText') as Rolling).rolled?.cancel()
              $('#card').classList.add('on')
              for (const n of notes) {
                put({'#cardFigure': n.figure, '#cardTitle': n.title, '#cardText': n.text})
                menu(...how)
              }
              if ((getComputedStyle($('#card')).opacity === '1') !== fits) hits.add('the fact in: ' + how[0])
              $('#card').classList.remove('on')
            }
          $('#card').classList.remove('on')
          const round: Row[] = [
            ['Score', '12,840'],
            ['Best', '13,260'],
            ['Flies', 24],
            ['New facts', 12],
            ['Longest', '31.4 cm'],
          ]
          document.body.classList.add('soft')
          menu('menu', 'Spider', 'Simulator', SOFT, 'Play')
          document.body.classList.remove('soft')
          menu('menu', 'Spider', 'Simulator', STORY, 'Play')
          for (const company of ['2 recorded rivals', '1 recorded, 1 bot', 'You and 2 bots'])
            menu('menu', 'Spider', 'Simulator', STORY, 'Play', [], company)
          menu('menu', 'Spider', 'Simulator', STORY, 'Reconnect', [], 'It is full right now')
          menu('menu', 'Spider', 'Simulator', 'Day 7: catch a fly for the Sun crown coat and +175 XP.', 'Play')
          menu(
            'over',
            'Swatted',
            'flat',
            'Its blood pressure is gone, so its legs curl in. Jump clear when the red mark appears.',
            'Go again',
            round,
          )
          facts(
            'over',
            'Swatted',
            'flat',
            'Its blood pressure is gone, so its legs curl in. Jump clear when the red mark appears.',
            'Go again',
            round,
          )
          menu(
            'pause',
            'Holding',
            'still',
            'Score 1,500 in one life for the Red-backed jumper coat.',
            'Keep going',
            [],
            'Trying to reconnect',
          )
          menu('pause', 'Holding', 'still', 'Score 1,500 in one life for the Red-backed jumper coat.', 'Keep going')
          facts('pause', 'Holding', 'still', 'Score 1,500 in one life for the Red-backed jumper coat.', 'Keep going')
          document.body.dataset.screen = 'notes'
          for (const n of notes)
            for (const open of [true, false]) {
              $('#notes').classList.toggle('locked', !open)
              put({
                '#page': 'Field note 36 of 36',
                '#figure': open ? n.figure : '',
                '#fact': open ? n.title : 'Still to find',
                '#words': open ? n.page : n.how,
                '#source': open ? n.source : '',
              })
              look('note ' + n.id, [
                '#page',
                '#figure',
                '#fact',
                '#words',
                '#source',
                '#prev',
                '#marks',
                '#next',
                '#back',
                '#corner',
              ])
            }
          document.body.dataset.screen = 'play'
          $('#rivals').className = 'playing'
          return [...hits]
        },
        [NOTES.map(n => ({...n, page: told(n)})), STORY, SOFT] as const,
      ),
      [],
      width + ' by ' + height + (who === desk ? ' with a mouse' : ''),
    )
  }
  for (const [width, height] of [
    [1440, 800],
    [1536, 730],
    [1280, 720],
    [1366, 650],
  ]) {
    await desk.setViewportSize({width, height})
    const [title, end, maker] = await desk.evaluate(STORY => {
      document.body.classList.add('arcade')
      document.body.dataset.screen = 'menu'
      document.querySelector('#titleA')!.textContent = 'Spider'
      document.querySelector('#titleB')!.textContent = 'Simulator'
      document.querySelector('#story')!.textContent = STORY
      document.querySelector<HTMLElement>('#again')!.hidden = true
      document.querySelector('#menu')!.classList.remove('round')
      document.querySelector('#results')!.classList.remove('show')
      document.querySelector('#goals')!.classList.remove('show')
      document.querySelector<HTMLElement>('#table')!.hidden = document.querySelector<HTMLElement>('#invite')!.hidden =
        false
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect()
      return [r('#menu h1').top, r('#keys').bottom, r('#maker').top]
    }, STORY)
    assert.ok(
      title >= 212 && end < maker,
      width + ' by ' + height + ': the title starts at ' + title + ', the menu ends at ' + end + ' of ' + maker,
    )
  }
  await desk.close()
  assert.deepEqual(
    await pocket.evaluate(() => {
      const list = document.querySelector('#rivals')!
      list.replaceChildren()
      return [
        ['play', 'playing'],
        ['menu', ''],
        ['over', ''],
      ].map(([screen, name]) => {
        document.body.dataset.screen = screen
        list.className = name
        return getComputedStyle(list).display
      })
    }),
    ['none', 'none', 'none'],
  )
  step('nothing covers anything on a phone, upright or on its side, or in a narrow window')
  step("the title keeps clear of the arcade's box")
}

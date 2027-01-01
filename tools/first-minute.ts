import {existsSync, mkdirSync, readdirSync, writeFileSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {preview} from 'vite'

type ScreenSize = {width: number; height: number; dpr: number; touch?: boolean}
type Spot = {x: number; y: number}
type Button = Spot & {r: number}
type GetContext = (this: HTMLCanvasElement, kind: string, how?: WebGLContextAttributes) => RenderingContext | null
type DarkLook = [at: number, percent: number, picture: string | null]
type Told = {hint: string; toast: string; card: string; screen: string | undefined; points: string | null}
declare const window: {dark: DarkLook[]; frames: number}

if (process.env.MERGESTORM_BOX !== '1' && process.platform === 'darwin')
  throw new Error('Run this on a Mergestorm machine')
const SCREENS: Record<string, ScreenSize> = {
  desktop: {width: 1280, height: 720, dpr: 1},
  phone: {width: 800, height: 340, dpr: 2, touch: true},
  tall: {width: 390, height: 716, dpr: 2, touch: true},
  box: {width: 366, height: 229, dpr: 3, touch: true},
}
const args = process.argv.slice(2),
  names = args.filter(n => SCREENS[n]).map((n, i, all) => (all.indexOf(n) === i ? n : n + i)),
  QUIET = args.includes('--quiet'),
  LONG = Number(args.find(n => /^\d+$/.test(n)) ?? 45) * 1000,
  OUT = process.env.OUT ?? '.cook-out/first',
  outDir = process.env.DIST ?? 'dist'
mkdirSync(OUT, {recursive: true})
const base = 'C:/ms-playwright',
  dir =
    existsSync(base) &&
    readdirSync(base)
      .filter(n => /^chromium-/.test(n))
      .sort()[0],
  path = dir && ['chrome-win', 'chrome-win64'].map(d => `${base}/${dir}/${d}/chrome.exe`).find(existsSync)
const browser = await chromium.launch({
  ...(path ? {executablePath: path} : {channel: 'chrome'}),
  headless: process.platform !== 'win32',
  args: [
    '--mute-audio',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
})
await Promise.all(
  (names.length ? names : Object.keys(SCREENS)).map(async name => {
    const {width, height, dpr, touch} = SCREENS[name.replace(/\d+$/, '')],
      server = await preview({build: {outDir}, preview: {host: '127.0.0.1', port: 0}, logLevel: 'error'})
    const page = await (
        await browser.newContext({
          viewport: {width, height},
          deviceScaleFactor: dpr,
          isMobile: !!touch,
          hasTouch: !!touch,
        })
      ).newPage(),
      cdp = await page.context().newCDPSession(page),
      bad: string[] = [],
      start = Date.now(),
      at = () => ((Date.now() - start) / 1000).toFixed(1),
      say = (...a: string[]) => console.log(name, at(), ...a)
    page.on('pageerror', e => bad.push(e.message))
    page.on('console', m => {
      if (m.type() === 'error') bad.push(m.text().slice(0, 200))
    })
    let n = 0
    await page.addInitScript(() => {
      const get: GetContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        kind: string,
        how?: WebGLContextAttributes,
      ) {
        return get.call(this, kind, /^webgl/.test(kind) ? {...how, preserveDrawingBuffer: true} : how)
      } as HTMLCanvasElement['getContext']
      const c = document.createElement('canvas'),
        g = c.getContext('2d', {willReadFrequently: true})!
      c.width = 160
      c.height = 90
      let last = 0
      window.dark = []
      window.frames = 0
      const watch = (t: number) => {
        requestAnimationFrame(watch)
        window.frames++
        const w = document.querySelector<HTMLCanvasElement>('#world')
        if (t - last < 250 || document.body?.dataset.screen !== 'play' || !w) return
        last = t
        g.drawImage(w, 0, 0, 160, 90)
        const d = g.getImageData(0, 0, 160, 90).data
        let n = 0
        for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] < 2) n++
        if (n > 144 && window.dark.length < 200)
          window.dark.push([
            Math.round(t),
            n / 144,
            n > 300 && window.dark.filter(x => x[2]).length < 3 ? w.toDataURL('image/jpeg', 0.85) : null,
          ])
      }
      requestAnimationFrame(() => requestAnimationFrame(watch))
    })
    const picture = async (_moment?: string) => {
      if (!QUIET)
        await page.screenshot({path: `${OUT}/${name}-${String(n++).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 84})
    }
    await page.goto(server.resolvedUrls!.local[0], {waitUntil: 'commit'})
    await page.waitForTimeout(900)
    await picture('loading')
    await page
      .waitForFunction(
        () =>
          document.querySelector('#play') &&
          !document.querySelector<HTMLButtonElement>('#play')!.disabled &&
          document.body.dataset.screen === 'menu',
        null,
        {timeout: 90000, polling: 100},
      )
      .catch(() => say('no menu'))
    say('menu')
    await page.waitForTimeout(1200)
    await picture('menu')
    const play = (await page.locator('#play').boundingBox())!,
      px = play.x + play.width / 2,
      py = play.y + play.height / 2
    if (touch) await page.touchscreen.tap(px, py)
    else await page.mouse.click(px, py)
    say('pressed play')
    const middle = async (s: string): Promise<Button | null> => {
      const b = await page.locator(s).boundingBox()
      return b && {x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2}
    }
    await page
      .waitForFunction(() => document.body.dataset.screen === 'play', null, {timeout: 30000, polling: 50})
      .catch(() => say('no play'))
    say('playing')
    const t0 = Date.now()
    let next = 0,
      down = false,
      pounce = 0,
      rest = 0
    const said: Partial<Told> = {},
      drag = {x: width * 0.55, y: height * 0.45},
      stick = (touch && (await middle('#stick'))) as Button,
      leap = (touch && (await middle('#leap'))) as Button,
      fingers = new Map<number, Spot & {id: number}>()
    const finger = async (id: number, p: Spot | null) => {
      const had = fingers.has(id)
      if (p) fingers.set(id, {x: p.x, y: p.y, id})
      else {
        if (!had) return
        fingers.delete(id)
      }
      await cdp.send('Input.dispatchTouchEvent', {
        type: p ? (had ? 'touchMove' : 'touchStart') : 'touchEnd',
        touchPoints: [...fingers.values()],
      })
    }
    const walk = async (on: boolean, way = 0) => {
      const to = (touch && {
        x: stick.x + Math.sin(way) * stick.r * 0.7,
        y: stick.y - Math.cos(way) * stick.r * 0.7,
      }) as Spot
      if (touch) await finger(1, on ? (down ? to : {x: stick.x, y: stick.y}) : null)
      else if (on !== down) await page.keyboard[on ? 'down' : 'up']('KeyW')
      if (touch && on && !down) await finger(1, to)
      down = on
    }
    const look = async (dx: number) => {
      if (!dx) return
      if (!touch) {
        drag.x += dx
        await page.mouse.move(drag.x, drag.y)
        return
      }
      const y = height * 0.4
      if (!fingers.has(2)) {
        drag.x = width * 0.6
        await finger(2, {x: drag.x, y})
      }
      drag.x += dx
      await finger(2, {x: drag.x, y})
      if (drag.x < width * 0.35 || drag.x > width * 0.9) await finger(2, null)
    }
    while (Date.now() - t0 < LONG) {
      if (Date.now() - t0 >= next) {
        await picture()
        next += 2500
      }
      const s = await page.evaluate(() => {
        const q = (k: string) => document.querySelector<HTMLElement>(k)!,
          p = q('#prey'),
          m = /translate\(([-\d.]+)px, *([-\d.]+)px/.exec(p.style.transform) ?? [],
          on = (e: HTMLElement) => (e?.classList.contains('on') ? e.textContent.trim().replace(/\s+/g, ' ') : '')
        return {
          screen: document.body.dataset.screen,
          x: +m[1],
          y: +m[2],
          off: parseFloat(p.style.getPropertyValue('--r')) || 0,
          seen: p.style.getPropertyValue('--o') === '1',
          close: p.classList.contains('close'),
          hint: on(q('#hint')),
          toast: on(q('#toast')),
          card: on(q('#card')),
          points: q('#points').textContent,
        }
      })
      for (const k of ['hint', 'toast', 'card', 'screen', 'points'] as const)
        if (s[k] !== said[k]) {
          said[k] = s[k]
          if (s[k]) say(k + ':', s[k]!.slice(0, 120))
        }
      if (s.screen !== 'play') {
        await page.waitForTimeout(100)
        continue
      }
      const now = Date.now()
      if (pounce) {
        if (now > pounce) {
          if (touch) await finger(3, null)
          else await page.keyboard.up('Space')
          pounce = 0
          rest = now + 1100
        }
        await page.waitForTimeout(40)
        continue
      }
      const way = s.seen ? Math.atan2(s.x - width * 0.5, height * 0.62 - s.y) : 0.7,
        wrong = way / 2.4
      await look(Math.abs(way) < 2 ? Math.max(-24, Math.min(24, wrong * 60)) : 0)
      if (s.close && Math.abs(wrong) < 0.12 && now > rest) {
        await walk(false)
        if (touch) {
          await finger(2, null)
          await finger(3, leap)
        } else await page.keyboard.down('Space')
        pounce = now + 520
        continue
      }
      await walk(touch || Math.abs(wrong) < 0.4, way)
      await page.waitForTimeout(40)
    }
    await picture()
    const {dark, frames} = await page.evaluate(() => ({dark: window.dark, frames: window.frames}))
    say(
      `${frames} frames, ${dark.length} looks with more than 1% pure black`,
      dark
        .map(d => (d[0] / 1000).toFixed(1) + ' s ' + d[1].toFixed(0) + '%')
        .slice(0, 14)
        .join(', '),
    )
    dark
      .filter(d => d[2])
      .forEach((d, i) => writeFileSync(`${OUT}/${name}-black${i}.jpg`, Buffer.from(d[2]!.split(',')[1], 'base64')))
    say(
      'marks, s:',
      await page.evaluate(() =>
        performance
          .getEntriesByType('mark')
          .map(m => m.name + ' ' + (m.startTime / 1000).toFixed(1))
          .join(', '),
      ),
    )
    say('errors:', bad.length ? JSON.stringify([...new Set(bad)].slice(0, 5)) : 'none')
    await server.close()
  }),
)
await browser.close()
process.exit(0)

import {existsSync, mkdirSync, readdirSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {preview} from 'vite'
import * as blame from './blame.ts'

type ScreenSize = {width: number; height: number; touch?: boolean}
type Request = {url: string; from: number; to?: number; size: number}
if (process.env.MERGESTORM_BOX !== '1' && process.platform === 'darwin')
  throw new Error('Run this on a Mergestorm machine')
const LIMIT = 1000 * Number(process.env.LIMIT || 90)
const SCREENS: Record<string, ScreenSize> = {
    desktop: {width: 1280, height: 720},
    phone: {width: 844, height: 390, touch: true},
  },
  args = process.argv.slice(2),
  names = args.filter(n => SCREENS[n]),
  speed = Number(args.find(n => /^\d+$/.test(n)) ?? 30),
  outDir = process.env.DIST ?? 'dist'
const base = 'C:/ms-playwright',
  dir =
    existsSync(base) &&
    readdirSync(base)
      .filter(n => /^chromium-/.test(n))
      .sort()[0],
  path = dir && ['chrome-win', 'chrome-win64'].map(d => `${base}/${dir}/${d}/chrome.exe`).find(existsSync)
mkdirSync('.cook-out', {recursive: true})
const browser = await chromium.launch({
    ...(process.env.CHROME || path ? {executablePath: (process.env.CHROME || path) as string} : {channel: 'chrome'}),
    headless: process.platform !== 'win32',
    args: ['--mute-audio'],
  }),
  server = await preview({build: {outDir}, preview: {host: '127.0.0.1', port: 0}, logLevel: 'error'})
for (const name of names.length ? names : Object.keys(SCREENS)) {
  const {width, height, touch} = SCREENS[name],
    context = await browser.newContext({
      viewport: {width, height},
      isMobile: !!touch,
      hasTouch: !!touch,
      serviceWorkers: 'block',
    }),
    page = await context.newPage(),
    cdp = await context.newCDPSession(page),
    got = new Map<string, Request>(),
    bad: string[] = []
  page.on('pageerror', e => bad.push(e.message))
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 40,
    downloadThroughput: speed * 125000,
    uploadThroughput: 1250000,
  })
  if (!process.env.CACHE) await cdp.send('Network.setCacheDisabled', {cacheDisabled: true})
  cdp.on('Network.requestWillBeSent', e =>
    got.set(e.requestId, {url: new URL(e.request.url).pathname, from: Date.now(), size: 0}),
  )
  cdp.on('Network.dataReceived', e => {
    const g = got.get(e.requestId)
    if (g) g.size += e.encodedDataLength || e.dataLength
  })
  cdp.on('Network.loadingFinished', e => {
    const g = got.get(e.requestId)
    if (g) {
      g.to = Date.now()
      g.size = Math.max(g.size, e.encodedDataLength)
    }
  })
  await page.addInitScript(() => {
    window.stalls = []
    new PerformanceObserver(l => {
      for (const e of l.getEntries()) window.stalls.push([Math.round(e.startTime), Math.round(e.duration)])
    }).observe({type: 'longtask', buffered: true})
  })
  if (args.includes('--profile')) await blame.start(cdp)
  const start = Date.now()
  await page.goto(server.resolvedUrls!.local[0], {waitUntil: 'commit'})
  await page
    .waitForFunction(
      () =>
        document.querySelector('#play') &&
        !document.querySelector<HTMLButtonElement>('#play')!.disabled &&
        document.body.dataset.screen === 'menu',
      null,
      {timeout: LIMIT, polling: 50},
    )
    .catch(async (e: Error) => {
      console.log(
        '   NO MENU',
        JSON.stringify(
          await page.evaluate(() => [
            performance.getEntriesByType('mark').map(m => m.name + ' ' + (m.startTime / 1000).toFixed(1)),
            document.body.dataset.screen,
            document.querySelector('#percent')?.textContent,
            document.querySelector('#stage')?.textContent,
            document.visibilityState,
          ]),
        ),
        bad,
        '\n   still open:',
        [...got.values()]
          .filter(g => !g.to)
          .map(g => `${g.url} since ${((g.from - start) / 1000).toFixed(1)} s, ${g.size} bytes`)
          .join('; '),
      )
      await page.screenshot({path: '.cook-out/stuck.jpg', type: 'jpeg', quality: 80}).catch(() => {})
      throw e
    })
  const ready = Date.now()
  const slow = [...got.values()].filter(g => (g.to ?? ready) - g.from > 6000 && g.from < ready)
  if (slow.length)
    console.log(
      '   slow requests:',
      slow
        .map(
          g =>
            `${g.url} ${((g.from - start) / 1000).toFixed(1)} to ${g.to ? ((g.to - start) / 1000).toFixed(1) : '?'} s, ${g.size} bytes`,
        )
        .join('; '),
    )
  const before = [...got.values()].filter(g => g.from < ready),
    kind = (u: string) =>
      /\/assets\//.test(u)
        ? 'code'
        : /cook/.test(u)
          ? 'cook'
          : /\/(street|path|roach|pip|raiders|adventure)/.test(u)
            ? 'street'
            : 'kitchen',
    sum: Record<string, number> = {}
  for (const g of before) sum[kind(g.url)] = (sum[kind(g.url)] ?? 0) + g.size / 1e6
  const last = before.filter(g => g.to && g.to < ready).sort((a, b) => b.to! - a.to!)[0]
  console.log(
    `${outDir} ${name} at ${speed} Mbit: menu after ${((ready - start) / 1000).toFixed(1)} s, last file in after ${((last.to! - start) / 1000).toFixed(1)} s (${last.url}), MB before it: ${Object.entries(
      sum,
    )
      .map(([k, v]) => k + ' ' + v.toFixed(1))
      .join(', ')}`,
  )
  console.log(
    '   largest',
    before
      .sort((a, b) => b.size - a.size)
      .slice(0, 14)
      .map(g => `${g.url.replace(/^\/data\//, '')} ${(g.size / 1e6).toFixed(1)}`)
      .join(', '),
  )
  console.log(
    '   steps',
    (
      await page.evaluate(() =>
        performance
          .getEntriesByType('mark')
          .filter(m => /^boot: /.test(m.name))
          .map(m => m.name.slice(6) + ' ' + (m.startTime / 1000).toFixed(1)),
      )
    ).join(', '),
  )
  const stalls = await page.evaluate(() => window.stalls)
  console.log(
    '   longest stalls',
    stalls
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([t, d]) => `${d} ms at ${(t / 1000).toFixed(1)} s`)
      .join(', '),
    'errors',
    bad.length,
    bad[0] ?? '',
  )
  if (args.includes('--profile'))
    await blame.report(
      cdp,
      page,
      stalls.map(([t, d]) => [t + d, d]),
      8,
    )
  await context.close()
}
await browser.close()
await server.close()
process.exit(0)

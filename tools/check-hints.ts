import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium} from 'playwright-core'
import {letter} from '../adventure/travel.ts'
import {NOTES} from '../src/notes.ts'
import type {Browser} from 'playwright-core'

for (const z of [2.22, 1.94, 1.61, 1.33, 1.17, 1, 0.5, 0.22, 0, -0.61, -1.06, -1.68, -1.8])
  assert.equal(letter({x: 0, z}, false, false).length, 1, 'No automatic route directions')
const messages = ['WASD to crawl, mouse to look', 'Hold Shift to creep', 'Left thumb crawls, right thumb looks']
const note = NOTES.reduce((a, b) => (a.text.length > b.text.length ? a : b))
const server = await preview({
  build: {outDir: process.env.CHECK_OUT_DIR || 'dist'},
  preview: {host: '127.0.0.1', port: 0},
  logLevel: 'warn',
})
let browser: Browser | undefined
try {
  browser = await chromium.launch({
    ...(process.env.CHROME ? {executablePath: process.env.CHROME} : {}),
    args: ['--mute-audio', '--enable-automation'],
  })
  const cdp = await browser.newBrowserCDPSession()
  assert.ok((await cdp.send('Browser.getBrowserCommandLine')).arguments.includes('--mute-audio'))
  await cdp.detach()
  const url = server.resolvedUrls!.local[0]
  for (const [width, height, touch] of [
    [1728, 862, false],
    [1024, 768, false],
    [844, 390, false],
    [390, 844, true],
    [320, 568, true],
    [844, 390, true],
    [568, 320, true],
    [366, 229, true],
    [1024, 768, true],
  ] as const) {
    const ctx = await browser.newContext({
      viewport: {width, height},
      hasTouch: touch,
      isMobile: touch,
      deviceScaleFactor: 2,
    })
    const page = await ctx.newPage()
    await page.route(url, async route => {
      const response = await route.fetch()
      const body = (await response.text()).replace(
        /<script[^>]*>[^]*?<\/script>|<link[^>]+rel="(?:module)?preload"[^>]*>/g,
        '',
      )
      await route.fulfill({response, body})
    })
    await page.goto(url)
    const bounds = await page.evaluate(
      async ({messages, note, touch}) => {
        const $ = (s: string) => document.querySelector<HTMLElement>(s)!
        document.body.dataset.screen = 'play'
        document.body.className = 'world below'
        $('#cardTitle').textContent = note.title
        $('#cardFigure').textContent = note.figure
        $('#cardText').textContent = note.text
        $('#weave').hidden = false
        $('#weave strong').textContent = 'Cast silk'
        $('#signals').innerHTML = '<button>Q</button>'.repeat(4)
        $('#points').textContent = '1840'
        const hint = $('#hint')
        hint.textContent = messages[0]
        hint.classList.add('on')
        $('#card').classList.add('on')
        await document.fonts.ready
        await Promise.all(
          document
            .getAnimations()
            .filter(a => a.effect!.getTiming().iterations! < Infinity)
            .map(a => a.finish()),
        )
        const assert = (ok: boolean, msg: string) => {
          if (!ok) throw Error(innerWidth + 'x' + innerHeight + ' ' + msg)
        }
        assert(matchMedia('(pointer:coarse)').matches === touch, 'pointer')
        assert(devicePixelRatio === 2, 'DPR')
        const css = getComputedStyle(hint)
        assert(css.pointerEvents === 'none' && css.opacity === '1' && css.fontFamily.includes('Barlow'), 'hint style')
        let maxHeight = 0
        for (const text of messages) {
          hint.textContent = text
          const r = hint.getBoundingClientRect()
          assert(r.width > 0 && r.height > 0 && r.height <= 60, 'height ' + r.height)
          assert(r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, 'outside viewport')
          assert(Math.abs(r.left + r.width / 2 - innerWidth / 2) < 1, 'shifted horizontally')
          assert(r.bottom < innerHeight * 0.36 || r.top > innerHeight * 0.64, 'covers centre ' + r.top + '–' + r.bottom)
          for (const name of ['#card', '#stick', '#leap', '#weave', '#signals', '#eyes', '#score']) {
            const e = $(name),
              b = e.getBoundingClientRect()
            if (!b.width || !b.height || getComputedStyle(e).visibility === 'hidden') continue
            assert(
              b.left >= r.right || b.right <= r.left || b.top >= r.bottom || b.bottom <= r.top,
              name + ' under hint ' + text,
            )
          }
          maxHeight = Math.max(maxHeight, r.height)
        }
        return {maxHeight, top: hint.getBoundingClientRect().top}
      },
      {messages, note, touch},
    )
    console.log(width, height, touch ? 'touch' : 'mouse', bounds)
    await ctx.close()
  }
} finally {
  await browser?.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}

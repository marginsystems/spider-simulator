import {chromium} from 'playwright-core'
import type {Browser} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
type DrawCall = (this: WebGL2RenderingContext, ...numbers: number[]) => void

const server = await createServer({
  server: {port: 5274, host: '127.0.0.1', strictPort: true, hmr: false},
  logLevel: 'warn',
})
let browser: Browser | undefined
const errors: string[] = []
try {
  await server.listen()
  const url = server.resolvedUrls!.local[0] + '?test&phone=' + (process.env.DESKTOP ? '0' : '1')
  const gpu = process.platform === 'win32'
  browser = await chromium.launch(
    gpu
      ? {
          channel: 'chrome',
          headless: false,
          args: ['--mute-audio', '--enable-automation', '--enable-gpu', '--ignore-gpu-blocklist'],
        }
      : {
          args: [
            '--mute-audio',
            '--enable-automation',
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
            '--use-angle=swiftshader',
          ],
        },
  )
  const cdp = await browser.newBrowserCDPSession()
  assert((await cdp.send('Browser.getBrowserCommandLine')).arguments.includes('--mute-audio'))
  const page = await browser.newPage({
    viewport: process.env.DESKTOP ? {width: 1728, height: 862} : {width: 960, height: 540},
  })
  page.on('console', m => {
    if (m.type() === 'error' || /shader|could not|failed/i.test(m.text()))
      console.log(m.type(), m.text().slice(0, 2600))
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', e => {
    console.log('page error', e.stack)
    errors.push(e.message)
  })
  page.on('response', r => {
    if (r.status() >= 400) console.log(r.status(), r.url())
  })
  page.setDefaultTimeout(120000)
  if (gpu)
    assert.match(
      await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl2')!
        return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL) as string
      }),
      /NVIDIA/i,
    )
  await page.addInitScript(gpu => {
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'on')
    for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'] as const) {
      const draw: DrawCall = WebGL2RenderingContext.prototype[k]
      WebGL2RenderingContext.prototype[k] = function (...a: number[]) {
        if (gpu || window.paint) return draw.apply(this, a)
      }
    }
  }, gpu)
  await page.goto(url, {waitUntil: 'domcontentloaded'})
  await page.waitForFunction(() => window.journey && window.net?.status === 'online')
  await page.evaluate(() => window.journey.prepare())
  console.log('Ready on the table')
  await page.click('#play')
  await page.evaluate(() => {
    window.caught(window.player.pos.clone(), false, 0)
    window.caught(window.player.pos.clone(), false, 0)
    window.player.pos.set(0.44, 0.0052, -0.353)
    window.player.vel.set(0, 0, 0)
    window.player.forward.set(0, 0, -1)
    window.player.safe.copy(window.player.pos)
    window.cam.yaw = window.cam.hold = 0
    window.cam.pitch = 0.24
    window.cam.set = false
    window.cam.free = 2
    window.game.lesson = 0
    window.slow = []
    const root = window.spider.root.parent,
      primary = window.scene,
      eye = window.camera,
      life = window.net.run.life,
      actor = window.net.me
    window.metrics = {
      before: performance.getEntriesByType('resource').length,
      frames: 0,
      step: 0,
      lens: 0,
      elapsed: [],
      issues: 0,
      hint: 0,
      seen: [],
    }
    const prev = window.player.pos.clone(),
      last = window.camera.position.clone()
    let at = performance.now()
    const watch = () => {
      const m = window.metrics
      if (m.frames++ > 12) {
        m.step = Math.max(m.step, prev.distanceTo(window.player.pos))
        m.lens = Math.max(m.lens, last.distanceTo(window.camera.position))
        const gap = performance.now() - at
        if (gap > 80 || last.distanceTo(window.camera.position) > 0.034)
          window.slow.push([
            gap.toFixed(0),
            window.game.trail,
            window.player.pos.y.toFixed(3),
            window.player.pos.z.toFixed(3),
            last.distanceTo(window.camera.position).toFixed(4),
            window.lens.renderer.info.programs!.length,
          ])
        m.elapsed.push(gap)
        if (
          window.scene !== primary ||
          window.spider.root.parent !== root ||
          window.camera !== eye ||
          window.net.run.life !== life ||
          window.net.me !== actor ||
          window.game.screen !== 'play'
        )
          m.issues++
        if (window.game.trail && !m.seen.includes(window.game.trail)) m.seen.push(window.game.trail)
        m.hint = Math.max(m.hint, document.querySelector('#hint')!.getBoundingClientRect().height)
      }
      prev.copy(window.player.pos)
      last.copy(window.camera.position)
      at = performance.now()
      requestAnimationFrame(watch)
    }
    watch()
  })
  await page.waitForTimeout(1050)
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.player.pos.y < -0.32)
  await page.keyboard.up('w')
  await page.waitForTimeout(160)
  if (process.env.SHOTS) await page.screenshot({path: 'captures/live-towel.jpg', type: 'jpeg', quality: 94})
  const where = await page.evaluate(() => window.player.pos.toArray())
  await page.waitForTimeout(500)
  assert.deepEqual(await page.evaluate(() => window.player.pos.toArray()), where)
  await page.keyboard.down('s')
  await page.waitForFunction(y => window.player.pos.y > y + 0.05, where[1])
  await page.keyboard.up('s')
  console.log('stopped and reversed in motion', where)
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.game.trail === 'spoon' && window.player.pos.z < -0.817)
  if (process.env.SHOTS) await page.screenshot({path: 'captures/live-spoon.jpg', type: 'jpeg', quality: 93})
  await page.waitForFunction(() => window.game.trail === 'crack' && window.player.pos.z < -1.13)
  if (process.env.SHOTS) await page.screenshot({path: 'captures/live-split.jpg', type: 'jpeg', quality: 93})
  await page.waitForFunction(() => window.game.trail === 'pipes' && window.player.pos.z < -1.37)
  if (process.env.SHOTS) await page.screenshot({path: 'captures/live-pipes.jpg', type: 'jpeg', quality: 93})
  await page.waitForFunction(() => window.game.trail === 'garden')
  if (process.env.SHOTS) await page.screenshot({path: 'captures/live-garden.jpg', type: 'jpeg', quality: 93})
  await page.waitForFunction(() => window.game.trail === 'curb')
  await page.keyboard.up('w')
  const results = await page.evaluate(() => {
    const {elapsed, before, ...values} = window.metrics
    elapsed.sort((a, b) => a - b)
    return {
      ...values,
      slow: window.slow,
      dt: [0.5, 0.95, 0.99, 1].map(f => elapsed[Math.floor((elapsed.length - 1) * f)]),
      loads: performance
        .getEntriesByType('resource')
        .slice(before)
        .map(e => e.name)
        .filter(s => /street|path/.test(s)).length,
    }
  })
  console.log(JSON.stringify(results))
  assert.equal(results.issues, 0)
  assert.equal(results.loads, 0)
  assert(results.hint < 68)
  assert(results.step < 0.04)
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}

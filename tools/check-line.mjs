// Weave at the top of the alarm clock and ride the line in a private kitchen.
import {mkdir, writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {arcade} from './arcade.js'

const fast = process.env.LINE_FAST === '1', windows = process.platform === 'win32'
const server = await createServer({server: {host: '127.0.0.1', hmr: false}, logLevel: 'warn'})
const args = ['--mute-audio', '--enable-automation', '--ignore-gpu-blocklist', '--enable-gpu']
if (!windows && process.env.MERGESTORM_BOX === '1') args.push('--use-gl=angle', '--use-angle=gl-egl')
const errors = []
let browser
try {
  await server.listen()
  browser = await chromium.launch({args, ...(process.env.CHROME ? {executablePath: process.env.CHROME} : {}), ...(windows ? {headless: false, channel: 'chrome'} : {})})
  const cdp = await browser.newBrowserCDPSession()
  assert.ok((await cdp.send('Browser.getBrowserCommandLine')).arguments.includes('--mute-audio'))
  const page = await browser.newPage({viewport: {width: 540, height: 330}})
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  })
  console.log(renderer)
  if (windows && process.env.MERGESTORM_BOX === '1') assert.match(renderer, /NVIDIA/i)
  const url = server.resolvedUrls.local[0]
  await page.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort())
  // The arcade stand-in should own only the kitchen socket. Leave Vite's
  // development connection alone so it can use native event listeners.
  await page.addInitScript(`(() => {
    const Native = window.WebSocket
    ;(${arcade.toString()})([])
    const Mock = window.WebSocket
    window.WebSocket = class extends Native {
      constructor(url, ...args) {
        if (url === 'wss://table.test') return new Mock()
        super(url, ...args)
      }
    }
  })()`)
  await page.addInitScript(() => {
    localStorage.setItem('spider-skills-v1', JSON.stringify({xp: 45}))
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'off')
  })
  if (fast) await page.addInitScript(() => {
    for (const draw of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[draw] = () => {}
  })
  await page.goto(url + '?test=1&room=tea&phone=0', {waitUntil: 'commit'})
  await page.waitForFunction(() => window.game?.screen === 'menu' && window.net?.status === 'online', null, {timeout: 360000})
  await page.evaluate(() => {
    window.__manual = 1
    lens.adapt = () => {}
    const gl = WebGL2RenderingContext.prototype, originals = {}
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) originals[name] = gl[name]
    window.drawFrames = on => { for (const name in originals) gl[name] = on ? originals[name] : () => {} }
    const set = lens.renderer.setRenderTarget
    lens.renderer.setRenderTarget = function (target, ...args) {
      set.call(this, target, ...args)
      if (target?.samples > 0) {
        const g = this.getContext()
        window.aa = [target.width, target.height, g.getParameter(g.SAMPLES)]
      }
    }
    drawFrames(false)
    begin()
    for (let i = 0; i < 24; i++) tick(.05)
    player.pos.set(-.599876, .357681, -.210055)
    cam.yaw = -3 * Math.PI / 4; cam.pitch = .18; cam.free = 10; view.reset()
    for (let i = 0; i < 10; i++) tick(.016)
  })
  await page.setViewportSize({width: 1360, height: 850})
  await page.waitForFunction(() => lens.size()[0] === 1360)
  const step = frames => page.evaluate(n => { for (let i = 0; i < n; i++) tick(1 / 30) }, frames)
  const info = () => page.evaluate(() => ({
    pos: player.pos.toArray(), mode: player.mode, weave: player.weave, label: document.querySelector('#weave strong').textContent,
    knots: strand.path?.points.length, t: player.riding?.t, down: player.up.y, legs: player.riding?.blend
  }))
  await page.keyboard.press('KeyF')
  await step(1)
  console.log('Armed', await info())
  assert.ok((await info()).weave)
  await page.keyboard.down('Space')
  await step(18)
  await page.keyboard.up('Space')
  await page.evaluate(() => {
    for (let i = 0; i < 180; i++) { tick(1 / 30); if (player.mode === 'ground' && !player.charging) break }
    for (let i = 0; i < 5; i++) tick(1 / 30)
  })
  console.log('Tied', await info())
  assert.equal((await info()).label, 'Climb')
  await page.keyboard.press('KeyF')
  await page.evaluate(() => {
    for (let i = 0; i < 90; i++) { tick(1 / 30); if (player.riding?.t < .53) break }
  })
  console.log('Climbing', await info())
  assert.equal((await info()).legs, 1)
  if (!fast) {
    await mkdir('media/line', {recursive: true})
    for (const [name, offset] of [['climb', [.04, -.005, -.036]], ['clock', [.19, .022, -.055]], ['kitchen', [-.06, .022, .06]], ['table', [-.035, .066, .047]]]) {
      const png = await page.evaluate(delta => {
        const at = player.pos.clone(), eye = at.clone().add(new T.Vector3(...delta))
        const sunlit = !world.bvh.raycastFirst(new T.Ray(at, world.sunDir), T.DoubleSide)
        drawFrames(true)
        lens.forget()
        for (let i = 0; i < 3; i++) window.shot(eye.toArray(), at.toArray(), 36, eye.distanceTo(at), sunlit ? .9 : 1.42, .42)
        const image = lens.renderer.domElement.toDataURL('image/png')
        drawFrames(false)
        return image
      }, offset)
      await writeFile('media/line/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  console.log('Render samples', await page.evaluate(() => window.aa))
  await step(75)
  console.log('Back on the clock', await info())
  assert.ok((await info()).pos[1] > .34)
  if (fast) {
    await page.click('#weave')
    await step(12)
    assert.equal((await info()).mode, 'silk')
    await step(85)
    console.log('Back on the table', await info())
    assert.ok((await info()).pos[1] < .01)
  }
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  await browser?.close()
  await server.close()
}

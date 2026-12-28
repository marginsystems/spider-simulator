// Muted, isolated kitchen. Use SHELL_FAST=1 on CPU-only runners for the
// gameplay checks, otherwise capture the articulated plates in motion.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {arcade} from './arcade.js'

const fast = process.env.SHELL_FAST === '1', windows = process.platform === 'win32'
const server = await createServer({server: {host: '127.0.0.1', hmr: false}, logLevel: 'warn'})
const args = ['--mute-audio', '--enable-automation', '--ignore-gpu-blocklist', '--enable-gpu']
if (!windows && process.env.MERGESTORM_BOX === '1') args.push('--use-gl=angle', '--use-angle=gl-egl')
const errors = []
let browser
try {
  await server.listen()
  browser = await chromium.launch({args, ...(windows ? {headless: false, channel: 'chrome'} : {})})
  const cdp = await browser.newBrowserCDPSession()
  assert.ok((await cdp.send('Browser.getBrowserCommandLine')).arguments.includes('--mute-audio'))
  const page = await browser.newPage({viewport: {width: 1280, height: 720}})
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
  await page.addInitScript(skip => {
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'off')
    if (skip) for (const draw of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[draw] = () => {}
  }, fast)
  await page.goto(url + '?test=1&room=tea', {waitUntil: 'commit'})
  await page.waitForFunction(() => window.game?.screen === 'menu' && window.net?.status === 'online', null, {timeout: 120000})
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  await page.click('#play')
  await page.waitForFunction(() => net.supply.pos && cam.dawn >= 1)
  const shot = label => fast ? null : page.screenshot({path: 'media/shell/' + label + '.jpg', quality: 95})
  await shot('drop')
  await page.evaluate(() => {
    window.__manual = 1
    const spot = net.supply.pos
    player.pos.set(spot.x, player.pos.y, spot.z)
    player.forward.set(0, 0, -1); cam.yaw = 0; cam.free = 5; view.reset()
    tick(.01)
  })
  assert.ok(await page.evaluate(() => net.nerve.shield && document.querySelector('#nerve').classList.contains('armed')))
  for (let phase = 1; phase <= 5; phase++) {
    await page.evaluate(() => { for (let i = 0; i < 4; i++) tick(.05) })
    await shot('stage-' + phase)
  }
  assert.ok(await page.evaluate(() => scene.getObjectByName('Bionic shell').children.every(p => p.visible && p.scale.y === 1)))
  console.log('Picked up and deployed', await page.evaluate(() => net.nerve))
  const swat = () => page.evaluate(() => {
    window.__manual = 0
    player.pos.set(-.245, .0052, .40); game.walked = .1
    swatter.start(player.pos, 3)
  })
  await swat()
  await page.waitForFunction(() => !net.nerve.shield && swatter.phase === 'away')
  assert.deepEqual(await page.evaluate(() => [game.over, net.nerve.deaths, net.nerve.left]), [0, 0, 3])
  await page.waitForFunction(() => !scene.getObjectByName('Bionic shell').visible)
  await shot('spent')
  await swat()
  await page.waitForFunction(() => net.nerve.deaths === 1 && game.reason === 'swat')
  await page.waitForFunction(() => !game.over && net.run.life === 2)
  assert.deepEqual(await page.evaluate(() => [net.nerve.shield, net.nerve.deaths, document.querySelector('#kd').textContent]), [false, 1, '0/1'])
  console.log('Blocked one swat, lost the second and respawned without armour at 0/1')
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  await browser?.close()
  await server.close()
}

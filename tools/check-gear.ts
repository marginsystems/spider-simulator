// @ts-nocheck
import {mkdir, writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {arcade} from './arcade.ts'

const windows = process.platform === 'win32'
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
  const page = await browser.newPage({viewport: {width: 540, height: 330}})
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  })
  console.log(renderer)
  if (windows && process.env.MERGESTORM_BOX === '1') assert.match(renderer, /NVIDIA/i)
  const url = server.resolvedUrls.local[0]
  await page.route('**/*', r => (r.request().url().startsWith(url) ? r.continue() : r.abort()))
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
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'off')
  })
  await page.goto(url + '?test=1&room=tea', {waitUntil: 'commit'})
  await page.waitForFunction(() => window.game?.screen === 'menu' && window.net?.status === 'online', null, {
    timeout: 360000,
  })
  await page.evaluate(() => {
    window.__manual = 1
    lens.adapt = () => {}
    const gl = WebGL2RenderingContext.prototype,
      originals = {}
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'])
      originals[name] = gl[name]
    window.drawFrames = on => {
      for (const name in originals) gl[name] = on ? originals[name] : () => {}
    }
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
    for (let i = 0; i < 24; i++) tick(0.05)
    window.pick = key => {
      const site = net[key].pos
      player.pos.set(site.x, 0.0052, site.z)
      tick(0.01)
    }
    pick('supply')
    for (let i = 0; i < 23; i++) tick(0.05)
    window.locations = {}
    const ray = new T.Ray()
    for (let x = -0.24; x >= -0.34; x -= 0.012)
      for (let z = 0.34; z <= 0.45; z += 0.012) {
        ray.origin.set(x, 0.12, z)
        ray.direction.set(0, -1, 0)
        if (Math.abs(world.bvh.raycastFirst(ray, T.DoubleSide)?.point.y ?? 1) > 0.001) continue
        ray.origin.set(x, 0.007, z)
        ray.direction.copy(world.sunDir)
        const site = world.bvh.raycastFirst(ray, T.DoubleSide) ? 'shade' : 'sun'
        locations[site] ??= [x, 0.0052, z]
      }
  })
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  console.log('Ready', await page.evaluate(() => [locations, net.nerve, lens.quality()]))
  await mkdir('media/gear', {recursive: true})
  await page.setViewportSize({width: 1360, height: 850})
  await page.waitForFunction(() => lens.size()[0] === 1360 && lens.size()[1] === 850)
  for (const [label, site, angle, up, frames] of [
    ['shell', 'sun', -0.56, 0.026, 0],
    ['deploy', 'sun', -0.56, 0.026, 11],
    ['stride', 'sun', -0.56, 0.026, 16],
    ['shade', 'shade', 1.1, 0.023, 0],
  ]) {
    const {png, aa, nerve} = await page.evaluate(
      ({site, angle, up, frames, label}) => {
        lens.size()
        if (label === 'deploy') pick('legSupply')
        if (!locations[site]) throw new Error('No verified tabletop location for ' + site)
        player.pos.set(...locations[site])
        player.forward.set(0, 0, -1)
        cam.yaw = 0
        cam.free = 5
        view.reset()
        tick(0.01)
        for (let i = 0; i < frames; i++) tick(0.05)
        const at = player.pos.clone(),
          eye = at.clone().add(new T.Vector3(0.041 * Math.sin(angle), up, 0.041 * Math.cos(angle)))
        drawFrames(true)
        lens.forget()
        for (let i = 0; i < 4; i++)
          window.shot(eye.toArray(), at.toArray(), 33, eye.distanceTo(at), site === 'sun' ? 0.85 : 1.35, 0.55)
        const png = lens.renderer.domElement.toDataURL('image/png')
        drawFrames(false)
        return {png, aa: window.aa, nerve: net.nerve}
      },
      {site, angle, up, frames, label},
    )
    await writeFile('media/gear/' + label + '.png', Buffer.from(png.split(',')[1], 'base64'))
    console.log(label, aa, nerve)
    assert.ok(nerve.shield && nerve.bionic === (label !== 'shell'))
  }
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  await browser?.close()
  await server.close()
}

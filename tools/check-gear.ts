import {mkdir, writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {arcade} from './arcade.ts'
import type {DrawCall, DrawCalls} from './hooks.d.ts'
import type {Browser} from 'playwright-core'

type Shot = [label: string, site: 'sun' | 'shade', angle: number, up: number, frames: number]

const windows = process.platform === 'win32'
const server = await createServer({server: {host: '127.0.0.1', hmr: false}, logLevel: 'warn'})
const args = ['--mute-audio', '--enable-automation', '--ignore-gpu-blocklist', '--enable-gpu']
if (!windows && process.env.MERGESTORM_BOX === '1') args.push('--use-gl=angle', '--use-angle=gl-egl')
const errors: string[] = []
let browser: Browser | undefined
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
    const gl = document.createElement('canvas').getContext('webgl2')!
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL) as string
  })
  console.log(renderer)
  if (windows && process.env.MERGESTORM_BOX === '1') assert.match(renderer, /NVIDIA/i)
  const url = server.resolvedUrls!.local[0]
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
    window.lens.adapt = () => {}
    const gl: DrawCalls = WebGL2RenderingContext.prototype,
      originals: Partial<DrawCalls> = {}
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const)
      originals[name] = gl[name]
    window.drawFrames = on => {
      for (const name in originals) gl[name as DrawCall] = on ? originals[name as DrawCall]! : () => {}
    }
    const set = window.lens.renderer.setRenderTarget
    window.lens.renderer.setRenderTarget = function (target, ...args) {
      set.call(this, target, ...args)
      if (target && target.samples! > 0) {
        const g = this.getContext() as WebGL2RenderingContext
        window.aa = [target.width, target.height, g.getParameter(g.SAMPLES) as number]
      }
    }
    window.drawFrames(false)
    window.begin()
    for (let i = 0; i < 24; i++) window.tick(0.05)
    window.pick = key => {
      const site = window.net[key].pos!
      window.player.pos.set(site.x, 0.0052, site.z)
      window.tick(0.01)
    }
    window.pick('supply')
    for (let i = 0; i < 23; i++) window.tick(0.05)
    window.locations = {}
    const ray = new window.T.Ray()
    for (let x = -0.24; x >= -0.34; x -= 0.012)
      for (let z = 0.34; z <= 0.45; z += 0.012) {
        ray.origin.set(x, 0.12, z)
        ray.direction.set(0, -1, 0)
        if (Math.abs(window.world.bvh.raycastFirst(ray, window.T.DoubleSide)?.point.y ?? 1) > 0.001) continue
        ray.origin.set(x, 0.007, z)
        ray.direction.copy(window.world.sunDir)
        const site = window.world.bvh.raycastFirst(ray, window.T.DoubleSide) ? 'shade' : 'sun'
        window.locations[site] ??= [x, 0.0052, z]
      }
  })
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  console.log('Ready', await page.evaluate(() => [window.locations, window.net.nerve, window.lens.quality()]))
  await mkdir('media/gear', {recursive: true})
  await page.setViewportSize({width: 1360, height: 850})
  await page.waitForFunction(() => window.lens.size()[0] === 1360 && window.lens.size()[1] === 850)
  for (const [label, site, angle, up, frames] of [
    ['shell', 'sun', -0.56, 0.026, 0],
    ['deploy', 'sun', -0.56, 0.026, 11],
    ['stride', 'sun', -0.56, 0.026, 16],
    ['shade', 'shade', 1.1, 0.023, 0],
  ] as Shot[]) {
    const {png, aa, nerve} = await page.evaluate(
      ({site, angle, up, frames, label}) => {
        window.lens.size()
        if (label === 'deploy') window.pick('legSupply')
        if (!window.locations[site]) throw new Error('No verified tabletop location for ' + site)
        window.player.pos.set(...window.locations[site])
        window.player.forward.set(0, 0, -1)
        window.cam.yaw = 0
        window.cam.free = 5
        window.view.reset()
        window.tick(0.01)
        for (let i = 0; i < frames; i++) window.tick(0.05)
        const at = window.player.pos.clone(),
          eye = at.clone().add(new window.T.Vector3(0.041 * Math.sin(angle), up, 0.041 * Math.cos(angle)))
        window.drawFrames(true)
        window.lens.forget()
        for (let i = 0; i < 4; i++)
          window.shot(eye.toArray(), at.toArray(), 33, eye.distanceTo(at), site === 'sun' ? 0.85 : 1.35, 0.55)
        const png = window.lens.renderer.domElement.toDataURL('image/png')
        window.drawFrames(false)
        return {png, aa: window.aa, nerve: window.net.nerve}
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

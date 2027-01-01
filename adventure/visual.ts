import {chromium} from 'playwright-core'
import type {Browser} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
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
  page.setDefaultTimeout(240000)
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
    window.__manual = 1
    window.originScene = window.scene
    window.originCamera = window.camera
    window.parentSpider = window.spider.root.parent
    window.z0 = window.journey.path!.root.position.z
    window.netRequests = performance.getEntriesByType('resource').length
    const renderer = window.lens.renderer,
      original = renderer.render.bind(renderer)
    window.samples = new Set()
    renderer.render = (s, c) => {
      if (!window.paint) {
        s.updateMatrixWorld()
        c.updateMatrixWorld()
        return
      }
      if (s === window.scene) window.samples.add(renderer.getRenderTarget()?.samples)
      return original(s, c)
    }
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
    for (let i = 0; i < 18; i++) window.tick(0.033)
  })
  await mkdir('captures', {recursive: true})
  async function shot(name: string) {
    if (process.env.FRAMES && !process.env.FRAMES.split(',').includes(name)) return
    console.log('Drawing', name)
    const status = await page.evaluate(async () => {
      window.paint = true
      window.lens.forget()
      for (let i = 0; i < (navigator.platform.includes('Win') ? 4 : 1); i++) {
        await new Promise(requestAnimationFrame)
        window.tick(0.016)
      }
      window.paint = false
      const rect = document.querySelector('#hint')!.getBoundingClientRect()
      if (
        window.scene !== window.originScene ||
        window.camera !== window.originCamera ||
        window.spider.root.parent !== window.parentSpider ||
        window.journey.path!.scene !== window.scene ||
        window.journey.path!.camera !== window.camera
      )
        throw Error('World changed')
      if (window.net.street && document.querySelector('#hint.on')) throw Error('Unexpected navigation hint')
      if (rect.height > 92) throw Error('Oversized hint ' + rect.height)
      return [
        window.game.screen,
        window.net.me,
        window.player.pos.toArray(),
        window.journey.path!.stage,
        [...window.samples],
        window.journey.path!.reflection.samples,
        window.lens.renderer.info.render.triangles,
        rect.height,
      ]
    })
    console.log(JSON.stringify(status))
    await page.evaluate(() =>
      Promise.all(
        document
          .querySelector('#hint')!
          .getAnimations()
          .map(a => a.finished),
      ),
    )
    await page.screenshot({path: 'captures/' + name + '.jpg', type: 'jpeg', quality: 94})
  }
  await shot('breakfast')
  await page.keyboard.down('w')
  async function walk(name: string, z: number, y: number | null = null) {
    await page.evaluate(
      ([z, y]) => {
        for (let i = 0; i < 410; i++) {
          window.tick(0.033)
          if (y !== null ? window.player.pos.y < y : window.net.street && window.player.pos.z - window.z0 <= z) return
        }
        throw Error('Stopped at ' + window.player.pos.toArray() + ' ' + window.game.trail + ' trying ' + [z, y])
      },
      [z, y] as const,
    )
    await shot(name)
  }
  await walk('rim', 0, -0.008)
  await walk('towel', 0, -0.37)
  await page.keyboard.up('w')
  assert(
    await page.evaluate(() => {
      const p = window.player.pos.clone()
      for (let i = 0; i < 36; i++) window.tick(0.033)
      return window.player.pos.equals(p)
    }),
  )
  await page.keyboard.down('w')
  await walk('hem', 0, -0.704)
  for (const [name, z] of [
    ['floor', 2.24],
    ['spoon', 2.03],
    ['crack', 1.79],
    ['split', 1.684],
    ['pipes', 1.54],
    ['sling', 1.218],
    ['vent', 0.655],
    ['leaves', 0.39],
    ['curb', 0.006],
  ] as const)
    await walk(name, z)
  await page.keyboard.up('w')
  console.log(
    'Reached street',
    await page.evaluate(() => [
      window.net.me,
      window.net.run.life,
      window.game.caught,
      window.journey.path!.stage,
      performance
        .getEntriesByType('resource')
        .slice(window.netRequests)
        .map(e => e.name)
        .filter(n => /street|path/.test(n)).length,
    ]),
  )
  if (process.env.SIDES) {
    const views: [name: string, x: number, z: number, yaw: number, pitch: number][] = [
      ['hunt', 0.139, -0.039, -0.28, 0.33],
      ['bites', 0.211, -0.178, -0.15, 0.24],
      ['home', 0.138, -1.786, 0, 0.26],
      ['nest', 0.139, -1.82, 0, 0.38],
      ['maze', 0.393, -1.995, 0, 0.42],
      ['seep', -0.1, 1.421, 0.39, 0.52],
      ['copper', -0.116, 1.295, 0, 0.5],
      ['green', 0.144, 1.257, 0, 0.6],
      ['street', 0, 0.145, 0, 0.128],
      ['street-low', 0.055, 0.09, 0.04, 0.08],
      ['grate', 1.5, -0.22, -1.55, 0.56],
      ['stream', 0.075, 1.13, -1.38, 0.5],
      ['stones', 0.16, 1.04, -0.28, 0.52],
      ['bobbin', 0.021, 1.228, 0, 0.37],
      ['leg', -0.205, 1.982, 0.27, 0.22],
      ['shoe', -0.3, 3.3, Math.PI, 0.2],
      ['under', -0.128, 2.413, Math.PI, 0.1],
      ['table-leg', 0.316, 2.413, Math.PI, 0.3],
      ['rear', 0.143, 2.58, -2.46, 0.35],
      ['crumbs', -0.103, 2.135, 0.22, 0.35],
      ['behind', -0.079, 2.392, 0, 0.25],
      ['bowl', 0.02, 1.913, 0.2, 0.53],
      ['whole', -0.39, 3.72, 0.35, 0.23],
    ]
    for (const [name, x, z, yaw, pitch] of views) {
      await page.evaluate(
        ([x, z, yaw, pitch]) => {
          const ground = window.journey.path!.ground,
            origin = window.journey.path!.root.position
          const ray = new window.T.Ray(new window.T.Vector3(x, 0.18, z).add(origin), new window.T.Vector3(0, -1, 0))
          const at = ground.raycastFirst(ray, window.T.DoubleSide)!.point
          at.y += 0.0052
          window.player.relocate(ground, at, new window.T.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)))
          window.cam.yaw = yaw
          window.cam.pitch = pitch
          for (let j = 0; j < 35; j++) window.tick(0.021)
        },
        [x, z, yaw, pitch],
      )
      if (name === 'green') {
        await page.keyboard.down('w')
        await page.evaluate(() => {
          for (let i = 0; i < 12; i++) window.tick(0.023)
        })
        await page.keyboard.up('w')
      }
      await shot(name)
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}

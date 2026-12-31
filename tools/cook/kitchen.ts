// @ts-nocheck
import {existsSync, readdirSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
const quick = {
  name: 'quick',
  enforce: 'pre',
  transform(code, id) {
    if (!id.split('?')[0].endsWith('/src/main.ts')) return
    for (const [a, b] of [
      ['  await dawn.close()\n', ''],
      [
        '  if (TEST)\n    Object.assign(window, {\n      journey,\n      caught,\n      net,\n',
        '  if (TEST) for (let i = 0; i < 80; i++) dawn.step(.05, 1)\n  if (TEST)\n    Object.assign(window, {\n      journey,\n      caught,\n      net,\n',
      ],
    ]) {
      if (code.split(a).length !== 2) throw new Error('src/main.ts changed near: ' + a)
      code = code.replace(a, () => b)
    }
    return code
  },
}
const find = () => {
  if (process.env.CHROME) return process.env.CHROME
  for (const base of ['/cache/ms-playwright', process.env.PLAYWRIGHT_BROWSERS_PATH, 'C:/ms-playwright'].filter(
    p => p && existsSync(p),
  ))
    for (const d of readdirSync(base)
      .filter(n => /^chromium(_headless_shell)?-/.test(n))
      .sort())
      for (const f of [
        'chrome-linux64/chrome',
        'chrome-linux/chrome',
        'chrome-headless-shell-linux64/chrome-headless-shell',
        'chrome-linux/headless_shell',
        'chrome-win/chrome.exe',
      ])
        if (existsSync(`${base}/${d}/${f}`)) return `${base}/${d}/${f}`
}
export async function openKitchen({
  width = 640,
  height = 360,
  phone = false,
  query = '',
  dpr = 1,
  draw = true,
  sockets,
} = {}) {
  if (process.env.MERGESTORM_BOX !== '1' && process.platform === 'darwin')
    throw new Error('Run this on a Mergestorm machine')
  const server = await createServer({
    plugins: [quick],
    server: {port: 0, host: '127.0.0.1', watch: null, hmr: false},
    logLevel: 'error',
    optimizeDeps: {
      include: [
        'three',
        'three-mesh-bvh',
        'three/addons/loaders/GLTFLoader.js',
        'three/addons/loaders/KTX2Loader.js',
        'three/addons/libs/meshopt_decoder.module.js',
      ],
    },
  })
  let browser
  const close = async () => {
    try {
      await browser?.close()
    } finally {
      await server.close()
    }
  }
  try {
    await server.listen()
    const base = server.resolvedUrls.local[0],
      windows = process.platform === 'win32',
      path = find()
    browser = await chromium.launch({
      ...(path ? {executablePath: path} : {channel: 'chrome'}),
      headless: !windows,
      args: [
        '--mute-audio',
        '--autoplay-policy=user-gesture-required',
        ...(process.env.MERGESTORM_BOX === '1' && !windows
          ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist']
          : []),
      ],
    })
    const page = await (
        await browser.newContext({viewport: {width, height}, deviceScaleFactor: dpr, isMobile: phone, hasTouch: phone})
      ).newPage(),
      bad = []
    page.setDefaultTimeout(600000)
    page.on('pageerror', e => bad.push(e.message))
    page.on('console', m => {
      if (m.type() === 'error' || process.env.LOUD) {
        bad.push(m.text())
        if (process.env.LOUD) console.log('page:', m.text())
      }
    })
    await page.addInitScript(() => {
      window.__manual = 1
      try {
        localStorage.setItem('spider-taught', '1')
        localStorage.setItem('spider-tips', 'off')
      } catch {}
    })
    let open = false
    const early = []
    page.on('request', r => {
      if (!open && r.url().includes('/cook/')) early.push(r.url())
    })
    if (!draw)
      await page.addInitScript(() => {
        for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'])
          WebGL2RenderingContext.prototype[k] = () => {}
      })
    if (sockets) await page.routeWebSocket(...sockets)
    const t = Date.now()
    await page.goto(`${base}?test&phone=${phone ? 1 : 0}${query}`, {waitUntil: 'commit'})
    await page.waitForFunction(
      () => window.shot && window.swatter && window.lens && window.net?.status === 'online',
      null,
      {polling: 200},
    )
    open = true
    console.log(
      'the kitchen is open after',
      ((Date.now() - t) / 1000).toFixed(0),
      's on',
      await page.evaluate(() => {
        const g = lens.renderer.getContext(),
          e = g.getExtension('WEBGL_debug_renderer_info')
        return g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)
      }),
    )
    if (
      windows &&
      !/NVIDIA/.test(
        await page.evaluate(() => {
          const g = lens.renderer.getContext()
          return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
        }),
      )
    )
      throw new Error('The browser did not get the graphics card')
    await page.evaluate(() => {
      const under = Object.getPrototypeOf(swatter)
      window.own = 'phase' in under ? under : swatter
    })
    {
      console.log('files of the cook asked for before the menu:', early.length)
      const c = Date.now()
      console.log(
        'the cook',
        await page.evaluate(async () => {
          const t = performance.now()
          game.screen = 'play'
          while (!window.cook) {
            if (performance.now() - t > 200000) return 'never came'
            await new Promise(r => setTimeout(r, 100))
          }
          game.screen = 'menu'
          return await window.cook.ready.then(
            ok => (ok ? 'is there' : 'was sent away'),
            e => 'failed: ' + e.message + (e.stack ?? ''),
          )
        }),
        'after',
        ((Date.now() - c) / 1000).toFixed(0),
        's',
      )
    }
    process.once('uncaughtException', async e => {
      console.error(e)
      try {
        await close()
      } finally {
        process.exit(1)
      }
    })
    return {page, bad, base, close}
  } catch (e) {
    await close()
    throw e
  }
}

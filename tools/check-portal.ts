import {chromium} from 'playwright-core'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {PORTALS, portalOf} from './portal.ts'
import type {AddressInfo} from 'node:net'

const name = portalOf(process.argv[2]),
  {own = [], from} = PORTALS[name]
const server = await preview({
    preview: {port: 5210 + Object.keys(PORTALS).indexOf(name)},
    build: {outDir: 'dist-' + name},
    logLevel: 'warn',
  }),
  url = server.resolvedUrls!.local[0]
const site = createServer((q, r) => {
  r.setHeader('content-type', 'text/html')
  r.end(`<iframe src="${url}" allow="autoplay" style="width:1000px;height:600px;border:0"></iframe>`)
})
await new Promise<void>(r => site.listen(0, 'localhost', r))
const around = `http://localhost:${(site.address() as AddressInfo).port}/`
const browser = await chromium.launch({
  ...(process.env.CHROME ? {executablePath: process.env.CHROME} : {channel: 'chrome'}),
  args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const bad: string[] = [],
  away: string[] = [],
  step = (what: string) => console.log('ok  ' + what)
try {
  const page = await (await browser.newContext({viewport: {width: 1100, height: 700}})).newPage()
  page.on('pageerror', e => bad.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error' && !m.text().startsWith('Blocked autofocusing'))
      bad.push(m.text() + ' ' + m.location().url)
  })
  await page.addInitScript(() => {
    window.draws = 0
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const)
      WebGL2RenderingContext.prototype[k] = () => {
        window.draws++
      }
  })
  await page.route(
    u => !u.href.startsWith(url) && !u.href.startsWith(around) && /^https?:/.test(u.href),
    r => {
      const at = r.request().url()
      if (!own.includes(at)) {
        away.push(at)
        return r.abort()
      }
      void r.fulfill({
        contentType: 'text/javascript',
        body:
          name === 'crazygames'
            ? `window.said=[];window.CrazyGames={SDK:{init:async()=>{},environment:'local',game:{...Object.fromEntries(['loadingStart','loadingStop','gameplayStart','gameplayStop'].map(k=>[k,()=>said.push(k)])),settings:{muteAudio:false},addSettingsChangeListener:f=>{window.settle=f}}}}`
            : `window.said=[];window.y8={sdk:()=>({init:(c,ads)=>said.push(c.appId,ads.gameId)})};dispatchEvent(new Event('y8sdk.ready'))`,
      })
    },
  )
  await page.goto(around, {waitUntil: 'commit'})
  const game = (await (await page.waitForSelector('iframe')).contentFrame())!
  const at = (s: string) =>
      game.waitForFunction(s => document.body?.dataset.screen === s, s, {timeout: 60000, polling: 100}),
    shown = (q: string) =>
      game.evaluate(q => {
        const e = document.querySelector<HTMLElement>(q)
        return !!e && !e.hidden && getComputedStyle(e).display !== 'none'
      }, q)
  await at('menu')
  step('loads in a frame')
  await game.waitForFunction(() => document.querySelector('#company')!.textContent === 'Just you so far', null, {
    timeout: 20000,
  })
  assert.match((await game.textContent('#story'))!, /^Eight legs/)
  for (const q of ['#invite', '#privateRoom', '#support', '#guestSave']) assert.equal(await shown(q), false, q)
  assert.equal(await shown('#maker'), !!from)
  step('the menu offers nothing this site cannot do')
  if (name === 'crazygames') {
    await page.waitForTimeout(6000)
    await game.evaluate(() => {
      window.early = performance
        .getEntriesByType('resource')
        .reduce((sum, e) => sum + ((e as PerformanceResourceTiming).encodedBodySize || 0), 0)
    })
  }
  await game.click('#play')
  await at('play')
  await game.waitForFunction(
    () =>
      [...document.querySelectorAll('#rivals li')].filter(l => /bot$/.test(l.querySelector('small')!.textContent))
        .length >= 2,
    null,
    {timeout: 60000, polling: 200},
  )
  step('two bots hunt along')
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(1500)
  await page.keyboard.up('KeyW')
  await page.keyboard.press('KeyP')
  await at('pause')
  await game.waitForFunction(() => /^You and \d bots?$/.test(document.querySelector('#company')!.textContent), null, {
    timeout: 10000,
  })
  step('pauses, and says who is there')
  if (own.length) {
    const said = await game.evaluate(() => window.said)
    assert.deepEqual(
      said.slice(0, 4),
      name === 'crazygames'
        ? ['loadingStart', 'loadingStop', 'gameplayStart', 'gameplayStop']
        : [process.env.Y8_APP_ID, process.env.Y8_GAME_ID],
    )
    step('tells the site when somebody plays')
  }
  if (name === 'crazygames') {
    const pressed = () => game.getAttribute('#sound', 'aria-pressed'),
      press = () => game.evaluate(() => document.querySelector<HTMLButtonElement>('#sound')!.click()),
      mute = (yes: boolean) => game.evaluate(yes => window.settle({muteAudio: yes}), yes)
    await press()
    assert.equal(await pressed(), 'true')
    await mute(true)
    assert.equal(await pressed(), 'false')
    await press()
    assert.equal(await pressed(), 'false')
    await mute(false)
    assert.equal(await pressed(), 'true')
    step('is silent while the site is muted')
    const early = await game.evaluate(() => window.early)
    assert.ok(early > 10e6 && early < 50e6, `${early} bytes before the first round`)
    step(`${(early / 1e6).toFixed(1)} MB before the first round`)
    await game.waitForFunction(
      () => performance.getEntriesByType('resource').some(e => /pictures-3/.test(e.name)),
      null,
      {timeout: 20000},
    )
    step('the largest pictures come once a round has begun')
  }
  assert.deepEqual(away, [], 'asked another site')
  assert.deepEqual(bad, [])
  step('no errors, and nothing from anywhere else')
} catch (e) {
  for (const f of browser
    .contexts()
    .flatMap(c => c.pages())
    .flatMap(p => p.frames()))
    console.log(
      f.url(),
      await f
        .evaluate(() =>
          [
            document.body?.dataset.screen,
            document.querySelector('#stage')?.textContent,
            document.querySelector('#percent')?.textContent,
            window.draws,
          ].join(' | '),
        )
        .catch((e: Error) => e.message),
    )
  console.log({bad, away})
  throw e
} finally {
  await browser.close()
  site.close()
  await new Promise(r => server.httpServer.close(r))
}

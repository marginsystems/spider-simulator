// Opens the built game in a real browser, plays a little and fails on any error. Run `npm run build` first.
// Drawing is swapped for a counter: without a graphics card it would take minutes. Shaders are still built.
// CHROME=/path/to/chrome picks the browser, otherwise it is the installed Chrome.
import {chromium} from 'playwright-core'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server = await preview({preview: {port: 5197}, logLevel: 'warn'}), url = server.resolvedUrls.local[0]
const browser = await chromium.launch({...(process.env.CHROME ? {executablePath: process.env.CHROME} : {channel: 'chrome'}), args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']})
const bad = []
async function open(phone) {
  const page = await (await browser.newContext({viewport: {width: 844, height: 390}, isMobile: phone, hasTouch: phone})).newPage()
  page.on('pageerror', e => bad.push(e.message)); page.on('console', m => { if (m.type() === 'error') bad.push(m.text() + ' ' + m.location().url) })
  await page.addInitScript(() => {
    window.draws = 0; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => { window.draws++ }
  })
  return page
}
const at = (page, screen) => page.waitForFunction(s => document.body.dataset.screen === s, screen, {timeout: 120000, polling: 100})
const drawn = async page => { const n = await page.evaluate(() => window.draws); await page.waitForFunction(n => window.draws > n + 1000, n, {timeout: 30000, polling: 100}) }
const expected = what => { for (let i = bad.length; i--;) if (what.test(bad[i])) bad.splice(i, 1) } // errors a check caused itself
const step = name => console.log('ok  ' + name)
try {
  const page = await open(); let cut = 0
  // The sky is refused once on the way, as a bad connection would.
  await page.route('**/data/sky.webp', r => cut++ ? r.continue() : r.abort())
  await page.goto(url, {waitUntil: 'commit'}); await at(page, 'menu'); assert.equal(cut, 2); step('loads, and asks again for a file that failed')
  expected(/ERR_FAILED.*\/data\/sky\.webp$/)
  await drawn(page); step('draws the menu')
  await page.keyboard.press('Enter'); await at(page, 'play'); await page.keyboard.down('KeyW'); await drawn(page); await page.keyboard.up('KeyW'); step('starts a round and walks')
  await page.waitForFunction(() => document.pointerLockElement, null, {timeout: 10000}); await page.evaluate(() => document.exitPointerLock()); await at(page, 'pause'); await page.keyboard.press('Enter'); await at(page, 'play'); step('catches the mouse, and holds still when it gets away')
  await page.keyboard.down('Space'); await page.waitForFunction(() => document.querySelector('#lab').classList.contains('on') && /^\d+\.\d cm$/.test(document.querySelector('#gap').textContent) && document.querySelector('#reticle').style.getPropertyValue('--o') === '1' && document.querySelector('#prey').style.getPropertyValue('--o') === '1', null, {timeout: 30000}); step('shows the leap while it takes aim')
  await page.keyboard.up('Space'); await page.waitForFunction(() => document.querySelector('#labTitle').textContent === 'Landed', null, {timeout: 30000, polling: 30}); step('leaps and lands')
  await page.keyboard.down('Space'); await page.waitForFunction(() => document.querySelector('#leap.down'), null, {timeout: 10000})
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', {value: true, configurable: true}); document.dispatchEvent(new Event('visibilitychange')) }); await at(page, 'pause'); await page.waitForFunction(() => !document.querySelector('#leap.down'), null, {timeout: 5000}); await page.keyboard.up('Space'); step('holds still out of sight, and lets go')
  await page.evaluate(() => { const gl = document.querySelector('#world').getContext('webgl2'), x = gl.getExtension('WEBGL_lose_context'); x.loseContext(); setTimeout(() => x.restoreContext(), 300) })
  await page.waitForTimeout(1000); await drawn(page); step('draws again after a graphics reset')
  await page.close()
  // The kitchen is missing the first time.
  const unlucky = await open(); let missing = 1; await unlucky.route('**/data/world.glb', r => missing-- > 0 ? r.fulfill({status: 404}) : r.continue())
  await unlucky.goto(url, {waitUntil: 'commit'}); await unlucky.waitForFunction(() => document.querySelector('#label').textContent === 'Try again' && !document.querySelector('#play').disabled, null, {timeout: 60000})
  expected(/404.*\/data\/world\.glb/)
  await unlucky.click('#play'); await at(unlucky, 'menu'); step('tries again when the kitchen did not arrive'); await unlucky.close()
  const pocket = await open(true), asked = []; pocket.on('request', r => asked.push(new URL(r.url()).pathname))
  await pocket.goto(url, {waitUntil: 'commit'}); await at(pocket, 'menu'); await pocket.tap('#play'); await at(pocket, 'play'); await drawn(pocket)
  assert.ok(asked.includes('/data/phone/world.glb') && !asked.includes('/data/world.glb')); step('a phone plays, with the phone files alone')
  assert.deepEqual(bad, []); step('no errors')
} catch (e) { console.error(e, '\nErrors on the page:', bad); process.exitCode = 1 } finally { await browser.close(); await new Promise(r => server.httpServer.close(r)) }

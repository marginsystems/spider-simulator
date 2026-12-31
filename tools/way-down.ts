// @ts-nocheck
import {mkdirSync} from 'node:fs'
import {report, start} from './blame.ts'
import {openKitchen} from './cook/kitchen.ts'
const args = process.argv.slice(2),
  phone = args.includes('phone'),
  speed = Number(args.find(n => /^\d+$/.test(n)) ?? 30),
  climb = phone || args.includes('--climb'),
  name = phone ? 'phone' : 'desktop',
  OUT = '.cook-out/down'
mkdirSync(OUT, {recursive: true})
const {page, bad, close} = await openKitchen({
  width: phone ? 844 : 1280,
  height: phone ? 390 : 720,
  phone,
  dpr: phone ? 2 : 1,
})
const PROFILE = args.includes('--profile'),
  cdp = await page.context().newCDPSession(page)
if (PROFILE) await start(cdp)
await cdp.send('Network.enable')
await cdp.send('Network.emulateNetworkConditions', {
  offline: false,
  latency: 40,
  downloadThroughput: speed * 125000,
  uploadThroughput: 1250000,
})
const picture = n => page.screenshot({path: `${OUT}/${name}-${n}.jpg`, type: 'jpeg', quality: 86})
await page.evaluate(climb => {
  window.__manual = 0
  begin()
  window.gaps = []
  window.lines = []
  window.t0 = performance.now()
  let last = t0,
    said = ''
  const h = document.querySelector('#hint'),
    watch = t => {
      requestAnimationFrame(watch)
      const now = performance.now()
      if (now - last > 90) {
        const all = lens.renderer.info.programs,
          fresh = all.filter(p => p.id > (window.known ?? 0))
        if (fresh.length)
          (window.built ??= []).push([
            Math.round(now - t0),
            Math.round(now - last),
            fresh.length,
            fresh
              .slice(0, 5)
              .map(p => p.name + '/' + p.type + '/' + p.cacheKey.slice(-60))
              .join(' + '),
          ])
      }
      window.known = Math.max(0, ...lens.renderer.info.programs.map(p => p.id))
      if (now - last > 34) gaps.push([Math.round(now - t0), Math.round(now - last), document.body.dataset.screen])
      last = now
      const s = h.classList.contains('on') ? h.textContent : ''
      if (s !== said) {
        said = s
        lines.push([Math.round(now - t0), s])
      }
    }
  requestAnimationFrame(watch)
  if (climb) {
    player.pos.set(0.44, 0.0062, -0.36)
    player.vel.set(0, 0, 0)
    player.forward.set(0, 0, -1)
    cam.yaw = 0
    keys.add('KeyW')
  } else {
    const go = () => {
      keys.clear()
      keys.add(['KeyW', 'KeyA', 'KeyD'][Math.floor(Math.random() * 3)])
      setTimeout(go, 1400)
    }
    go()
    journey.prepare()
  }
}, climb)
const begun = Date.now()
let held = false,
  down = false,
  there = 0
while (Date.now() - begun < 75000) {
  await page.waitForTimeout(150)
  const s = await page.evaluate(() => ({
    ready: journey.ready,
    low: net.street,
    y: player.pos.y,
    on: document.querySelector('#hint').classList.contains('on'),
  }))
  if (climb && !held && !s.ready && s.on && s.y < -0.55) {
    held = true
    await page.waitForTimeout(400)
    await picture('waits')
  }
  if (s.ready && !there) {
    there = Date.now() - begun
    console.log(name, 'the way down is there after', (there / 1000).toFixed(1), 's at', speed, 'Mbit')
    if (!climb) {
      await page.waitForTimeout(4000)
      break
    }
  }
  if (s.low && !down) {
    down = true
    await picture('floor0')
    await page.waitForTimeout(1500)
    await picture('floor1')
    await page.waitForTimeout(1500)
    await picture('floor2')
    break
  }
}
const {gaps, lines, t0} = await page.evaluate(() => ({gaps, lines, t0}))
await picture('end')
if (PROFILE)
  await report(
    cdp,
    page,
    gaps.map(([end, long]) => [end + t0, long]),
  )
console.log(
  name,
  'hitches over 34 ms:',
  gaps.length,
  'over 80 ms:',
  gaps.filter(g => g[1] > 80).length,
  'the longest',
  gaps
    .sort((a, b) => b[1] - a[1])
    .slice(0, 16)
    .map(([t, d]) => `${d} ms at ${(t / 1000).toFixed(1)} s`)
    .join(', '),
)
console.log((await page.evaluate(() => window.built ?? [])).map(b => '  new programs ' + b.join(' ')).join('\n'))
console.log(
  name,
  'programs',
  JSON.stringify(
    await page.evaluate(() => {
      const n = {}
      for (const p of lens.renderer.info.programs) {
        const k = p.type + (/walker|footwear|crossing/.test(p.cacheKey) ? ' street' : '')
        n[k] = (n[k] ?? 0) + 1
      }
      return n
    }),
  ),
  'steps',
  JSON.stringify(
    await page.evaluate(() =>
      performance
        .getEntriesByType('mark')
        .filter(m => /^way/.test(m.name))
        .map(m => [m.name, Math.round(m.startTime - t0)]),
    ),
  ),
)
console.log(name, 'lines', JSON.stringify(lines).slice(0, 900))
console.log(name, 'reached the floor', down, 'errors', bad.length, JSON.stringify(bad.slice(0, 4)))
await close()
process.exit(0)

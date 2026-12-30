// What it is like while the way down loads behind the game, on a line of its own: how long it takes, every hitch,
// and what somebody sees who climbs down the towel before it is there. Muted. Mergestorm machines only, NVIDIA.
// node tools/way-down.mjs [desktop|phone] [megabits a second, 30] [--climb]    writes .cook-out/down/
import {mkdirSync} from 'node:fs'
import {openKitchen} from './cook/kitchen.mjs'
const args = process.argv.slice(2), phone = args.includes('phone'), speed = Number(args.find(n => /^\d+$/.test(n)) ?? 30), climb = phone || args.includes('--climb'), name = phone ? 'phone' : 'desktop', OUT = '.cook-out/down'; mkdirSync(OUT, {recursive: true})
const {page, bad, close} = await openKitchen({width: phone ? 844 : 1280, height: phone ? 390 : 720, phone, dpr: phone ? 2 : 1})
const PROFILE = args.includes('--profile'), cdp = await page.context().newCDPSession(page); if (PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', {interval: 1000}); await cdp.send('Profiler.start'); await page.evaluate(() => { window.syncing = function syncing() { const t = performance.now(); while (performance.now() - t < 30); return t }; window.sync0 = syncing() }) }
 await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', {offline: false, latency: 40, downloadThroughput: speed * 125000, uploadThroughput: 1250000})
const picture = n => page.screenshot({path: `${OUT}/${name}-${n}.jpg`, type: 'jpeg', quality: 86})
await page.evaluate(climb => {
  window.__manual = 0; begin(); window.gaps = []; window.lines = []; window.t0 = performance.now(); let last = t0, said = ''
  const h = document.querySelector('#hint'), watch = t => { requestAnimationFrame(watch); const now = performance.now(); if (now - last > 90) { const all = lens.renderer.info.programs, fresh = all.filter(p => p.id > (window.known ?? 0)); if (fresh.length) (window.built ??= []).push([Math.round(now - t0), Math.round(now - last), fresh.length, fresh.slice(0, 5).map(p => p.name + '/' + p.type + '/' + p.cacheKey.slice(-60)).join(' + ')]) } window.known = Math.max(0, ...lens.renderer.info.programs.map(p => p.id)); if (now - last > 34) gaps.push([Math.round(now - t0), Math.round(now - last), document.body.dataset.screen]); last = now; const s = h.classList.contains('on') ? h.textContent : ''; if (s !== said) { said = s; lines.push([Math.round(now - t0), s]) } }
  requestAnimationFrame(watch)
  if (climb) { player.pos.set(.44, .0062, -.36); player.vel.set(0, 0, 0); player.forward.set(0, 0, -1); cam.yaw = 0; keys.add('KeyW') } else { const go = () => { keys.clear(); keys.add(['KeyW', 'KeyA', 'KeyD'][Math.floor(Math.random() * 3)]); setTimeout(go, 1400) }; go(); journey.prepare() }
}, climb)
const start = Date.now(); let held = false, down = false, there = 0
while (Date.now() - start < 75000) {
  await page.waitForTimeout(150)
  const s = await page.evaluate(() => ({ready: journey.ready, low: net.street, y: player.pos.y, on: document.querySelector('#hint').classList.contains('on')}))
  if (climb && !held && !s.ready && s.on && s.y < -.55) { held = true; await page.waitForTimeout(400); await picture('waits') }
  if (s.ready && !there) { there = Date.now() - start; console.log(name, 'the way down is there after', (there / 1000).toFixed(1), 's at', speed, 'Mbit'); if (!climb) { await page.waitForTimeout(4000); break } }
  if (s.low && !down) { down = true; await picture('floor0'); await page.waitForTimeout(1500); await picture('floor1'); await page.waitForTimeout(1500); await picture('floor2'); break }
}
const {gaps, lines, sync0, t0} = await page.evaluate(() => ({gaps, lines, sync0: window.sync0, t0})); await picture('end')
if (PROFILE) {
  // Which of our own functions was at work during each of the longest hitches?
  const {profile} = await cdp.send('Profiler.stop'), nodes = new Map(profile.nodes.map(n => [n.id, n])), up = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id)
  let t = profile.startTime; const seen = profile.samples.map((id, i) => [t += profile.timeDeltas[i], id]), first = seen.find(([, id]) => nodes.get(id).callFrame.functionName === 'syncing')[0]
  for (const [end, long] of [...gaps].sort((a, b) => b[1] - a[1]).slice(0, 14)) {
    const to = first + (end + t0 - sync0) * 1000, own = new Map(), leaf = new Map()
    for (const [at, id] of seen) if (at > to - long * 1000 && at <= to) {
      const top = nodes.get(id).callFrame, l = top.functionName || '?'; leaf.set(l, (leaf.get(l) ?? 0) + 1); const names = []
      for (let n = id; n; n = up.get(n)) { const f = nodes.get(n).callFrame, u = f.url.split('?')[0].split('/').pop(); if (/^(?!three|chunk|GLTF|meshopt).*\.m?js$/.test(u) && !/node_modules|deps/.test(f.url) && f.functionName) names.push(f.functionName + '@' + u) }
      const k = names.slice(0, 3).join(' < ') || '(' + l + ')'; own.set(k, (own.get(k) ?? 0) + 1)
    }
    const list = m => [...m].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`).join('; '); console.log(`  ${long} ms at ${(end / 1000).toFixed(1)} s: ${list(own)} || ${list(leaf)}`)
  }
}
console.log(name, 'hitches over 34 ms:', gaps.length, 'over 80 ms:', gaps.filter(g => g[1] > 80).length, 'the longest', gaps.sort((a, b) => b[1] - a[1]).slice(0, 16).map(([t, d]) => `${d} ms at ${(t / 1000).toFixed(1)} s`).join(', '))
console.log((await page.evaluate(() => window.built ?? [])).map(b => '  new programs ' + b.join(' ')).join('\n')); console.log(name, 'programs', JSON.stringify(await page.evaluate(() => { const n = {}; for (const p of lens.renderer.info.programs) { const k = p.type + (/walker|footwear|crossing/.test(p.cacheKey) ? ' street' : ''); n[k] = (n[k] ?? 0) + 1 } return n })), 'steps', JSON.stringify(await page.evaluate(() => performance.getEntriesByType('mark').filter(m => /^way/.test(m.name)).map(m => [m.name, Math.round(m.startTime - t0)])))); console.log(name, 'lines', JSON.stringify(lines).slice(0, 900)); console.log(name, 'reached the floor', down, 'errors', bad.length, JSON.stringify(bad.slice(0, 4))); await close(); process.exit(0)

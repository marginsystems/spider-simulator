// What one frame costs on a phone, while somebody plays: script time by function at a phone's speed, draw calls and corners by
// thing and by pass, and the graphics card's time for each pass. Muted. Mergestorm machines only, NVIDIA.
// node tools/frame-cost.mjs [desktop|phone] [how many times slower than this machine, 6]
import {openKitchen} from './cook/kitchen.mjs'
const args = process.argv.slice(2), phone = !args.includes('desktop'), slow = Number(args.find(n => /^[\d.]+$/.test(n)) ?? 6), name = phone ? 'phone' : 'desktop'
const {page, bad, close} = await openKitchen({width: phone ? 844 : 1280, height: phone ? 390 : 720, phone, dpr: phone ? 3 : 1, query: process.env.QUERY ?? ''}), cdp = await page.context().newCDPSession(page)
await page.evaluate(() => {
  window.__manual = 0; begin(); player.pos.set(-.245, .0052, .335)
  const go = () => { keys.clear(); keys.add(['KeyW', 'KeyA', 'KeyD', 'KeyW'][Math.floor(Math.random() * 4)]); cam.yaw += .4; setTimeout(go, 1200) }; go()
})
await page.waitForTimeout(6000)
// MADE=1 draws the player's spider the way it is made, in 88 pieces, as it is on a desktop.
if (phone) { await page.waitForFunction(() => double(), null, {timeout: 120000}); if (process.env.MADE) await page.evaluate(() => { const d = double(); d.own(false); d.own = () => {} }) }
// What is drawn, by thing and by pass.
const drawn = await page.evaluate(async () => {
  const {renderer} = lens, real = renderer.renderBufferDirect, by = new Map(), pass = new Map(), {camera} = window; let frames = 0
  renderer.renderBufferDirect = function (eye, scene, geometry, material, object, group) {
    const at = geometry.index ?? geometry.attributes.position, range = Math.min(geometry.drawRange.count, at?.count ?? 0), n = (group ? Math.min(group.count, range) : range) * (object.isInstancedMesh ? object.count : geometry.isInstancedBufferGeometry ? Math.min(geometry.instanceCount, 1e6) : 1)
    let of = object, title = ''; for (; of; of = of.parent) if (of.name) { title = of.name + (title ? '/' + title : ''); if (title.split('/').length > 1) break } title ||= object.type + ' ' + (material.name || material.type) + ' ' + (at?.count ?? 0)
    const kind = eye.isOrthographicCamera ? eye.right === 1 && eye.top === 1 ? 'post' : 'shadow ' + eye.right.toFixed(2) : 'picture', k = kind + ' | ' + title, e = by.get(k) ?? {calls: 0, n: 0}; e.calls++; e.n += n; by.set(k, e); const p = pass.get(kind) ?? {calls: 0, n: 0}; p.calls++; p.n += n; pass.set(kind, p)
    return real.apply(this, arguments)
  }
  for (; frames < 120; frames++) await new Promise(requestAnimationFrame)
  renderer.renderBufferDirect = real; const out = m => [...m].map(([k, e]) => [k, e.calls / frames, e.n / 3000 / frames]).sort((a, b) => b[2] - a[2]); return {by: out(by).slice(0, 34), pass: out(pass), size: lens.size(), quality: lens.quality()}
})
console.log(name, process.env.MADE ? 'in 88 pieces' : '', 'size', drawn.size.join('x'), 'quality', drawn.quality); const row = ([k, c, n]) => `  ${c.toFixed(1).padStart(6)} calls ${n.toFixed(1).padStart(7)}k triangles  ${k}`; console.log(drawn.pass.map(row).join('\n')); console.log(drawn.by.map(row).join('\n'))
// The graphics card, pass by pass.
const card = await page.evaluate(async () => {
  const {renderer} = lens, g = renderer.getContext(), x = g.getExtension('EXT_disjoint_timer_query_webgl2'); if (!x) return null
  const sum = new Map(), open = [], set = renderer.setRenderTarget; let now = null, n = 0
  const end = () => { if (now) { g.endQuery(x.TIME_ELAPSED_EXT); now = null } }, start = k => { end(); const q = g.createQuery(); g.beginQuery(x.TIME_ELAPSED_EXT, q); now = q; open.push([k, q]) }
  renderer.setRenderTarget = function (t) { const r = set.apply(this, arguments); start(t ? `${t.width}x${t.height}${t.samples ? ' x' + t.samples : ''}${t.depthTexture ? ' depth' : ''}` : 'screen'); return r }
  for (; n < 90; n++) await new Promise(requestAnimationFrame)
  renderer.setRenderTarget = set; end(); await new Promise(r => setTimeout(r, 500))
  for (const [k, q] of open) { if (g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE)) sum.set(k, (sum.get(k) ?? 0) + g.getQueryParameter(q, g.QUERY_RESULT) / 1e6); g.deleteQuery(q) }
  return [...sum].map(([k, v]) => [k, v / n]).sort((a, b) => b[1] - a[1])
})
console.log('graphics card, ms a frame:', card?.map(([k, v]) => `${k}: ${v.toFixed(3)}`).join('; ') ?? 'cannot say')
// Script, slowed down to a phone.
await cdp.send('Emulation.setCPUThrottlingRate', {rate: slow}); await page.waitForTimeout(3000); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', {interval: 400}); await cdp.send('Profiler.start')
const pace = await page.evaluate(async () => { const all = []; let last = performance.now(); for (const until = last + 9000; last < until;) { await new Promise(requestAnimationFrame); const t = performance.now(); all.push(t - last); last = t } return all })
const {profile} = await cdp.send('Profiler.stop'); await cdp.send('Emulation.setCPUThrottlingRate', {rate: 1}); pace.sort((a, b) => a - b); const at = k => pace[Math.floor(pace.length * k)].toFixed(1), frames = pace.length
console.log(`script ${slow} times slower: ${(1000 / (pace.reduce((a, b) => a + b) / frames)).toFixed(0)} fps, frame half ${at(.5)} ms, 90% ${at(.9)} ms, 99% ${at(.99)} ms`)
const nodes = new Map(profile.nodes.map(n => [n.id, n])), up = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id)
const own = new Map(), whole = new Map(); profile.samples.forEach((id, i) => {
  const ms = profile.timeDeltas[i] / 1000, tag = f => `${f.functionName || '?'}@${f.url.split('?')[0].split('/').pop()}:${f.lineNumber + 1}`, top = tag(nodes.get(id).callFrame); own.set(top, (own.get(top) ?? 0) + ms); const seen = new Set()
  for (let n = id; n; n = up.get(n)) { const f = nodes.get(n).callFrame, k = tag(f); if (f.url && !seen.has(k)) { seen.add(k); whole.set(k, (whole.get(k) ?? 0) + ms) } }
})
const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `  ${(v / frames).toFixed(2).padStart(6)} ms  ${k}`).join('\n')
console.log('by itself, ms a frame\n' + top(own, 26)); console.log('with everything it calls\n' + top(whole, 48)); console.log('errors', JSON.stringify(bad.slice(0, 4))); await close(); process.exit(0)

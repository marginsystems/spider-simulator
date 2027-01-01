import {openKitchen} from './cook/kitchen.ts'
import type {
  BufferGeometry,
  Camera,
  InstancedBufferGeometry,
  InstancedMesh,
  Material,
  Object3D,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from 'three'

type CallFrame = {functionName: string; url: string; lineNumber: number}
type Group = {start: number; count: number} | null
type Eye = OrthographicCamera | (Camera & {isOrthographicCamera?: undefined})
type Shape = InstancedBufferGeometry | (BufferGeometry & {isInstancedBufferGeometry?: undefined})
type Drawn = InstancedMesh | (Object3D & {isInstancedMesh?: undefined})
type TimerQuery = {TIME_ELAPSED_EXT: number}
type Load = {calls: number; n: number}
type Row = [name: string, calls: number, triangles: number]
const args = process.argv.slice(2),
  phone = !args.includes('desktop'),
  slow = Number(args.find(n => /^[\d.]+$/.test(n)) ?? 6),
  name = phone ? 'phone' : 'desktop'
const {page, bad, close} = await openKitchen({
    width: phone ? 844 : 1280,
    height: phone ? 390 : 720,
    phone,
    dpr: phone ? 3 : 1,
    query: process.env.QUERY ?? '',
  }),
  cdp = await page.context().newCDPSession(page)
await page.evaluate(() => {
  window.__manual = 0
  window.begin()
  window.player.pos.set(-0.245, 0.0052, 0.335)
  const go = () => {
    window.keys.clear()
    window.keys.add(['KeyW', 'KeyA', 'KeyD', 'KeyW'][Math.floor(Math.random() * 4)])
    window.cam.yaw += 0.4
    setTimeout(go, 1200)
  }
  go()
})
await page.waitForTimeout(6000)
if (phone) {
  await page.waitForFunction(() => window.double(), null, {timeout: 120000})
  if (process.env.MADE)
    await page.evaluate(() => {
      const d = window.double()!
      d.own!(false)
      d.own = () => {}
    })
}
const drawn = await page.evaluate(async () => {
  const {renderer} = window.lens,
    real = renderer.renderBufferDirect,
    by = new Map<string, Load>(),
    pass = new Map<string, Load>()
  let frames = 0
  renderer.renderBufferDirect = function (
    this: WebGLRenderer,
    eye: Eye,
    scene: Scene,
    geometry: Shape,
    material: Material,
    object: Drawn,
    group: Group,
  ) {
    const at = geometry.index ?? geometry.attributes.position,
      range = Math.min(geometry.drawRange.count, at?.count ?? 0),
      n =
        (group ? Math.min(group.count, range) : range) *
        (object.isInstancedMesh
          ? object.count
          : geometry.isInstancedBufferGeometry
            ? Math.min(geometry.instanceCount, 1e6)
            : 1)
    let of: Object3D | null = object,
      title = ''
    for (; of; of = of.parent)
      if (of.name) {
        title = of.name + (title ? '/' + title : '')
        if (title.split('/').length > 1) break
      }
    title ||= object.type + ' ' + (material.name || material.type) + ' ' + (at?.count ?? 0)
    const kind = eye.isOrthographicCamera
        ? eye.right === 1 && eye.top === 1
          ? 'post'
          : 'shadow ' + eye.right.toFixed(2)
        : 'picture',
      k = kind + ' | ' + title,
      e = by.get(k) ?? {calls: 0, n: 0}
    e.calls++
    e.n += n
    by.set(k, e)
    const p = pass.get(kind) ?? {calls: 0, n: 0}
    p.calls++
    p.n += n
    pass.set(kind, p)
    return real.call(this, eye, scene, geometry, material, object, group)
  }
  for (; frames < 120; frames++) await new Promise(requestAnimationFrame)
  renderer.renderBufferDirect = real
  const out = (m: Map<string, Load>) =>
    [...m].map(([k, e]): Row => [k, e.calls / frames, e.n / 3000 / frames]).sort((a, b) => b[2] - a[2])
  return {by: out(by).slice(0, 34), pass: out(pass), size: window.lens.size(), quality: window.lens.quality()}
})
console.log(name, process.env.MADE ? 'in 88 pieces' : '', 'size', drawn.size.join('x'), 'quality', drawn.quality)
const row = ([k, c, n]: Row) => `  ${c.toFixed(1).padStart(6)} calls ${n.toFixed(1).padStart(7)}k triangles  ${k}`
console.log(drawn.pass.map(row).join('\n'))
console.log(drawn.by.map(row).join('\n'))
const card = await page.evaluate(async () => {
  const {renderer} = window.lens,
    g = renderer.getContext() as WebGL2RenderingContext,
    x = g.getExtension('EXT_disjoint_timer_query_webgl2') as TimerQuery | null
  if (!x) return null
  const sum = new Map<string, number>(),
    open: [name: string, query: WebGLQuery][] = [],
    set = renderer.setRenderTarget
  let now: WebGLQuery | null = null,
    n = 0
  const end = () => {
      if (now) {
        g.endQuery(x.TIME_ELAPSED_EXT)
        now = null
      }
    },
    start = (k: string) => {
      end()
      const q = g.createQuery()
      g.beginQuery(x.TIME_ELAPSED_EXT, q)
      now = q
      open.push([k, q])
    }
  renderer.setRenderTarget = function (t, ...more) {
    const r = set.call(this, t, ...more)
    start(t ? `${t.width}x${t.height}${t.samples ? ' x' + t.samples : ''}${t.depthTexture ? ' depth' : ''}` : 'screen')
    return r
  }
  for (; n < 90; n++) await new Promise(requestAnimationFrame)
  renderer.setRenderTarget = set
  end()
  await new Promise(r => setTimeout(r, 500))
  for (const [k, q] of open) {
    if (g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE))
      sum.set(k, (sum.get(k) ?? 0) + (g.getQueryParameter(q, g.QUERY_RESULT) as number) / 1e6)
    g.deleteQuery(q)
  }
  return [...sum].map(([k, v]): [name: string, ms: number] => [k, v / n]).sort((a, b) => b[1] - a[1])
})
console.log('graphics card, ms a frame:', card?.map(([k, v]) => `${k}: ${v.toFixed(3)}`).join('; ') ?? 'cannot say')
await cdp.send('Emulation.setCPUThrottlingRate', {rate: slow})
await page.waitForTimeout(3000)
await cdp.send('Profiler.enable')
await cdp.send('Profiler.setSamplingInterval', {interval: 400})
await cdp.send('Profiler.start')
const pace = await page.evaluate(async () => {
  const all = []
  let last = performance.now()
  for (const until = last + 9000; last < until;) {
    await new Promise(requestAnimationFrame)
    const t = performance.now()
    all.push(t - last)
    last = t
  }
  return all
})
const {profile} = await cdp.send('Profiler.stop')
await cdp.send('Emulation.setCPUThrottlingRate', {rate: 1})
pace.sort((a, b) => a - b)
const at = (k: number) => pace[Math.floor(pace.length * k)].toFixed(1),
  frames = pace.length
console.log(
  `script ${slow} times slower: ${(1000 / (pace.reduce((a, b) => a + b) / frames)).toFixed(0)} fps, frame half ${at(0.5)} ms, 90% ${at(0.9)} ms, 99% ${at(0.99)} ms`,
)
const nodes = new Map(profile.nodes.map(n => [n.id, n])),
  up = new Map<number, number>()
for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id)
const own = new Map<string, number>(),
  whole = new Map<string, number>()
profile.samples!.forEach((id, i) => {
  const ms = profile.timeDeltas![i] / 1000,
    tag = (f: CallFrame) => `${f.functionName || '?'}@${f.url.split('?')[0].split('/').pop()}:${f.lineNumber + 1}`,
    top = tag(nodes.get(id)!.callFrame)
  own.set(top, (own.get(top) ?? 0) + ms)
  const seen = new Set<string>()
  for (let n: number | undefined = id; n; n = up.get(n)) {
    const f = nodes.get(n)!.callFrame,
      k = tag(f)
    if (f.url && !seen.has(k)) {
      seen.add(k)
      whole.set(k, (whole.get(k) ?? 0) + ms)
    }
  }
})
const top = (m: Map<string, number>, n: number) =>
  [...m]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, v]) => `  ${(v / frames).toFixed(2).padStart(6)} ms  ${k}`)
    .join('\n')
console.log('by itself, ms a frame\n' + top(own, 26))
console.log('with everything it calls\n' + top(whole, 48))
console.log('errors', JSON.stringify(bad.slice(0, 4)))
await close()
process.exit(0)

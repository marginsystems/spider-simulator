import type {CDPSession, Page} from 'playwright-core'

export type Stall = [end: number, long: number]

export async function start(cdp: CDPSession) {
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.setSamplingInterval', {interval: 1000})
  await cdp.send('Profiler.start')
}
export async function report(cdp: CDPSession, page: Page, waits: Stall[], most = 14) {
  const mark = await page.evaluate(() => {
    window.syncing = function syncing() {
      const t = performance.now()
      while (performance.now() - t < 30);
      return t
    }
    return window.syncing()
  })
  const {profile} = await cdp.send('Profiler.stop'),
    nodes = new Map(profile.nodes.map(n => [n.id, n])),
    up = new Map<number, number>()
  for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id)
  let t = profile.startTime
  const seen = profile.samples!.map((id, i): [at: number, id: number] => [(t += profile.timeDeltas![i]), id]),
    found = seen.find(([, id]) => nodes.get(id)!.callFrame.functionName === 'syncing')
  if (!found) return console.log('  the profile holds nothing to set its clock by')
  const first = found[0]
  for (const [end, long] of [...waits].sort((a, b) => b[1] - a[1]).slice(0, most)) {
    const to = first + (end - mark) * 1000,
      own = new Map<string, number>(),
      leaf = new Map<string, number>()
    for (const [at, id] of seen)
      if (at > to - long * 1000 && at <= to) {
        const top = nodes.get(id)!.callFrame,
          l = top.functionName || '?'
        leaf.set(l, (leaf.get(l) ?? 0) + 1)
        const names: string[] = []
        for (let n: number | undefined = id; n; n = up.get(n)) {
          const f = nodes.get(n)!.callFrame,
            u = f.url.split('?')[0].split('/').pop()!
          if (/^(?!three|chunk|GLTF|meshopt).*\.m?js$/.test(u) && !/node_modules|deps/.test(f.url) && f.functionName)
            names.push(f.functionName + '@' + u.replace(/-[\w-]{8}\.js$/, ''))
        }
        const k = [...names.slice(0, 2), ...names.slice(2).slice(-4)].join(' < ') || '(' + l + ')'
        own.set(k, (own.get(k) ?? 0) + 1)
      }
    const list = (m: Map<string, number>) =>
      [...m]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([k, v]) => `${k} ${v}`)
        .join('; ')
    console.log(`  ${long} ms until ${(end / 1000).toFixed(1)} s: ${list(own)} || ${list(leaf)}`)
  }
}

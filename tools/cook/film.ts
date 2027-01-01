import {mkdirSync, writeFileSync} from 'node:fs'
import {openKitchen} from './kitchen.ts'
import type {Object3D} from 'three'
import type {createCook} from '../../src/cook/index.ts'
import type {Triple} from '../../src/light.ts'
import type {Phase} from '../../src/swatter.ts'

type Spot = [x: number, z: number]
type Shot = [from: Triple, to: Triple, fov: number, focus: number, aperture: number]
type Still = [at: Spot, yaw: number, phase: Phase, t: number, ...Shot]
type Take = [at: Spot, yaw: number, speed: number, before: number, after: number, ...Shot]
type Stepping = typeof window & {step(): number}
type CookPart = {createCook: typeof createCook}
interface Descent {
  url: string
  low: boolean
  going: boolean
  phase: Phase
  seen: boolean
}
interface Held {
  geometries: number
  textures: number
  programs: number
  children: number
  drawn: boolean
}
interface Cost {
  frame: number
  script: number
  calls: number
  triangles: number
}

const [what, ...rest] = process.argv.slice(2),
  phone = rest.includes('--phone'),
  names = rest.filter(n => !n.startsWith('--'))
mkdirSync('.cook-out/film', {recursive: true})
export const STILLS: Record<string, Still> = {
  room: [[0, 0.1], 0, 'away', 6, [-0.55, 0.5, -0.75], [0.05, 0.28, 0.75], 62, 1.6, 0.35],
  mood: [[0.1, 0], 0, 'away', 2, [-0.3, 0.03, 0.16], [0.02, 0.3, 0.93], 78, 0.75, 0.4],
  hover: [[-0.1, 0.05], 0.2, 'hover', 0.8, [-0.3, 0.05, 0.06], [0.0, 0.33, 0.9], 74, 0.7, 0.4],
  lock: [[-0.1, 0.05], 0.2, 'lock', 0.3, [-0.3, 0.05, 0.06], [0.0, 0.33, 0.9], 74, 0.7, 0.4],
  stay: [[-0.1, 0.05], 0.2, 'stay', 0.1, [-0.3, 0.05, 0.06], [0.0, 0.33, 0.9], 74, 0.7, 0.4],
  far: [[0.5, -0.46], -0.45, 'stay', 0.1, [0.95, 0.55, -0.55], [0.25, 0.2, 0.45], 60, 1, 0.3],
  left: [[-0.84, -0.3], 0.45, 'stay', 0.1, [-0.2, 0.5, -0.75], [-0.5, 0.2, 0.4], 60, 1, 0.3],
  fist: [[0.1, 0.0], 0.1, 'lock', 0.35, [-0.02, 0.33, 0.33], [0.16, 0.36, 0.6], 38, 0.33, 0.25],
  sleeve: [[0.1, 0.0], 0.1, 'lock', 0.35, [0.42, 0.62, 0.42], [0.12, 0.62, 0.82], 40, 0.5, 0.25],
  face: [[0.1, 0.0], 0.1, 'hover', 0.9, [-0.05, 0.75, 0.28], [0.0, 0.88, 0.85], 34, 0.6, 0.25],
  slipper: [[0, 0.1], 0, 'away', 6, [-0.35, -0.7, 0.25], [0.02, -0.6, 0.86], 46, 0.65, 0.3],
  back: [[0, 0.1], 0, 'lock', 0.3, [-0.9, 0.45, 1.9], [0.1, 0.0, 0.7], 60, 1.4, 0.1],
}
if (
  rest.includes('--without') &&
  (what === 'cost' || what === 'dispose' || rest.includes('--cost') || names.includes('down'))
)
  throw new Error(
    '--without is for stills and for the clips table, room, floor, play and play2: the rest is about the cook',
  )
const {page, bad, close} = await openKitchen({
  width: what === 'dispose' ? 192 : phone ? 780 : 1280,
  height: what === 'dispose' ? 108 : phone ? 360 : 720,
  phone,
})
if (rest.includes('--without'))
  await page.evaluate(() => {
    window.cook!.dispose()
    window.cook = null
  })
await page.evaluate(() => {
  const quiet = {lock() {}, swing() {}, hit() {}}
  window.go = (dt, p, draw = true) => {
    window.own.update(dt, p, window.still, true, quiet)
    if (draw) window.cook?.update(dt)
    else window.cook?.view!.actor.update(dt)
  }
  window.still = new window.T.Vector3()
  window.toss = Math.random
  window.set = ([x, z], yaw, phase, t) => {
    const p = new window.T.Vector3(x, 0.004, z)
    window.own.reset()
    Math.random = () => 0.5
    for (let i = 0; i < 60; i++) window.go(1 / 60, p, false)
    if (phase === 'away') {
      for (let i = 0; i < t * 60; i++) window.go(1 / 60, p, false)
    } else {
      window.own.start(p, 1.2)
      window.own.yaw = yaw
      for (let i = 0; i < 400 && !(window.swatter.phase === phase && window.swatter.t >= t); i++)
        window.go(1 / 60, p, false)
    }
    if (window.cook) window.cook.view!.shown = 1
    window.go(0, p)
    return {
      phase: window.swatter.phase,
      t: window.swatter.t,
      gap: window.cook?.view?.actor.gap,
      info: {...window.lens.renderer.info.render},
    }
  }
  window.snap = () => window.lens.renderer.domElement.toDataURL('image/jpeg', 0.92)
})
const save = (name: string, url: string) =>
  writeFileSync(`.cook-out/film/${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'))
if (what === 'stills')
  for (const [n, [at, yaw, phase, t, p, l, fov, focus, ap]] of Object.entries(STILLS)) {
    if (names.length && !names.includes(n)) continue
    const s = Date.now()
    const got = await page.evaluate(
      ([at, yaw, phase, t, p, l, fov, focus, ap]) => {
        const now = window.set(at, yaw, phase, t)
        for (let i = 0; i < 3; i++) window.shot(p, l, fov, focus, undefined, ap)
        return {now, url: window.snap()}
      },
      [at, yaw, phase, t, p, l, fov, focus, ap] as const,
    )
    save(n + (phone ? '-phone' : ''), got.url)
    console.log(n, JSON.stringify(got.now), ((Date.now() - s) / 1000).toFixed(1), 's')
  }
export const CLIPS: Record<string, Take[]> = {
  table: [[[-0.1, 0.05], 0.15, 1.2, 1.4, 1.2, [-0.22, 0.17, -0.16], [0.03, 0.42, 0.9], 74, 0.9, 0.3]],
  room: [
    [[0.05, 0], 0.1, 1.2, 0.5, 0.7, [-0.85, 0.62, -0.72], [0.05, 0.16, 0.6], 58, 1.5, 0.25],
    [[-0.84, -0.46], 0.45, 1.3, 0.3, 0.7, [-0.85, 0.62, -0.72], [0.05, 0.16, 0.6], 58, 1.5, 0.25],
    [[0.84, -0.46], -0.45, 1.3, 0.3, 1.2, [-0.85, 0.62, -0.72], [0.05, 0.16, 0.6], 58, 1.5, 0.25],
  ],
  floor: [[[0.3, 0.1], 0.1, 1.2, 0.3, 1.2, [-0.42, -0.7, 0.2], [0.12, -0.52, 0.85], 56, 0.8, 0.3]],
}
const fps = 24,
  frames = (name: string, urls: string[]) => {
    mkdirSync(`.cook-out/film/${name}`, {recursive: true})
    urls.forEach((url, n) =>
      writeFileSync(
        `.cook-out/film/${name}/${String(n).padStart(4, '0')}.jpg`,
        Buffer.from(url.split(',')[1], 'base64'),
      ),
    )
  }
if (what === 'clip')
  for (const name of names) {
    const s = Date.now(),
      urls: string[] = []
    let worst = 0,
      blows = 0
    if (name.startsWith('play')) {
      await page.evaluate(
        ([yaw, pitch]) => {
          window.begin()
          for (let i = 0; i < 2; i++) window.caught(window.player.pos.clone(), false, 0)
          window.game.lesson = 0
          window.aimed = [yaw, pitch]
          ;(window as Stepping).step = () => {
            const t = performance.now(),
              dt = Math.min(0.1, (t - (window.before ?? t - 16)) / 1000)
            window.before = t
            if (window.game.screen === 'play') [window.cam.yaw, window.cam.pitch] = window.aimed
            window.tick(dt)
            return dt
          }
        },
        name === 'play' ? ([Math.PI + 0.15, 0.02] as const) : ([Math.PI - 0.5, 0.24] as const),
      )
      const came = await page.evaluate(async () => {
        const t = performance.now()
        while (window.own.phase === 'away') {
          if (performance.now() - t > 90000) return false
          ;(window as Stepping).step()
          await new Promise(r => setTimeout(r, 15))
        }
        return ((performance.now() - t) / 1000).toFixed(1)
      })
      if (!came) throw new Error('no strike came')
      let over = 0,
        long = 0
      while (over < 1.2 && long < 9) {
        const at = await page.evaluate(() => {
          window.keys[window.own.phase === 'lock' ? 'add' : 'delete']('KeyD')
          const dt = (window as Stepping).step()
          return {dt, phase: window.own.phase, gap: window.cook?.view?.actor.gap, url: window.snap()}
        })
        urls.push(at.url)
        long += at.dt
        if (at.phase === 'away') over += at.dt
        if (at.phase === 'slam' || at.phase === 'stay') {
          worst = Math.max(worst, at.gap ?? 0)
          blows++
        }
      }
      console.log(
        name,
        'a strike came after',
        came,
        's, filmed at',
        (urls.length / long).toFixed(1),
        'pictures a second, hand off the handle by',
        (worst * 1000).toFixed(2),
        'mm over',
        blows,
        'pictures of the blow',
      )
      writeFileSync(`.cook-out/film/${name}${phone ? '-phone' : ''}.fps`, (urls.length / long).toFixed(2))
    } else if (name === 'down') {
      await page.evaluate(() => {
        window.begin()
        window.caught(window.player.pos.clone(), false, 0)
        window.caught(window.player.pos.clone(), false, 0)
        window.player.pos.set(0.44, 0.0052, -0.353)
        window.player.safe.copy(window.player.pos)
        window.player.vel.set(0, 0, 0)
        window.player.forward.set(0, 0, -1)
        window.cam.yaw = window.cam.hold = 0
        window.cam.pitch = 0.24
        window.cam.set = false
        window.cam.free = 2
        window.game.lesson = 0
        for (let i = 0; i < 18; i++) window.tick(1 / 30)
        window.own.start(window.player.pos, 1)
        for (let i = 0; i < 8; i++) window.tick(1 / 30)
        window.keys.add('KeyW')
      })
      const at: Descent[] = []
      let low = false
      await page.evaluate(() => window.journey.prepare())
      for (let i = 0; i < 420 && !low; i++) {
        const now = await page.evaluate(fps => {
          window.tick(1 / fps)
          return {
            url: window.snap(),
            low: window.net.street,
            going: window.journey.descending,
            phase: window.own.phase,
            seen: window.own.g.visible,
          }
        }, fps)
        if (now.going && at.length < 1) {
          at.push(now)
          console.log('on the towel the swatter is', now.phase, now.seen ? 'and still there' : 'and gone')
        }
        if (i % 2 === 0) urls.push(now.url)
        low = now.low
      }
      if (!low) throw new Error('never reached the floor')
      const near = await page.evaluate(() => {
        const f = window.cook!.shoes.filter(s => s.halfLength > 0.1)[0],
          from = new window.T.Vector3(f.x - Math.sin(f.yaw) * 0.34, 0.0052 - 0.76, f.z - Math.cos(f.yaw) * 0.34),
          to = new window.T.Vector3(f.x - from.x, 0, f.z - from.z).normalize()
        window.player.relocate(window.journey.path!.ground, from, to)
        window.cam.yaw = Math.atan2(-to.x, -to.z)
        window.cam.pitch = 0.3
        return window.cook!.shoes.map(s => [s.x, s.z].map(v => +v.toFixed(3)))
      })
      console.log('slippers and legs at', JSON.stringify(near))
      for (let i = 0; i < 72; i++)
        urls.push(
          await page.evaluate(fps => {
            window.tick(1 / fps)
            return window.snap()
          }, fps),
        )
      console.log(
        'stopped in front of them',
        JSON.stringify(
          await page.evaluate(() => {
            const f = window.cook!.shoes.filter(s => s.halfLength > 0.1)[0],
              x = window.player.pos.x - f.x,
              z = window.player.pos.z - f.z,
              c = Math.cos(f.yaw),
              s = Math.sin(f.yaw)
            return {
              across: +Math.abs(x * c - z * s).toFixed(4),
              along: +Math.abs(x * s + z * c).toFixed(4),
              halfWidth: f.halfWidth,
              halfLength: f.halfLength,
              kitchen: window.world.scene.visible,
              breathing: window.cook!.view!.actor.clock,
            }
          }),
        ),
      )
      await page.evaluate(() => {
        window.keys.delete('KeyW')
        const o = window.journey.path!.root.position
        window.player.relocate(
          window.journey.path!.ground,
          new window.T.Vector3(0, 0.0052, 0.1).add(o),
          new window.T.Vector3(0, 0, -1),
        )
        window.cam.yaw = 0
        for (let i = 0; i < 30; i++) window.tick(1 / 30)
      })
      for (let i = 0; i < 24; i++)
        urls.push(
          await page.evaluate(fps => {
            window.tick(1 / fps)
            return window.snap()
          }, fps),
        )
      console.log(
        'on the street',
        JSON.stringify(
          await page.evaluate(() => {
            let o: Object3D | null = window.cook!.view!.group,
              there = true
            while (o) {
              there &&= o.visible
              o = o.parent
            }
            return {kitchen: window.world.scene.visible, cook: there}
          }),
        ),
      )
    } else
      for (const [at, yaw, speed, before, after, p, l, fov, focus, ap] of CLIPS[name]) {
        if (!urls.length)
          await page.evaluate(() => {
            window.own.reset()
            for (let i = 0; i < 90; i++) window.go(1 / 60, new window.T.Vector3(), false)
            if (window.cook) window.cook.view!.shown = 1
          })
        for (let t = -before, gone = 0; gone < after; t += 1 / fps) {
          const now = await page.evaluate(
            ([at, yaw, speed, fps, start, p, l, fov, focus, ap]) => {
              const goal = new window.T.Vector3(at[0], 0.004, at[1])
              if (start) {
                window.own.start(goal, speed)
                window.own.yaw = yaw
              }
              window.go(1 / fps, goal)
              window.shot(p, l, fov, focus, undefined, ap)
              return {phase: window.swatter.phase, url: window.snap()}
            },
            [at, yaw, speed, fps, t < 0 && t + 1 / fps >= 0, p, l, fov, focus, ap] as const,
          )
          urls.push(now.url)
          if (t >= 0 && now.phase === 'away') gone += 1 / fps
        }
      }
    frames(name + (phone ? '-phone' : ''), urls)
    console.log(name, urls.length, 'frames in', ((Date.now() - s) / 1000).toFixed(0), 's')
  }
if (what === 'dispose')
  console.log(
    'dispose',
    JSON.stringify(
      await page.evaluate(async () => {
        const {createCook} = (await import('/src/cook/index.ts' as string)) as CookPart,
          look = () => window.shot([-0.85, 0.62, -0.72], [0.05, 0.16, 0.6], 58, 1.5),
          count = () => ({
            ...window.lens.renderer.info.memory,
            programs: window.lens.renderer.info.programs!.length,
            children: window.scene.children.length,
            drawn: window.swatter.g.children.every(o => o.visible),
          }),
          out: [when: string, what: boolean | Held][] = []
        window.go(1 / 60, new window.T.Vector3())
        look()
        out.push(['with', count()])
        window.cook!.dispose()
        look()
        out.push(['without', count()])
        for (let i = 0; i < 2; i++) {
          const c = createCook({
            scene: window.scene,
            room: window.world.scene,
            renderer: window.lens.renderer,
            swatter: window.own,
          })
          out.push(['ready', await c.ready])
          c.update(1 / 60)
          look()
          out.push(['again', count()])
          c.dispose()
          look()
          out.push(['gone', count()])
        }
        const c = createCook({
          scene: window.scene,
          room: window.world.scene,
          renderer: window.lens.renderer,
          swatter: window.own,
        })
        await new Promise(r => setTimeout(r, 400))
        c.dispose()
        out.push(['stopped while loading', await c.ready])
        look()
        out.push(['gone', count()])
        return out
      }),
    ).replaceAll('],[', '],\n  ['),
  )
if (what === 'cost' || rest.includes('--cost'))
  console.log(
    'cost',
    JSON.stringify(
      await page.evaluate(async () => {
        window.begin()
        const gl = window.lens.renderer.getContext(),
          px = new Uint8Array(4),
          v = window.cook!.view!,
          out: Record<string, Cost> = {}
        window.cam.yaw = Math.PI
        window.cam.pitch = 0.02
        for (const [name, on] of [
          ['warm', 1],
          ['with', 1],
          ['without', 0],
          ['with again', 1],
          ['without again', 0],
        ] as const) {
          v.group.visible = !!on
          const update = window.cook!.update
          if (!on) window.cook!.update = () => {}
          const times: number[] = [],
            work: number[] = []
          for (let i = 0; i < 90; i++) {
            const t = performance.now()
            window.cam.yaw = Math.PI
            window.tick(1 / 60)
            work.push(performance.now() - t)
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
            times.push(performance.now() - t)
          }
          window.cook!.update = update
          const mid = (a: number[]) => +a.sort((p, q) => p - q)[a.length >> 1].toFixed(2)
          out[name] = {
            frame: mid(times),
            script: mid(work),
            calls: window.lens.renderer.info.render.calls,
            triangles: window.lens.renderer.info.render.triangles,
          }
        }
        v.group.visible = true
        return out
      }),
    ),
  )
console.log('errors:', bad.length ? bad.slice(0, 6) : 'none')
await close()

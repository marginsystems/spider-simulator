// @ts-nocheck
import {mkdirSync, writeFileSync} from 'node:fs'
import {openKitchen} from './kitchen.ts'
const [what, ...rest] = process.argv.slice(2),
  phone = rest.includes('--phone'),
  names = rest.filter(n => !n.startsWith('--'))
mkdirSync('.cook-out/film', {recursive: true})
export const STILLS = {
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
    cook.dispose()
    window.cook = null
  })
await page.evaluate(() => {
  const quiet = {lock() {}, swing() {}, hit() {}}
  window.go = (dt, p, draw = true) => {
    own.update(dt, p, still, true, quiet)
    if (draw) window.cook?.update(dt)
    else window.cook?.view.actor.update(dt)
  }
  window.still = new T.Vector3()
  window.toss = Math.random
  window.set = ([x, z], yaw, phase, t) => {
    const p = new T.Vector3(x, 0.004, z)
    own.reset()
    Math.random = () => 0.5
    for (let i = 0; i < 60; i++) go(1 / 60, p, false)
    if (phase === 'away') {
      for (let i = 0; i < t * 60; i++) go(1 / 60, p, false)
    } else {
      own.start(p, 1.2)
      own.yaw = yaw
      for (let i = 0; i < 400 && !(swatter.phase === phase && swatter.t >= t); i++) go(1 / 60, p, false)
    }
    if (window.cook) cook.view.shown = 1
    go(0, p)
    return {phase: swatter.phase, t: swatter.t, gap: window.cook?.view?.actor.gap, info: {...lens.renderer.info.render}}
  }
  window.snap = () => lens.renderer.domElement.toDataURL('image/jpeg', 0.92)
})
const save = (name, url) => writeFileSync(`.cook-out/film/${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'))
if (what === 'stills')
  for (const [n, [at, yaw, phase, t, p, l, fov, focus, ap]] of Object.entries(STILLS)) {
    if (names.length && !names.includes(n)) continue
    const s = Date.now()
    const got = await page.evaluate(
      ([at, yaw, phase, t, p, l, fov, focus, ap]) => {
        const now = set(at, yaw, phase, t)
        for (let i = 0; i < 3; i++) shot(p, l, fov, focus, undefined, ap)
        return {now, url: snap()}
      },
      [at, yaw, phase, t, p, l, fov, focus, ap],
    )
    save(n + (phone ? '-phone' : ''), got.url)
    console.log(n, JSON.stringify(got.now), ((Date.now() - s) / 1000).toFixed(1), 's')
  }
export const CLIPS = {
  table: [[[-0.1, 0.05], 0.15, 1.2, 1.4, 1.2, [-0.22, 0.17, -0.16], [0.03, 0.42, 0.9], 74, 0.9, 0.3]],
  room: [
    [[0.05, 0], 0.1, 1.2, 0.5, 0.7, [-0.85, 0.62, -0.72], [0.05, 0.16, 0.6], 58, 1.5, 0.25],
    [[-0.84, -0.46], 0.45, 1.3, 0.3, 0.7, [-0.85, 0.62, -0.72], [0.05, 0.16, 0.6], 58, 1.5, 0.25],
    [[0.84, -0.46], -0.45, 1.3, 0.3, 1.2, [-0.85, 0.62, -0.72], [0.05, 0.16, 0.6], 58, 1.5, 0.25],
  ],
  floor: [[[0.3, 0.1], 0.1, 1.2, 0.3, 1.2, [-0.42, -0.7, 0.2], [0.12, -0.52, 0.85], 56, 0.8, 0.3]],
}
const fps = 24,
  frames = (name, urls) => {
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
      urls = []
    let worst = 0,
      blows = 0
    if (name.startsWith('play')) {
      await page.evaluate(
        ([yaw, pitch]) => {
          begin()
          for (let i = 0; i < 2; i++) caught(player.pos.clone(), false, 0)
          game.lesson = 0
          window.aimed = [yaw, pitch]
          window.step = () => {
            const t = performance.now(),
              dt = Math.min(0.1, (t - (window.before ?? t - 16)) / 1000)
            window.before = t
            if (game.screen === 'play') [cam.yaw, cam.pitch] = aimed
            tick(dt)
            return dt
          }
        },
        name === 'play' ? [Math.PI + 0.15, 0.02] : [Math.PI - 0.5, 0.24],
      )
      const came = await page.evaluate(async () => {
        const t = performance.now()
        while (own.phase === 'away') {
          if (performance.now() - t > 90000) return false
          step()
          await new Promise(r => setTimeout(r, 15))
        }
        return ((performance.now() - t) / 1000).toFixed(1)
      })
      if (!came) throw new Error('no strike came')
      let over = 0,
        long = 0
      while (over < 1.2 && long < 9) {
        const at = await page.evaluate(() => {
          keys[own.phase === 'lock' ? 'add' : 'delete']('KeyD')
          const dt = step()
          return {dt, phase: own.phase, gap: cook?.view?.actor.gap, url: snap()}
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
        begin()
        caught(player.pos.clone(), false, 0)
        caught(player.pos.clone(), false, 0)
        player.pos.set(0.44, 0.0052, -0.353)
        player.safe.copy(player.pos)
        player.vel.set(0, 0, 0)
        player.forward.set(0, 0, -1)
        cam.yaw = cam.hold = 0
        cam.pitch = 0.24
        cam.set = false
        cam.free = 2
        game.lesson = 0
        for (let i = 0; i < 18; i++) tick(1 / 30)
        own.start(player.pos, 1)
        for (let i = 0; i < 8; i++) tick(1 / 30)
        keys.add('KeyW')
      })
      const at = []
      let low = false
      await page.evaluate(() => journey.prepare())
      for (let i = 0; i < 420 && !low; i++) {
        const now = await page.evaluate(fps => {
          tick(1 / fps)
          return {url: snap(), low: net.street, going: journey.descending, phase: own.phase, seen: own.g.visible}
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
        const f = cook.shoes.filter(s => s.halfLength > 0.1)[0],
          from = new T.Vector3(f.x - Math.sin(f.yaw) * 0.34, 0.0052 - 0.76, f.z - Math.cos(f.yaw) * 0.34),
          to = new T.Vector3(f.x - from.x, 0, f.z - from.z).normalize()
        player.relocate(journey.path.ground, from, to)
        cam.yaw = Math.atan2(-to.x, -to.z)
        cam.pitch = 0.3
        return cook.shoes.map(s => [s.x, s.z].map(v => +v.toFixed(3)))
      })
      console.log('slippers and legs at', JSON.stringify(near))
      for (let i = 0; i < 72; i++)
        urls.push(
          await page.evaluate(fps => {
            tick(1 / fps)
            return snap()
          }, fps),
        )
      console.log(
        'stopped in front of them',
        JSON.stringify(
          await page.evaluate(() => {
            const f = cook.shoes.filter(s => s.halfLength > 0.1)[0],
              x = player.pos.x - f.x,
              z = player.pos.z - f.z,
              c = Math.cos(f.yaw),
              s = Math.sin(f.yaw)
            return {
              across: +Math.abs(x * c - z * s).toFixed(4),
              along: +Math.abs(x * s + z * c).toFixed(4),
              halfWidth: f.halfWidth,
              halfLength: f.halfLength,
              kitchen: world.scene.visible,
              breathing: cook.view.actor.clock,
            }
          }),
        ),
      )
      await page.evaluate(() => {
        keys.delete('KeyW')
        const o = journey.path.root.position
        player.relocate(journey.path.ground, new T.Vector3(0, 0.0052, 0.1).add(o), new T.Vector3(0, 0, -1))
        cam.yaw = 0
        for (let i = 0; i < 30; i++) tick(1 / 30)
      })
      for (let i = 0; i < 24; i++)
        urls.push(
          await page.evaluate(fps => {
            tick(1 / fps)
            return snap()
          }, fps),
        )
      console.log(
        'on the street',
        JSON.stringify(
          await page.evaluate(() => {
            let o = cook.view.group,
              there = true
            while (o) {
              there &&= o.visible
              o = o.parent
            }
            return {kitchen: world.scene.visible, cook: there}
          }),
        ),
      )
    } else
      for (const [at, yaw, speed, before, after, p, l, fov, focus, ap] of CLIPS[name]) {
        if (!urls.length)
          await page.evaluate(() => {
            own.reset()
            for (let i = 0; i < 90; i++) go(1 / 60, new T.Vector3(), false)
            if (window.cook) cook.view.shown = 1
          })
        for (let t = -before, gone = 0; gone < after; t += 1 / fps) {
          const now = await page.evaluate(
            ([at, yaw, speed, fps, start, p, l, fov, focus, ap]) => {
              const goal = new T.Vector3(at[0], 0.004, at[1])
              if (start) {
                own.start(goal, speed)
                own.yaw = yaw
              }
              go(1 / fps, goal)
              shot(p, l, fov, focus, undefined, ap)
              return {phase: swatter.phase, url: snap()}
            },
            [at, yaw, speed, fps, t < 0 && t + 1 / fps >= 0, p, l, fov, focus, ap],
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
        const {createCook} = await import('/src/cook/index.ts'),
          look = () => shot([-0.85, 0.62, -0.72], [0.05, 0.16, 0.6], 58, 1.5),
          count = () => ({
            ...lens.renderer.info.memory,
            programs: lens.renderer.info.programs.length,
            children: scene.children.length,
            drawn: swatter.g.children.every(o => o.visible),
          }),
          out = []
        go(1 / 60, new T.Vector3())
        look()
        out.push(['with', count()])
        cook.dispose()
        look()
        out.push(['without', count()])
        for (let i = 0; i < 2; i++) {
          const c = createCook({scene, room: world.scene, renderer: lens.renderer, swatter: own})
          out.push(['ready', await c.ready])
          c.update(1 / 60)
          look()
          out.push(['again', count()])
          c.dispose()
          look()
          out.push(['gone', count()])
        }
        const c = createCook({scene, room: world.scene, renderer: lens.renderer, swatter: own})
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
        begin()
        const gl = lens.renderer.getContext(),
          px = new Uint8Array(4),
          v = cook.view,
          out = {}
        cam.yaw = Math.PI
        cam.pitch = 0.02
        for (const [name, on] of [
          ['warm', 1],
          ['with', 1],
          ['without', 0],
          ['with again', 1],
          ['without again', 0],
        ]) {
          v.group.visible = !!on
          const update = cook.update
          if (!on) cook.update = () => {}
          const times = [],
            work = []
          for (let i = 0; i < 90; i++) {
            const t = performance.now()
            cam.yaw = Math.PI
            tick(1 / 60)
            work.push(performance.now() - t)
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
            times.push(performance.now() - t)
          }
          cook.update = update
          const mid = a => +a.sort((p, q) => p - q)[a.length >> 1].toFixed(2)
          out[name] = {
            frame: mid(times),
            script: mid(work),
            calls: lens.renderer.info.render.calls,
            triangles: lens.renderer.info.render.triangles,
          }
        }
        v.group.visible = true
        return out
      }),
    ),
  )
console.log('errors:', bad.length ? bad.slice(0, 6) : 'none')
await close()

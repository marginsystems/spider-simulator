// Weave at the top of the alarm clock, then drive the spider about on the line with real keys in a private kitchen:
// climb, stop, turn back, leap off, catch it in the air, and stay on until it gives way.
// CHROME=/path/to/chrome picks the browser. LINE_FAST=1 draws nothing.
import {mkdir, writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {arcade} from './arcade.js'

const fast = process.env.LINE_FAST === '1', windows = process.platform === 'win32'
const server = await createServer({server: {host: '127.0.0.1', hmr: false}, logLevel: 'warn'})
const args = ['--mute-audio', '--enable-automation', '--ignore-gpu-blocklist', '--enable-gpu']
if (!windows && process.env.MERGESTORM_BOX === '1') args.push('--use-gl=angle', '--use-angle=gl-egl')
const errors = []
let browser
try {
  await server.listen()
  browser = await chromium.launch({args, ...(process.env.CHROME ? {executablePath: process.env.CHROME} : {}), ...(windows ? {headless: false, channel: 'chrome'} : {})})
  const cdp = await browser.newBrowserCDPSession()
  assert.ok((await cdp.send('Browser.getBrowserCommandLine')).arguments.includes('--mute-audio'))
  const page = await browser.newPage({viewport: {width: 540, height: 330}})
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  })
  console.log(renderer)
  if (windows && process.env.MERGESTORM_BOX === '1') assert.match(renderer, /NVIDIA/i)
  const url = server.resolvedUrls.local[0]
  await page.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort())
  // The arcade stand-in should own only the kitchen socket. Leave Vite's
  // development connection alone so it can use native event listeners.
  await page.addInitScript(`(() => {
    const Native = window.WebSocket
    ;(${arcade.toString()})([])
    const Mock = window.WebSocket
    window.WebSocket = class extends Native {
      constructor(url, ...args) {
        if (url === 'wss://table.test') return new Mock()
        super(url, ...args)
      }
    }
  })()`)
  await page.addInitScript(() => {
    localStorage.setItem('spider-skills-v1', JSON.stringify({xp: 45}))
    localStorage.setItem('spider-taught', '1')
    localStorage.setItem('spider-tips', 'off')
  })
  if (fast) await page.addInitScript(() => {
    for (const draw of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[draw] = () => {}
  })
  await page.goto(url + '?test=1&room=tea&phone=0', {waitUntil: 'commit'})
  await page.waitForFunction(() => window.game?.screen === 'menu' && window.net?.status === 'online', null, {timeout: 360000})
  await page.evaluate(() => {
    window.__manual = 1
    lens.adapt = () => {}
    swatter.start = () => {}
    // The line lives in wall time. Here a second is sixty frames, however slowly this machine draws them.
    let time = performance.now()
    performance.now = () => time
    const gl = WebGL2RenderingContext.prototype, originals = {}, hz = 60
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) originals[name] = gl[name]
    window.drawFrames = on => { for (const name in originals) gl[name] = on ? originals[name] : () => {} }
    const set = lens.renderer.setRenderTarget
    lens.renderer.setRenderTarget = function (target, ...args) {
      set.call(this, target, ...args)
      if (target?.samples > 0) {
        const g = this.getContext()
        window.aa = [target.width, target.height, g.getParameter(g.SAMPLES)]
      }
    }
    drawFrames(false)
    // Every frame on the silk: how many claws hold, and how far a claw that holds has slid along it.
    const was = [], tip = new T.Vector3()
    window.watch = null
    const look = () => {
      const r = player.riding
      if (!r || r.push || !watch) { was.length = 0; return } // in the push of a leap the legs straighten and let go
      let holds = 0
      spider.legs.forEach((leg, i) => {
        const f = spider.gait.feet[i], held = f.on && f.k >= 1
        if (held) {
          leg.bones[2].updateWorldMatrix(true, false)
          tip.set(0, leg.bone[2], 0).applyMatrix4(leg.bones[2].matrixWorld)
          const at = r.line.near(tip, tip).a
          holds++
          if (was[i] !== undefined && !f.slides) watch.slip = Math.max(watch.slip, Math.abs(at - was[i]))
          was[i] = at
        } else was[i] = undefined
      })
      watch.frames++; watch.claws += holds; watch.least = Math.min(watch.least, holds)
    }
    window.step = n => { for (let i = 0; i < n; i++) { time += 1000 / hz; tick(1 / hz); look() } }
    window.until = (test, most) => { for (let i = 0; i < most; i++) { if (test()) return i; step(1) } throw Error('Never happened: ' + test) }
    begin()
    step(75)
    player.pos.set(-.599876, .357681, -.210055)
    cam.yaw = -3 * Math.PI / 4; cam.pitch = .18; cam.free = 99; view.reset()
    step(12)
  })
  await page.setViewportSize({width: 1360, height: 850})
  await page.waitForFunction(() => lens.size()[0] === 1360)
  const step = frames => page.evaluate(n => window.step(n), frames)
  const until = (test, most = 400) => page.evaluate(([test, most]) => window.until(eval(test), most), [test.toString(), most])
  const info = () => page.evaluate(() => ({
    pos: player.pos.toArray(), mode: player.mode, weave: player.weave, label: document.querySelector('#weave strong').textContent,
    left: document.querySelector('#weave small').textContent, at: player.riding?.at, speed: player.riding?.v, hang: player.riding?.hang, claws: player.riding ? spider.gait.holds : 0
  }))
  const say = async name => { const i = await info(); console.log(name.padEnd(26), i.mode.padEnd(7), i.label.padEnd(9), i.left.padEnd(4), i.at === undefined ? '' : `${(i.at * 1000).toFixed(0)} mm along, ${i.claws} claws`); return i }
  const {down, up, press} = {down: k => page.keyboard.down(k), up: k => page.keyboard.up(k), press: k => page.keyboard.press(k)}
  const seconds = i => parseInt(i.left)
  const shoot = async (name, offset) => {
    if (fast) return
    await mkdir('media/line', {recursive: true})
    const png = await page.evaluate(delta => {
      const at = player.pos.clone(), eye = at.clone().add(new T.Vector3(...delta))
      const sunlit = !world.bvh.raycastFirst(new T.Ray(at, world.sunDir), T.DoubleSide)
      drawFrames(true)
      lens.forget()
      for (let i = 0; i < 3; i++) window.shot(eye.toArray(), at.toArray(), 36, eye.distanceTo(at), sunlit ? .9 : 1.42, .42)
      const image = lens.renderer.domElement.toDataURL('image/png')
      drawFrames(false)
      return image
    }, offset)
    await writeFile('media/line/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
  }

  await press('KeyF')
  await step(1)
  assert.ok((await say('Armed')).weave)
  await down('Space'); await step(36); await up('Space')
  await until(() => player.mode === 'ground' && !player.charging)
  await step(10)
  assert.equal((await say('Tied')).label, 'Climb')

  // Up for as long as W is down.
  await page.evaluate(() => { window.watch = {frames: 0, claws: 0, least: 8, slip: 0} })
  await down('KeyF'); await down('KeyW'); await step(4); await up('KeyF')
  await until(() => player.riding && player.riding.at < player.riding.line.length * .55)
  const climbing = await say('Climbing')
  assert.ok(climbing.claws >= 3 && climbing.speed < -.1)
  await shoot('climb', [.04, -.005, -.036])
  await up('KeyW'); await step(45)
  const hanging = await say('Let go, it hangs')
  assert.ok(hanging.hang === 1 && hanging.claws >= 7 && Math.abs(hanging.at - climbing.at) < .03)
  await step(120)
  assert.equal((await info()).at, hanging.at, 'it stays exactly where it stopped')
  // A thumb's width from the lens it is still a thread: what changes in the picture when the silk is taken out of it.
  // And while it sweeps by it stays one thread, with no dotted second one beside it.
  if (!fast) {
    const sweep = () => page.evaluate(() => {
      const {line, at} = player.riding, p = line.at(at - .05, new T.Vector3()), along = line.at(at - .06, new T.Vector3()).sub(p).normalize()
      const out = new T.Vector3(0, 1, 0).cross(along).normalize(), eye = p.clone().addScaledVector(out, .026), to = p.clone().addScaledVector(out, -.05)
      const cords = scene.children.find(o => o.geometry?.attributes.ply), size = 240, canvas = document.createElement('canvas'), ink = canvas.getContext('2d', {willReadFrequently: true})
      canvas.width = canvas.height = size
      const side = out.clone().cross(along).normalize()
      const picture = (seen, sweep = 0) => {
        const from = lens.renderer.domElement
        cords.visible = seen; drawFrames(true); lens.forget()
        for (let i = 0, n = sweep ? 16 : 6; i < n; i++) { cords.position.copy(side).multiplyScalar(sweep * (i + 1 - n)); window.shot(eye.toArray(), to.toArray(), 60, .072, .9, .95) }
        ink.drawImage(from, (from.width - size) / 2, (from.height - size) / 2, size, size, 0, 0, size, size); drawFrames(false)
        return ink.getImageData(0, 0, size, size).data
      }
      const changed = (a, b) => { const change = []; for (let i = 0; i < a.length; i += 4) change.push(Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]))); return change }
      const a = picture(true), b = picture(false), from = p.clone().project(camera), to2 = p.clone().addScaledVector(along, .002).project(camera)
      const x = Math.abs(to2.x - from.x) * camera.aspect, y = Math.abs(to2.y - from.y), length = size * Math.hypot(x, y) / Math.max(x, y)
      const change = changed(a, b), most = Math.max(...change), wide = most < 12 ? 0 : change.filter(c => c > most * .35).length / length
      // Straight across the strand, line by line: away from its middle the light may only fall. Where it is gone and climbs again there is a second line. The shallow groove between its two plies is none.
      let lines = 0, twice = 0
      for (const sweep of [-.0001, -.00005, .00005, .0001]) {
        const moving = changed(picture(true, sweep), picture(false, sweep))
        for (let i = 0; i < size; i++) {
          const row = Array.from({length: size}, (_, k) => moving[x > y ? k * size + i : i * size + k]), top = Math.max(...row), mid = row.indexOf(top)
          if (top < 40 || mid < 14 || mid > size - 15) continue
          for (const way of [-1, 1]) {
            const away = Array.from({length: 13}, (_, k) => row[mid + k * way]); let low = top, climb = 0
            away.forEach((c, k) => { low = Math.min(low, c); if (low < top * .6) climb = Math.max(climb, Math.min(c - low, c - Math.min(...away.slice(k)))) })
            lines++; if (climb > top * .15) twice++
          }
        }
      }
      // Glints on something dark, far behind it. They melt into the blur, so none of them may stand sharp at its edge:
      // a point there that is lighter than the whole ring around it, strand included, is a loose dot.
      const glints = new T.DataTexture(new Uint8Array(Array.from({length: 512 * 512}, (_, i) => Math.imul(i ^ i >> 7, 2654435761) >>> 27 ? [2, 1, 1, 255] : [255, 240, 200, 255]).flat()), 512, 512), wall = new T.Mesh(new T.PlaneGeometry(.4, .4), new T.MeshBasicMaterial({map: glints, side: T.DoubleSide, toneMapped: false}))
      glints.needsUpdate = true; wall.material.color.setScalar(4); wall.position.copy(p).addScaledVector(out, -.12); wall.lookAt(eye); scene.add(wall)
      const steep = x <= y, slope = steep ? (to2.x - from.x) * camera.aspect / (from.y - to2.y) : (from.y - to2.y) / ((to2.x - from.x) * camera.aspect); let loose = 0, rows = 0
      for (const sweep of [-.0001, -.00005, .00005, .0001]) {
        const on = picture(true, sweep), light = (i, k) => { const o = (steep ? i * size + k : k * size + i) * 4; return on[o] * .3 + on[o + 1] * .59 + on[o + 2] * .11 }
        for (let i = 6; i < size - 6; i++) {
          const mid = Math.round(size / 2 + (i - size / 2) * slope); if (mid < 14 || mid > size - 15) continue
          rows++; let most = 0
          for (let k = mid - 6; k <= mid + 6; k++) { let near = 0; for (let r = -4; r <= 4; r++) for (let q = -4; q <= 4; q++) if (Math.max(Math.abs(r), Math.abs(q)) > 2) near = Math.max(near, light(i + r, k + q)); most = Math.max(most, light(i, k) - near) }
          if (most > 30) loose++
        }
      }
      cords.visible = true; scene.remove(wall); wall.geometry.dispose(); wall.material.dispose(); glints.dispose()
      return {wide, dotted: lines < 200 ? -1 : 100 * twice / lines, loose: rows < 200 ? -1 : loose}
    })
    for (const [width, height] of [[390, 844], [1360, 850]]) {
      await page.setViewportSize({width, height}); await page.waitForFunction(w => lens.size()[0] === w, width)
      const {wide, dotted, loose} = await sweep()
      console.log(`${width}x${height}: silk 26 mm from the lens is ${wide.toFixed(1)} pixels wide, and ${dotted.toFixed(1)}% of it has a second line beside it as it sweeps by, with ${loose} loose dots in front of glints`)
      assert.ok(wide > 1 && wide < 9, 'silk right in front of the lens stays a thread')
      assert.ok(dotted >= 0 && dotted < 3, 'silk that sweeps by stays one thread')
      assert.ok(loose >= 0 && loose < 3, 'nothing behind the silk shows sharp at its edge')
    }
  }
  for (const [name, offset] of [['clock', [.19, .022, -.055]], ['kitchen', [-.06, .022, .06]]]) await shoot(name, offset)

  // The other way, and back again.
  await down('KeyS'); await step(24); const sliding = await say('Down')
  assert.ok(sliding.speed > .2 && sliding.at > hanging.at + .03)
  await up('KeyS'); await down('KeyW'); await step(48); await up('KeyW')
  assert.ok((await say('And up again')).at < sliding.at)
  await step(40)

  // Aim, leap, change its mind and catch the strand again. The countdown goes on through all of it.
  const before = await info()
  // Steeply up along the strand, so that it comes past again on the way down.
  await page.evaluate(() => { const p = strand.path.points, a = p.at(-1), b = p[0]; cam.yaw = Math.atan2(a.x - b.x, a.z - b.z) + .55; cam.pitch = -.35; view.reset() })
  await down('Space'); await step(34)
  assert.equal((await info()).mode, 'silk', 'it holds on while it aims')
  await up('Space'); await until(() => player.mode === 'air', 60); await step(5)
  await say('Leapt off')
  await down('KeyF'); await until(() => player.mode === 'silk', 90); await up('KeyF'); await step(60)
  const caught = await say('Caught again')
  assert.ok(caught.mode === 'silk' && caught.claws >= 6 && seconds(caught) < seconds(before))

  // Out of a long fall beside it, faster than a frame can see.
  await page.evaluate(() => { player.drop(); step(1); const at = strand.path.sway.at(strand.path.length * .6, new T.Vector3()); player.pos.copy(at); player.pos.y += .06; player.vel.set(0, -4, 0); player.mode = 'air'; player.airTime = .3 })
  await down('KeyF'); await step(3); await up('KeyF'); await step(50)
  assert.equal((await say('Caught out of a fall')).mode, 'silk')

  // To the top on one long press, and down again.
  await down('KeyW'); await until(() => player.mode === 'ground', 500); await step(20); await up('KeyW')
  const top = await say('On the clock')
  assert.ok(top.pos[1] > .34 && top.mode === 'ground')
  await step(30)
  await down('KeyF'); await down('KeyW'); await step(4); await up('KeyF'); await until(() => player.mode === 'ground', 500); await up('KeyW'); await step(20)
  assert.ok((await say('On the table')).pos[1] < .01)
  await shoot('table', [-.035, .066, .047])

  // Its time runs out with the spider hanging there: it creaks, then lets go of it.
  await press('KeyF'); await down('KeyW'); await step(90); await up('KeyW')
  assert.equal((await say('Back on')).mode, 'silk')
  await until(() => !document.querySelector('#weave small').textContent, 60 * 60)
  assert.equal((await say('Its time is up')).label, 'Breaking')
  await until(() => player.mode !== 'silk', 60 * 4); await step(90)
  const fallen = await say('It gave way')
  assert.ok(fallen.mode === 'ground' && fallen.label === 'Weave' && await page.evaluate(() => !strand.path))

  const feet = await page.evaluate(() => watch)
  console.log(`Claws holding on average ${(feet.claws / feet.frames).toFixed(2)}, at least ${feet.least}, worst slip of a holding claw ${(feet.slip * 1000).toFixed(2)} mm in a frame`)
  assert.ok(feet.claws / feet.frames > 4.5 && feet.slip < .002)
  console.log('Render samples', await page.evaluate(() => window.aa))
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  await browser?.close()
  await server.close()
}

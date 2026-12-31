// @ts-nocheck
import {client, mutedBrowser} from './check-journey.ts'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({server: {port: 5280, host: '127.0.0.1', hmr: false}, logLevel: 'warn'})
let browser
try {
  const bad = []
  await server.listen()
  browser = await mutedBrowser()
  const page = await client(browser, bad)
  page.on('pageerror', e => console.error(e.stack))
  page.on('console', m => {
    if (m.type() === 'error') console.error(m.text().slice(0, 1300))
  })
  page.setDefaultTimeout(120000)
  await page.goto(server.resolvedUrls.local[0] + '?test&phone=1', {waitUntil: 'domcontentloaded'})
  await page.waitForFunction(() => window.journey && net.status === 'online')
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  await page.evaluate(() => {
    const decode = AudioContext.prototype.decodeAudioData,
      start = AudioBufferSourceNode.prototype.start
    window.clips = new Set()
    window.loops = new Set()
    window.spoken = new Set()
    AudioContext.prototype.decodeAudioData = async function (...args) {
      const data = await decode.apply(this, args)
      clips.add(data)
      return data
    }
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (clips.has(this.buffer)) (this.loop ? loops : spoken).add(this.buffer)
      return start.apply(this, args)
    }
  })
  await page.click('#play')
  await page.evaluate(() => document.querySelector('#sound').click())
  await page.evaluate(() => {
    window.__manual = 1
    lens.renderer.render = (s, c) => {
      s.updateMatrixWorld()
      c.updateMatrixWorld()
    }
    caught(player.pos.clone(), false, 0)
    caught(player.pos.clone(), false, 0)
  })
  const count = () => page.evaluate(() => game.caught)
  console.log('Caught', await count())
  await page.evaluate(() => {
    journey.prepare()
  })
  await page.waitForFunction(() => journey.ready)
  console.log('Ready to walk')
  await page.evaluate(() => {
    window.trail = new Set()
    window.initial = {scene, camera, spider, root: spider.root.parent}
    window.z0 = journey.path.root.position.z
    player.pos.set(0.44, 0.0052, -0.353)
    player.vel.set(0, 0, 0)
    player.safe.copy(player.pos)
    cam.yaw = 0
    cam.pitch = 0.24
    cam.set = false
    cam.hold = 0
    player.forward.set(0, 0, -1)
    window.walk = (goal, n = 300) => {
      for (let i = 0; i < n; i++) {
        tick(0.033)
        trail.add(game.trail)
        if (net.street && player.pos.z - z0 <= goal) return
      }
      throw Error('Stopped at ' + player.pos.toArray() + ' ' + game.trail + ' trying ' + goal)
    }
  })
  await page.keyboard.down('w')
  await page.evaluate(() => {
    for (let i = 0; i < 70; i++) tick(0.033)
  })
  await page.keyboard.up('w')
  const held = await page.evaluate(() => {
    for (let i = 0; i < 45; i++) tick(0.033)
    const p = player.pos.clone()
    for (let i = 0; i < 45; i++) tick(0.033)
    return [journey.descending, p.distanceTo(player.pos), player.pos.y]
  })
  console.log('Released on the wall', held, 'caught', await count())
  assert(held[0] && held[1] < 0.00001 && held[2] < -0.09)
  await page.keyboard.down('s')
  const reverse = await page.evaluate(() => {
    for (let i = 0; i < 23; i++) tick(0.033)
    return player.pos.y
  })
  assert(reverse > held[2] + 0.05)
  await page.keyboard.up('s')
  await page.keyboard.down('w')
  await page.evaluate(() => walk(2.24, 350))
  await page.keyboard.up('w')
  await page.keyboard.down('w')
  console.log(
    'At spool',
    await page.evaluate(() => {
      walk(1.21, 630)
      return [[...trail], player.pos.toArray(), document.querySelector('#weave').hidden]
    }),
  )
  await page.keyboard.up('w')
  console.log('Caught', await count())
  await page.keyboard.down('Space')
  await page.keyboard.press('f')
  assert(await page.evaluate(() => journey.path.crossing && !player.charging))
  await page.keyboard.up('Space')
  assert(await page.evaluate(() => !document.querySelector('#leap').classList.contains('down')))
  await page.keyboard.press('Space')
  assert(await page.evaluate(() => !player.charging && !player.fire && !player.held))
  const result = await page.evaluate(() => {
    for (let i = 0; i < 140 && journey.path.crossing; i++) tick(0.033)
    return [player.pos.toArray(), game.trail, journey.path.crossing]
  })
  console.log('Cast', result)
  assert.equal(result[2], false)
  assert(Math.abs(result[0][2] + 2.86 - 0.87) < 0.03)
  await page.keyboard.down('w')
  console.log(
    'At the curb',
    await page.evaluate(() => {
      walk(-0.37)
      return [...trail]
    }),
  )
  const street = await page.evaluate(async () => {
    let returns = 0
    for (let i = 0; i < 1300 && player.pos.z - z0 > -1.822; i++) {
      const last = player.pos.z
      tick(0.033)
      trail.add(game.trail)
      if (player.pos.z > last + 0.03) returns++
      await new Promise(res => setTimeout(res, 32))
    }
    return [[...trail], player.pos.toArray(), returns]
  })
  console.log('Crossing', street)
  await page.keyboard.up('w')
  await page.keyboard.down('d')
  console.log(
    'Home',
    await page.evaluate(() => {
      for (let i = 0; i < 60 && game.trail !== 'reunion'; i++) tick(0.033)
      return player.pos.toArray()
    }),
  )
  await page.keyboard.up('d')
  const end = await page.evaluate(() => [
    game.trail,
    JSON.parse(localStorage.getItem('spider-pip')),
    game.caught,
    net.status,
  ])
  console.log('Reunion', end)
  assert.deepEqual([end[0], end[1], end[3]], ['reunion', {far: 7, gems: 0}, 'online'])
  assert(
    await page.evaluate(
      () =>
        scene === initial.scene &&
        camera === initial.camera &&
        spider === initial.spider &&
        spider.root.parent === initial.root,
    ),
  )
  const sound = await page.evaluate(() => [
    audio.on,
    clips.size,
    loops.size,
    spoken.size,
    localStorage.getItem('spider-voice'),
  ])
  console.log('Street audio', sound)
  assert(sound[0] && sound[1] >= 7 && sound[2] === 2 && sound[3] >= 1 && Number(sound[4]) > 0)
  await page.evaluate(() => document.querySelector('#sound').click())
  await page.evaluate(() => {
    const origin = journey.path.root.position
    player.relocate(
      journey.path.ground,
      origin.clone().add(new T.Vector3(0.284, 0.0052, -1.848)),
      new T.Vector3(0, 0, -1),
    )
    cam.yaw = 0
  })
  const cells = [
    [0, 0],
    [0, 2],
    [0, 0],
    [1, 0],
    [1, 2],
    [3, 2],
    [2, 2],
    [2, 1],
    [3, 1],
    [3, 0],
    [5, 0],
    [5, 1],
    [4, 1],
    [4, 2],
    [5, 2],
  ]
  let last = [-1, 0]
  for (const [u, v] of cells) {
    const key = u > last[0] ? 'd' : u < last[0] ? 'a' : v > last[1] ? 'w' : 's'
    await page.keyboard.down(key)
    await page.evaluate(
      ([u, v, key]) => {
        const target = new T.Vector3(0.393 + 0.102 * u, 0.0052, -1.848 - 0.102 * v)
        const local = new T.Vector3(),
          origin = journey.path.root.position
        for (let j = 0; j < 145; j++) {
          tick(0.017)
          local.subVectors(player.pos, origin)
          const gap =
            key === 'w'
              ? local.z - target.z
              : key === 's'
                ? target.z - local.z
                : key === 'd'
                  ? target.x - local.x
                  : local.x - target.x
          if (gap <= 0.012 && local.distanceTo(target) < 0.021) return
        }
        throw Error('Missed turn ' + [u, v] + ' from ' + local.toArray())
      },
      [u, v, key],
    )
    await page.keyboard.up(key)
    last = [u, v]
  }
  const gems = await page.evaluate(() => JSON.parse(localStorage.getItem('spider-pip')).gems)
  console.log('Earrings', gems)
  assert.equal(gems, 7)
  assert.deepEqual(bad, [])
} finally {
  await browser?.close()
  await server.close()
}

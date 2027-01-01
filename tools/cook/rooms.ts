// @ts-nocheck
import {openKitchen} from './kitchen.ts'
const LATE = 160,
  URL = 'ws://127.0.0.1:9/v1/spider-simulator',
  rooms = new Set()
let nextId = 1,
  count = 0
const relay = ws => {
  let me = null
  const send = m =>
    setTimeout(() => {
      try {
        ws.send(JSON.stringify(m))
      } catch {}
    }, LATE)
  ws.onMessage(raw => {
    const m = JSON.parse(String(raw))
    if (m.t === 'hello') {
      me = {id: (nextId++).toString(36), name: String(m.ticket).replace(/^dev:/, ''), profile: {}, state: [], send}
      send({
        t: 'welcome',
        id: me.id,
        room: 'spider-simulator/' + m.world,
        tickMs: 50,
        players: [...rooms].map(({id, name, profile, state}) => ({id, name, profile, state})),
        cosmetics: true,
      })
      for (const p of rooms) p.send({t: 'join', player: {id: me.id, name: me.name, profile: {}, state: []}})
      rooms.add(me)
    } else if (m.t === 'state' && me) {
      me.state = m.s
      for (const p of rooms) p.send({t: 'snap', tick: ++count, time: Date.now(), players: [[me.id, ...me.state]]})
    } else if (m.t === 'event' && me) for (const p of rooms) if (p !== me) p.send({t: 'event', from: me.id, e: m.e})
  })
  ws.onClose(() => {
    if (me) {
      rooms.delete(me)
      for (const p of rooms) p.send({t: 'leave', id: me.id})
    }
  })
}
const enter = async name => {
  const k = await openKitchen({
    width: 320,
    height: 180,
    draw: false,
    sockets: [URL, relay],
    query: `&name=${name}&mp=${encodeURIComponent(URL)}`,
  })
  return {...k, name}
}
const players = await Promise.all(['Pip', 'Fern'].map(enter))
for (const {page} of players)
  await page.evaluate(() => {
    window.log = {strikes: 0, moved: 0, far: 0, gap: 0, off: 0, frames: 0, bad: 0, phases: new Set(), blows: 0}
    let was = null
    const update = cook.update
    cook.update = dt => {
      update(dt)
      const {actor} = cook.view,
        s = own,
        l = log
      l.frames++
      if (!Number.isFinite(actor.gap)) l.bad++
      l.phases.add(s.phase)
      if (s.phase !== 'away' && was?.phase === 'away') {
        l.strikes++
        if (s.phase !== 'hover' || s.t > 0.4) l.late = (l.late ?? 0) + 1
      }
      if (s.phase === 'stay' && was?.phase !== 'stay') l.blows++
      if ((s.phase === 'lock' || s.phase === 'slam') && was && was.phase !== 'hover' && was.phase !== 'away') {
        const d = Math.hypot(s.at.x - was.x, s.at.z - was.z)
        if (d > 1e-4) {
          l.moved++
          l.far = Math.max(l.far, d)
        }
      }
      if ((s.phase === 'lock' && s.t > 0.2) || s.phase === 'slam' || s.phase === 'stay') {
        l.gap = Math.max(l.gap, actor.gap)
        l.off = Math.max(l.off, actor.prop.at.distanceTo(s.g.position))
      }
      was = {phase: s.phase, x: s.at.x, z: s.at.z}
    }
    begin()
    window.__manual = 0
    setInterval(() => {
      if (game.screen !== 'play') begin()
      keys.add('KeyW')
      keys[Math.random() < 0.4 ? 'add' : 'delete']('KeyA')
      keys.add('ShiftLeft')
    }, 400)
  })
const wait = ms => new Promise(r => setTimeout(r, ms)),
  read = async when => {
    for (const {page, name} of players)
      console.log(
        when,
        name,
        JSON.stringify(
          await page.evaluate(() => ({
            ...log,
            gap: +(log.gap * 1000).toFixed(2),
            off: +(log.off * 1000).toFixed(2),
            far: +(log.far * 1000).toFixed(1),
            phases: [...log.phases].join(' '),
            seen: net?.rivals?.size,
          })),
        ),
      )
  }
const seconds = +(process.argv[2] ?? 60)
await wait(seconds * 500)
await read('played')
for (let i = 0; i < 2; i++) {
  await players[1].page.evaluate(() => {
    window.__manual = 1
  })
  await wait(3000)
  await players[1].page.evaluate(() => {
    window.__manual = 0
  })
  await wait(seconds * 250)
}
await read('after two hidden spells')
for (const p of players) {
  console.log(p.name, 'errors:', p.bad.length ? p.bad.slice(0, 4) : 'none')
  await p.close()
}

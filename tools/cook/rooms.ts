import {openKitchen} from './kitchen.ts'
import type {WebSocketRoute} from 'playwright-core'
import type {ClientMessage} from '../../src/net/wire.ts'
import type {Phase} from '../../src/swatter.ts'
import type {RelayNote, RelayPlayer} from '../check-journey.ts'

type Visitor = RelayPlayer & {profile: Record<string, never>}
type Note = RelayNote | {t: 'join'; player: Visitor}
type Guest = Visitor & {send(m: Note): void}
const LATE = 160,
  URL = 'ws://127.0.0.1:9/v1/spider-simulator',
  rooms = new Set<Guest>()
let nextId = 1,
  count = 0
const relay = (ws: WebSocketRoute) => {
  let me: Guest | null = null
  const send = (m: Note) =>
    setTimeout(() => {
      try {
        ws.send(JSON.stringify(m))
      } catch {}
    }, LATE)
  ws.onMessage(raw => {
    const m = JSON.parse(String(raw)) as ClientMessage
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
const enter = async (name: string) => {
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
    let was: {phase: Phase; x: number; z: number} | null = null
    const update = window.cook!.update
    window.cook!.update = dt => {
      update(dt)
      const {actor} = window.cook!.view!,
        s = window.own,
        l = window.log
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
    window.begin()
    window.__manual = 0
    setInterval(() => {
      if (window.game.screen !== 'play') window.begin()
      window.keys.add('KeyW')
      window.keys[Math.random() < 0.4 ? 'add' : 'delete']('KeyA')
      window.keys.add('ShiftLeft')
    }, 400)
  })
const wait = (ms: number) => new Promise(r => setTimeout(r, ms)),
  read = async (when: string) => {
    for (const {page, name} of players)
      console.log(
        when,
        name,
        JSON.stringify(
          await page.evaluate(() => ({
            ...window.log,
            gap: +(window.log.gap * 1000).toFixed(2),
            off: +(window.log.off * 1000).toFixed(2),
            far: +(window.log.far * 1000).toFixed(1),
            phases: [...window.log.phases].join(' '),
            seen: window.net?.rivals?.size,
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

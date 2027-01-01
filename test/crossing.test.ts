import test from 'node:test'
import assert from 'node:assert/strict'
import {createCrossing, readStreet, streetPose} from '../src/net/crossing.ts'
import {pack, unpack} from '../src/net/track.ts'
import {BYTES} from '../src/net/table.ts'
import type {Passer} from '../src/net/crossing.ts'
import type {Point, Report} from '../src/net/track.ts'
import type {RaidPacket} from '../src/net/wire.ts'

function peer(me: number, host = 1) {
  const table = {
    me,
    host,
    term: 1,
    hosting() {
      return this.host === me
    },
  }
  const output: RaidPacket[] = []
  const crossing = createCrossing(table, data => {
    const json = JSON.stringify(data)
    assert.ok(json.length <= BYTES)
    output.push(JSON.parse(json) as RaidPacket)
    return true
  })
  crossing.visit(true, 900, 0)
  return {...crossing, output, table}
}
const spider = (t: number, seq = 1, leaping = true): Passer => ({t, at: [0.17, 0.006, -0.09], id: 2, seq, leaping})

test('kitchen and street use distinct positions in the same 16 numbers across the whole route', () => {
  const base: Report = {
    t: 7000,
    at: [0.17, 0.0052, -0.09],
    q: [0, 0, 0, 1],
    mode: 'air',
    flight: 0.4,
    crouch: 0,
    ready: 0,
    here: true,
    score: 120,
    run: 3,
    caught: 2,
    colour: 4,
    level: 3,
    nerve: 2,
  }
  assert.equal(readStreet(unpack(pack(base), 7000)!), null)
  for (const pos of [
    [-0.75, 0.26, 2.55],
    [0.17, 0.0052, -0.09],
    [0.75, 0, -1.9],
  ] as Point[]) {
    const state = pack({...base, ...streetPose(pos, 42, true)})
    assert.equal(state.length, 16)
    const p = unpack(state, 7000)!
    assert.equal(p.nerve, 0)
    assert.equal(p.safe, true)
    const street = readStreet(p)!
    assert.ok(street.at.every((v, i) => Math.abs(v - pos[i]) < 1e-5))
    assert.equal(street.seq, 42)
    assert.equal(street.leaping, true)
    assert.equal(street.score, 120)
    assert.equal(street.run, 3)
  }
})

test('the host hears a street pounce from the kitchen, repairs missed events and sends the current fight to a late arrival', () => {
  const host = peer(1),
    guest = peer(2)
  host.visit(false, 950, 0)
  host.step(1000, [spider(1000, 0, false)])
  host.step(1050, [spider(1050)])
  host.step(1200, [spider(1200)])
  assert.deepEqual(host.view().events, [])
  const packet = host.output.at(-1)!
  guest.hear(1, packet, 1220)
  guest.step(1220, [spider(1220, 2)])
  const first = guest.view()
  assert.equal(first.actors[0].hp, 1)
  assert.equal(first.events[0].kind, 'hit')
  assert.equal(first.time, 0.22)
  guest.hear(1, packet, 1250)
  assert.deepEqual(guest.view().events, [])
  assert.equal(guest.output.length, 0)
  host.step(1250, [spider(1250, 2)])
  const won = host.output.at(-1)!
  guest.hear(1, won, 1260)
  const second = guest.view()
  assert.deepEqual(
    second.events.map(e => e.kind),
    ['win'],
  )
  assert.equal(second.wins, 1)
  const late = peer(3)
  late.visit(true, 1300, 1)
  late.hear(1, won, 1310)
  assert.equal(late.view().actors[0].phase, 'flee')
  assert.equal(late.view().wins, 1)
  assert.deepEqual(late.view().events, [])
  late.reset()
  assert.deepEqual(late.view().actors, [])
})

test('a new host keeps spent pounces, hit points and the respawn countdown', () => {
  const a = peer(1),
    b = peer(2)
  a.step(1000, [spider(1000, 0, false)])
  a.step(1016, [spider(1016)])
  b.hear(1, a.output.at(-1)!, 1030)
  assert.equal(b.view().events.length, 1)
  b.table.host = 2
  b.table.term++
  b.step(1050, [spider(1050)])
  assert.equal(b.view().actors[0].hp, 1)
  assert.deepEqual(b.view().events, [])
  b.step(1110, [spider(1110, 2)])
  assert.equal(b.view().events[0].kind, 'win')
  for (let t = 1210; t <= 2610; t += 100) b.step(t, [spider(t, 2, false)])
  assert.equal(b.view().actors[0].visible, false)
  const c = peer(3, 2)
  c.table.term = 2
  c.hear(2, b.output.at(-1)!, 2620)
  c.table.host = 3
  c.table.term++
  for (let t = 2650; t <= 7650; t += 100) c.step(t, [])
  assert.equal(c.view().actors[0].hp, 2)
  assert.equal(c.view().actors[0].visible, true)
  assert.equal(c.view().wins, 1)
})

test('unauthorized, stale, malformed and duplicate snapshots cannot affect the room', () => {
  const a = peer(1),
    b = peer(2)
  a.step(1000, [spider(1000)])
  const start = a.output.at(-1)!
  b.hear(3, start, 1100)
  b.hear(1, {...start, h: 2}, 1100)
  b.hear(1, start, 5000)
  b.hear(1, {...start, b: [start.b[0], []]}, 1100)
  b.hear(1, {...start, b: [[NaN], start.b[1]]}, 1100)
  b.hear(1, {...start, e: [[1]]}, 1100)
  assert.deepEqual(b.view().actors, [])
  a.step(1050, [spider(1050)])
  b.hear(1, a.output.at(-1)!, 1100)
  b.hear(1, start, 1150)
  assert.equal(b.view().actors[0].hp, 1)
  assert.equal(b.table.host, 1)
})

test('paused, hidden and stale spiders cannot hit a roach', () => {
  const a = peer(1)
  a.step(1000, [spider(1000, 0, false)])
  a.step(1100, [{...spider(1100), over: true}])
  a.step(1200, [{...spider(1200), away: true}])
  a.step(1300, [spider(900)])
  assert.equal(a.view().actors[0].hp, 2)
  assert.deepEqual(a.view().events, [])
})

test('a close warning reaches the guest immediately, one bite survives packet loss and handoff', () => {
  const host = peer(1),
    guest = peer(2)
  const touching = (t: number): Passer => ({...spider(t, 0, false), at: [0.17, 0.0052, -0.0655]})
  host.step(1000, [touching(1000)])
  host.step(1016, [touching(1016)])
  const warning = host.output.at(-1)!
  assert.equal(warning.t, 1016)
  guest.hear(1, warning, 1032)
  assert.equal(guest.view().actors[0].phase, 'windup')
  for (let t = 1032; t <= 1560; t += 16) host.step(t, [touching(t)])
  assert.equal(host.view().events.length, 1)
  const repaired = host.output.at(-1)!
  guest.hear(1, repaired, 1570)
  assert.deepEqual(guest.view().events, [{kind: 'bump', id: 2, bot: 0, dx: 0, dz: 1}])
  guest.hear(1, repaired, 1590)
  guest.table.host = 2
  guest.table.term++
  for (let t = 1600; t <= 2480; t += 16) guest.step(t, [touching(t)])
  assert.deepEqual(guest.view().events, [])
})

test('a rate-limited contact retries, older packets cannot rewind progress or re-award a win', () => {
  const table = {me: 1, term: 1, hosting: () => true}
  const packets: RaidPacket[] = []
  let blocked = false
  const a = createCrossing(table, (packet, reserve) => {
      if (blocked) {
        assert.equal(reserve, 0)
        return false
      }
      packets.push(packet)
      return true
    }),
    b = peer(2)
  a.step(1000, [spider(1000, 0, false)])
  blocked = true
  a.step(1050, [spider(1050)])
  assert.equal(packets.length, 1)
  blocked = false
  a.step(1060, [spider(1060)])
  b.hear(1, packets.at(-1)!, 1070)
  assert.deepEqual(
    b.view().events.map(e => e.kind),
    ['hit'],
  )
  b.visit(false, 1090)
  a.step(1100, [spider(1100, 2)])
  b.hear(1, packets.at(-1)!, 1120)
  b.visit(true, 1125, 3)
  b.hear(1, {...packets[0], t: 1140}, 1150)
  assert.equal(b.view().wins, 1)
  assert.deepEqual(b.view().events, [])
  a.shift(500)
  a.step(1650, [])
  assert.equal(a.view().time, 0.15)
})

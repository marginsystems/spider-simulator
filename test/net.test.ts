import test from 'node:test'
import assert from 'node:assert/strict'
import {blank as untried, look, places, BLIND} from '../src/search.ts'
import type {Search} from '../src/search.ts'
import {
  DRY,
  swatTimes,
  createTable,
  settle,
  pack,
  unpack,
  spot,
  COUNT,
  STALE,
  CALM,
  VACANT,
  BYTES,
  SILENT,
  CAUGHT,
  FLY,
  PUT,
} from '../src/net/table.ts'
import {createTrack, present, between, pack as packState, unpack as unpackState, STATE, LAG} from '../src/net/track.ts'
import {
  createClock,
  createWire,
  read,
  ticket,
  worldOf,
  roomOf,
  OPEN,
  EVENTS,
  PATIENCE,
  WELCOME,
} from '../src/net/wire.ts'
import type {TestContext} from 'node:test'
import type {Blow, FlyRecord, Hunter, Table, TableSetup} from '../src/net/table.ts'
import type {Point, Report, Snapshot} from '../src/net/track.ts'
import type {
  BeatEvent,
  ClientMessage,
  GameEvent,
  Line,
  PackedBlow,
  ServerMessage,
  TableEvent,
  TicketWindow,
  VerdictEvent,
  Welcome,
} from '../src/net/wire.ts'

interface Guest {
  id: number
  won: number[]
  lost: [i: number, by: number][]
  menu: boolean
  asleep?: boolean
  person: Hunter
  table: Table
}
interface Letter {
  at: number
  to: Guest
  from: number
  text: string
}
interface Rules extends Pick<TableSetup, 'exposed' | 'search'> {
  late?: number
  lose?: (from: number, to: number, e: TableEvent) => boolean
  seed?: number
}
interface Kitchen {
  all: Map<number, Guest>
  sent: [t: number, from: number, e: TableEvent][]
  readonly t: number
  readonly here: Guest[]
  readonly hosts: Guest[]
  join(more?: Partial<Hunter>, menu?: boolean): Guest
  leave(p: Guest): void
  skip(ms: number): void
  run(ms: number, each?: (t: number) => void): void
}
type Glimpse = Blow & {now: number; blind: boolean}
type Searcher = NonNullable<TableSetup['search']>
type Hello = Extract<ClientMessage, {t: 'hello'}>
type Snap = Extract<ServerMessage, {t: 'snap'}>
type Join = Extract<ServerMessage, {t: 'join'}>
type Network = 'silent' | 'open'
interface Socket extends Line {
  sent: ClientMessage[]
}

test('a hidden or silent guest cannot occupy a place on the table', () => {
  const t = 1_800_009_999_990,
    p = {here: true, away: false, t}
  assert.equal(present(p, t), true)
  assert.equal(present({...p, away: true}, t), false)
  assert.equal(present({...p, here: false}, t), false)
  assert.equal(
    present({...p, over: true} as Pick<Snapshot, 'here' | 'away' | 'over' | 't'>, t + 500),
    true,
    'a foreground pause can still host',
  )
  for (const now of [t + 5000, t + 6000]) assert.equal(present(p, now), false, 'an echoed pose is still old')
  assert.equal(present({...p, t: t + 6100}, t + 6200), true)
})

const dice =
  (n = 7) =>
  () =>
    (n = (n * 16807) % 2147483647) / 2147483647
function kitchen({late = 60, lose = () => false, seed = 7, ...rules}: Rules = {}) {
  const all = new Map<number, Guest>(),
    post: Letter[] = []
  let next = 1,
    t = 1_000_000
  const place = dice(seed + 1),
    k: Kitchen = {
      all,
      sent: [],
      get t() {
        return t
      },
      join(more = {}, menu = false) {
        const id = next++,
          won: number[] = [],
          lost: [i: number, by: number][] = []
        const me = {
          id,
          won,
          lost,
          menu,
          person: {id, life: 1, away: false, hunting: true, at: [9, 0, 9], speed: 0, air: false, level: 1, ...more},
        } as Guest
        me.table = createTable({
          ...rules,
          random: dice(seed + id),
          ahead: at => ({home: [at[0] + 0.15, 0.004, at[2]], up: [0, 1, 0]}),
          seat: (i, how, away, was, goal) => ({
            home: goal?.home || [place() * 1.6 - 0.8, 0.004, place() * 0.86 - 0.43],
            up: [0, 1, 0],
          }),
          won: i => won.push(i),
          lost: (i, by) => lost.push([i, by]),
          send: e => {
            const text = JSON.stringify(e)
            assert.ok(text.length <= BYTES, 'an event of ' + text.length)
            k.sent.push([t, id, e])
            for (const o of all.values())
              if (o !== me && !lose(id, o.id, e)) post.push({at: t + late, to: o, from: id, text})
          },
        })
        me.table.arrive(
          id,
          k.here.map(o => o.person.id),
          t,
        )
        for (const o of all.values()) o.table.greet()
        all.set(id, me)
        return me
      },
      leave(p) {
        all.delete(p.id)
      },
      skip(ms) {
        t += ms
      },
      get here() {
        return [...all.values()].filter(o => !o.menu)
      },
      run(ms, each = () => {}) {
        for (const end = t + ms; t < end;) {
          t += 16
          for (let i = 0; i < post.length; i++)
            if (post[i].at <= t) {
              const {to, from, text} = post.splice(i--, 1)[0]
              if (all.has(to.id)) to.table.hear(from, JSON.parse(text) as GameEvent, t)
            }
          each(t)
          for (const p of all.values())
            if (!p.asleep)
              p.table.step(
                t,
                k.here.map(o => o.person),
              )
        }
      },
      get hosts() {
        return [...all.values()].filter(p => p.table.hosting())
      },
    }
  return k
}
const start = (k: Kitchen) => k.run(1200)
const same = (a: Guest, b: Guest) =>
  assert.deepEqual(
    a.table.flies.map((r, i) => r && pack(i, r)),
    b.table.flies.map((r, i) => r && pack(i, r)),
  )
const still = (p: Guest) => p.table.flies.findIndex(r => r && r.kind !== CAUGHT && r.kind === PUT)

test('a fly fits through the wire and comes out the same', () => {
  const r: FlyRecord = {
      v: 12,
      kind: FLY,
      t: 70123,
      dur: 1890,
      by: 3,
      from: [-0.8123, 0.0041, 0.4],
      home: [0.7, 0.121, -0.43],
      up: [0.3, Math.sqrt(1 - 0.09 - 0.04), 0.2],
      arch: 0.19,
      fled: true,
    },
    got = unpack(JSON.parse(JSON.stringify(pack(4, r))))!
  assert.equal(got.i, 4)
  for (const k of ['v', 'kind', 't', 'dur', 'by', 'arch', 'fled'] as const) assert.equal(got.r[k], r[k])
  for (const k of ['from', 'home', 'up'] as const) got.r[k].forEach((v, i) => assert.ok(Math.abs(v - r[k][i]) < 1e-4))
  for (const bad of [
    null,
    [],
    [1, 2],
    pack(18, r),
    pack(4, {...r, kind: 3 as number} as FlyRecord),
    pack(4, {...r, arch: 2}),
    pack(4, {...r, from: [99, 0, 0]}),
    pack(4, r).map(String),
  ])
    assert.equal(unpack(bad), null)
})
test('the first bite wins, whatever order the messages come in', () => {
  const a = {id: 2, t: 5000},
    b = {id: 5, t: 4990},
    c = {id: 1, t: 5000}
  assert.equal(settle([a, b]), b)
  assert.equal(settle([b, a]), b)
  assert.equal(settle([a, c]), c, 'a dead heat goes to the one who was here first')
  assert.equal(settle([c, a]), c)
})
test('everyone sees the same flies', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join(),
    c = k.join()
  start(k)
  k.run(20_000)
  assert.deepEqual(k.hosts, [a])
  assert.equal(b.table.round.n, 1)
  assert.deepEqual(b.table.round, a.table.round)
  k.run(1, () => {})
  const calm = [a, b, c].map(p => p.table.flies.filter(Boolean).length)
  assert.deepEqual(calm, [COUNT, COUNT, COUNT])
  a.table.flies.forEach((r, i) => {
    if (k.t - a.table.round.start - r!.t > 400) assert.deepEqual(pack(i, b.table.flies[i]!), pack(i, r!))
  })
})
test('two spiders bite the same fly: one catch, for the earlier bite, even if its message is later', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join(),
    c = k.join()
  start(k)
  const i = still(a),
    at = a.table.flies[i]!.home
  for (const p of [b, c]) Object.assign(p.person, {at, air: true})
  c.table.bite(i, k.t)
  k.run(48)
  b.table.bite(i, k.t - 90)
  k.run(900)
  assert.deepEqual(b.won, [i])
  assert.deepEqual(c.won, [])
  assert.deepEqual(c.lost, [[i, b.id]])
  for (const p of [a, b, c]) {
    assert.equal(p.table.flies[i]!.kind, CAUGHT)
    assert.equal(p.table.flies[i]!.by, b.id)
  }
})
test('only the host can settle a pending catch and the verdict pays once', () => {
  const k = kitchen(),
    host = k.join(),
    player = k.join(),
    other = k.join()
  start(k)
  const i = still(player),
    fly = player.table.flies[i]!
  Object.assign(player.person, {at: fly.home, air: true})
  player.table.bite(i, k.t)
  const verdict: VerdictEvent = {k: 'v', to: player.id, i, v: fly.v, by: player.id}
  player.table.hear(other.id, verdict, k.t)
  assert.ok(player.table.biting(i))
  assert.deepEqual(player.won, [])
  k.run(900)
  player.table.hear(host.id, verdict, k.t)
  assert.deepEqual(player.won, [i])
})

test('a fly in the air is caught where the winner bit it, not where the first message says', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join(),
    c = k.join()
  start(k)
  const i = still(a),
    t = k.t - a.table.round.start,
    r: FlyRecord = {
      v: 9,
      kind: FLY,
      t: t - 500,
      dur: 1000,
      by: 0,
      from: [0, 0.004, 0],
      home: [0.3, 0.004, 0],
      up: [0, 1, 0],
      arch: 0.07,
    }
  a.table.flies[i] = r
  const at = spot(r, t)
  for (const p of [b, c]) Object.assign(p.person, {at, air: true})
  for (const [p, ago] of [
    [c, 0],
    [b, 120],
  ] as [Guest, number][])
    a.table.hear(p.id, {k: 'c', n: 1, i, v: 9, t: t - ago}, k.t)
  k.run(300)
  const got = a.table.flies[i]
  assert.equal(got.kind, CAUGHT)
  assert.equal(got.by, b.id)
  spot(r, t - 120).forEach((v, n) => assert.ok(Math.abs(v - got.home[n]) < 1e-3))
})
test('the host gets no head start on a fly that is contested', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join()
  start(k)
  const i = still(a),
    at = a.table.flies[i]!.home
  for (const p of [a, b]) Object.assign(p.person, {at, air: true})
  b.table.bite(i, k.t)
  k.run(32)
  a.table.bite(i, k.t)
  k.run(900)
  assert.deepEqual(b.won, [i])
  assert.deepEqual(a.won, [])
  assert.deepEqual(a.lost, [[i, b.id]])
})
test('it goes on for days, and a bite counts for the host and for a guest however late it is', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join()
  start(k)
  const {start: began} = a.table.round,
    taken: number[] = []
  for (const hours of [1 / 3, 5, 8 * 24])
    for (const p of [a, b]) {
      k.skip(Math.max(0, began + hours * 3_600_000 - k.t))
      k.run(1500)
      const i = a.table.flies.findIndex(
        (r, i) => r && r.kind !== CAUGHT && k.t - began - r.t - r.dur > 400 && b.table.flies[i]!.v === r.v,
      )
      assert.ok(i >= 0)
      Object.assign(p.person, {at: a.table.flies[i]!.home, air: true})
      p.table.bite(i, k.t)
      k.run(900)
      assert.equal(p.won.at(-1), i, `${hours} hours`)
      assert.equal(b.table.flies[i]!.by, p.id)
      Object.assign(p.person, {at: [9, 0, 9], air: false})
      taken.push(i)
    }
  assert.equal(taken.length, 6)
  assert.equal(a.table.round.n, 1)
  assert.deepEqual(a.table.round, b.table.round)
  k.skip(began + STALE - k.t)
  k.run(1500)
  assert.equal(a.table.round.n, 2, 'long before a time no longer fits into a record it starts anew')
  assert.deepEqual(a.table.round, b.table.round)
  assert.equal(b.table.flies.filter(Boolean).length, COUNT)
})
test('it starts anew in time even when everybody has paused', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join()
  start(k)
  for (const p of [a, b]) p.person.hunting = false
  k.skip(a.table.round.start + STALE - k.t)
  k.run(1500)
  assert.equal(a.table.round.n, 2)
  assert.deepEqual(a.table.round, b.table.round)
  assert.ok(k.t - a.table.round.start < 3000)
})
test('a jump of the clock makes nobody older or younger', () => {
  for (const jump of [3_600_000, -600_000]) {
    const k = kitchen(),
      a = k.join({at: [0.2, 0.005, 0.1]}),
      came = k.t
    let first = 0
    k.run(6000)
    k.skip(jump)
    a.table.shift(jump)
    k.run(CALM, () => {
      if (a.table.strike && !first) first = k.t
    })
    const after = first - came - jump
    assert.ok(after >= CALM && after < CALM + 1500, `the swatter came after ${after} ms`)
  }
})
test('whoever comes in hunts at once, at any moment', () => {
  const k = kitchen(),
    a = k.join()
  k.run(100)
  assert.equal(a.table.flies.filter(Boolean).length, COUNT, 'alone it takes no time at all')
  k.run(71_000)
  const b = k.join()
  k.run(500)
  assert.ok(b.table.running(k.t))
  const i = b.table.flies.findIndex(r => r && r.kind !== CAUGHT && r.t + r.dur < k.t - b.table.round.start - 400)
  Object.assign(b.person, {at: b.table.flies[i]!.home, air: true})
  b.table.bite(i, k.t)
  k.run(900)
  assert.deepEqual(b.won, [i])
})
test('who is only in the menu never hosts, and holds nobody up', () => {
  const k = kitchen(),
    idle = k.join({}, true),
    other = k.join({}, true)
  k.run(5000)
  assert.deepEqual(k.hosts, [])
  assert.equal(idle.table.round.n, 0)
  const a = k.join()
  k.run(150)
  assert.deepEqual(k.hosts, [a])
  assert.equal(a.table.flies.filter(Boolean).length, COUNT)
  k.run(3000)
  assert.deepEqual(k.hosts, [a])
  same(idle, a)
  idle.menu = false
  k.run(3000)
  assert.deepEqual(k.hosts, [a], 'whoever comes in later joins the world that is there')
  assert.deepEqual(idle.table.round, a.table.round)
  k.leave(a)
  idle.menu = true
  k.run(5000)
  assert.deepEqual(k.hosts, [])
  const {round} = other.table
  other.menu = false
  k.run(200)
  assert.deepEqual(k.hosts, [other])
  assert.deepEqual(other.table.round, round)
  k.run(9000)
  assert.equal(other.table.flies.filter(Boolean).length, COUNT)
})
test('a bite counts once, however often it is claimed', () => {
  let deaf = false
  const k = kitchen({lose: (from, to) => deaf && to === 2})
  k.join()
  const b = k.join()
  start(k)
  const i = still(b)
  Object.assign(b.person, {at: b.table.flies[i]!.home, air: true})
  deaf = true
  b.table.bite(i, k.t)
  k.run(1000)
  assert.deepEqual(b.won, [])
  assert.ok(k.sent.filter(([, id, e]) => id === b.id && e.k === 'c').length >= 2)
  deaf = false
  k.run(1500)
  assert.deepEqual(b.won, [i])
  assert.deepEqual(b.lost, [])
})
test('a bite just before a fly took off counts, one after it does not', () => {
  for (const [after, wins] of [
    [20, true],
    [400, false],
  ] as [after: number, wins: boolean][]) {
    const k = kitchen(),
      a = k.join(),
      b = k.join()
    start(k)
    const i = still(b),
      home = b.table.flies[i]!.home,
      v = b.table.flies[i]!.v
    Object.assign(b.person, {at: home, air: true})
    Object.assign(a.person, {at: [home[0], home[1], home[2] + 0.02], speed: 0.2})
    let left = 0
    for (let n = 0; n < 150 && !left; n++) {
      k.run(16)
      if (a.table.flies[i]!.v > v) left = 1
    }
    assert.ok(left, 'a running spider scared it off')
    assert.equal(a.table.flies[i]!.v, v + 1)
    assert.equal(a.table.flies[i]!.by, a.id)
    a.table.hear(b.id, {k: 'c', n: 1, i, v, t: a.table.flies[i]!.t - 120 + after}, k.t)
    Object.assign(a.person, {at: [9, 0, 9]})
    k.run(300)
    assert.equal(a.table.flies[i]!.kind === CAUGHT, wins, `${after} ms`)
  }
})
test('nobody catches a fly from the other end of the table', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join()
  start(k)
  const i = still(b),
    [x, y, z] = b.table.flies[i]!.home
  Object.assign(b.person, {at: [x + 0.4, y, z], air: true})
  b.table.bite(i, k.t)
  k.run(900)
  assert.deepEqual(b.won, [])
  assert.deepEqual(b.lost, [[i, 0]])
  a.table.hear(77, {k: 'c', n: 1, i, v: a.table.flies[i]!.v, t: k.t - a.table.round.start}, k.t)
  k.run(300)
  assert.notEqual(a.table.flies[i]!.kind, CAUGHT)
})
test('whoever comes late has the whole table within a moment', () => {
  const k = kitchen(),
    a = k.join()
  k.join()
  start(k)
  k.run(30_000)
  const c = k.join()
  k.run(450)
  assert.deepEqual(c.table.round, a.table.round)
  assert.equal(c.table.flies.filter(Boolean).length, COUNT)
  assert.ok(!c.table.hosting())
  assert.deepEqual(k.hosts, [a])
  a.table.flies.forEach((r, i) => {
    if (k.t - a.table.round.start - r!.t > 200) assert.deepEqual(pack(i, c.table.flies[i]!), pack(i, r!))
  })
})
test('with a third of the messages lost the tables still agree', () => {
  const r = dice(99),
    k = kitchen({lose: () => r() < 0.34}),
    a = k.join(),
    b = k.join(),
    c = k.join()
  start(k)
  k.run(25_000)
  const {
    hosts: [host, ...more],
  } = k
  assert.deepEqual(more, [], 'one host, even if it had to change')
  host.table.flies.forEach((r, i) => {
    if (k.t - host.table.round.start - r!.t > 6000)
      for (const p of [a, b, c]) assert.deepEqual(pack(i, p.table.flies[i]!), pack(i, r!))
  })
})
test('when the host drops the next one takes over and the round goes on', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join(),
    c = k.join()
  start(k)
  k.run(8000)
  const {round} = b.table,
    was = b.table.flies.map((r, i) => pack(i, r!))
  k.leave(a)
  k.run(400)
  assert.deepEqual(k.hosts, [b])
  assert.deepEqual(b.table.round, round)
  assert.ok(
    b.table.flies.filter((r, i) => String(pack(i, r!)) === String(was[i])).length > COUNT - 5,
    'the flies stay where they were',
  )
  k.run(1500)
  assert.equal(c.table.host, b.id)
  const i = still(c)
  Object.assign(c.person, {at: c.table.flies[i]!.home, air: true})
  c.table.bite(i, k.t)
  k.run(900)
  assert.deepEqual(c.won, [i], 'the new host settles catches')
})
test('a host that falls asleep is replaced, and does not take the table back when it wakes', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join()
  start(k)
  k.run(3000)
  a.asleep = true
  k.run(SILENT + 800)
  assert.ok(b.table.hosting())
  a.asleep = false
  k.run(1500)
  assert.deepEqual(k.hosts, [b])
  assert.equal(a.table.host, b.id)
  b.person.away = true
  k.run(300)
  assert.deepEqual(k.hosts, [a])
  b.person.away = false
  k.run(3000)
  assert.deepEqual(k.hosts, [a])
})
test('the swatter gets impatient with each of them by the time that one has been alive', () => {
  const k = kitchen(),
    a = k.join()
  let t = 0
  const roam = () => {
    a.person.at = [Math.sin((t += 0.01)) * 0.5, 0.005, 0]
  }
  start(k)
  k.run(100_000, roam)
  assert.equal(a.table.strike, null, 'nobody who moves is hit')
  const b = k.join({at: [0.2, 0.005, 0.1]}),
    came = k.t
  let first = 0
  k.run(30_000, () => {
    roam()
    if (a.table.strike && !first) first = k.t
  })
  assert.equal(a.table.strike!.who, b.id)
  assert.ok(first - came >= CALM && first - came < CALM + 1500, `after ${first - came} ms`)
  assert.ok(a.table.strike!.speed < 1.2, 'and it is slow at first')
  b.person.life = 2
  const n = a.table.strike!.n,
    again = k.t
  first = 0
  k.run(CALM - 100, roam)
  assert.equal(a.table.strike!.n, n)
  k.run(3000, () => {
    roam()
    if (a.table.strike!.n > n && !first) first = k.t
  })
  assert.ok(first > again + CALM - 50)
  a.person.hunting = false
  k.run(20_000)
  a.person.at = [0, 0.005, 0]
  const m = a.table.strike!.n
  a.person.hunting = true
  b.person.hunting = false
  k.run(3000)
  assert.equal(a.table.strike!.n, m)
})
test('for one that is out of sight the host strikes blind, and everybody knows at once where', () => {
  const roof = (at: Point) => Math.hypot(at[0] - 0.2, at[2] - 0.1) < 0.05,
    search: Searcher = (s, dt, covered, ready, at, seen, free) => {
      const next = look(s.left ? (s as Search) : Object.assign(s, untried()), dt, covered, ready, () =>
        places(at, seen, {random: dice(3), free}),
      )
      return next && {...next, top: 0.04, speed: BLIND}
    }
  const k = kitchen({exposed: at => !roof(at), search}),
    a = k.join(),
    b = k.join({at: [0.2, 0.005, 0.1]}),
    came = k.t
  let t = 0
  const seen: Glimpse[] = [],
    heard: Glimpse[] = []
  const roam = () => {
    a.person.at = [Math.sin((t += 0.01)) * 0.5, 0.005, -0.3]
    for (const [p, all] of [
      [a, seen],
      [b, heard],
    ] as [Guest, Glimpse[]][]) {
      const w = p.table.strike
      if (w && all.at(-1)?.n !== w.n) all.push({...w, now: k.t, blind: !!w.locked})
    }
  }
  start(k)
  k.run(30_000, roam)
  assert.ok(seen.length >= 3, seen.length + ' blows')
  assert.ok(seen[0].now - came >= CALM, 'not before it had time to look round')
  for (const w of seen) {
    assert.equal(w.who, b.id)
    assert.ok(w.blind)
    assert.deepEqual(w.at, w.locked)
    assert.equal(w.speed, BLIND)
  }
  assert.deepEqual(
    heard.map(w => [w.n, w.blind, w.at]),
    seen.slice(0, heard.length).map(w => [w.n, true, w.at]),
    'the one it is for knows from the first message on',
  )
  const {hover, lock} = swatTimes(BLIND)
  assert.ok(seen[1].now - seen[0].now > hover + lock + 575, 'one after the other')
  assert.ok(seen[2].now - seen[0].now < 6000, 'and without a rest')
  const c = k.join({at: [0.2, 0.005, 0.2], learning: true}),
    n = seen.length
  k.run(20_000, roam)
  assert.ok(seen.length > n)
  for (const w of seen.slice(n))
    if (Math.hypot(w.at[0] - 0.2, w.at[2] - 0.1) > 0.03)
      assert.ok(Math.hypot(w.at[0] - 0.2, w.at[2] - 0.2) >= 0.25, w.at.join(' '))
  assert.equal(c.table.strike!.n, a.table.strike!.n)
})
test('a correction of the clock does not hold up the search', () => {
  for (const jump of [-20_000, 20_000]) {
    let asked = 0
    const search = () => {
        asked++
        return null
      },
      k = kitchen({exposed: () => false, search}),
      a = k.join({at: [0.2, 0.005, 0.1]})
    start(k)
    k.run(1000)
    const before = asked
    assert.ok(before > 3)
    a.table.shift(jump)
    k.skip(jump)
    k.run(1000)
    assert.ok(asked - before > 3, `asked ${asked - before} times after ${jump} ms`)
  }
})
test('whoever runs out in the middle of the search gets a blow that follows', () => {
  let out = false
  const search: Searcher = (s, dt, covered, ready, at) => {
    const next = look(s.left ? (s as Search) : Object.assign(s, untried()), dt, covered, ready, () => places(at))
    return next && {...next, top: 0, speed: BLIND}
  }
  const k = kitchen({exposed: () => out, search}),
    a = k.join({at: [0.2, 0.005, 0.1]})
  start(k)
  k.run(40_000, () => {
    if (a.table.strike && !out) {
      out = true
      a.person.at = [0.3, 0.005, 0.1]
    }
  })
  assert.ok(out)
  const all: [locked: boolean, t: number][] = []
  out = false
  a.person.life = 2
  let last = a.table.strike!.n,
    ran = 0
  k.run(CALM + 14_000, () => {
    const w = a.table.strike!
    if (w.n !== last) {
      last = w.n
      all.push([!!w.locked, k.t])
      if (!ran) {
        ran = k.t
        out = true
      }
    }
  })
  assert.deepEqual(
    all.slice(0, 2).map(x => x[0]),
    [true, false],
  )
  const {hover, lock} = swatTimes(BLIND),
    took = all[1][1] - ran
  assert.ok(took > hover + lock + 575, `the one on its way was cut short after ${took} ms`)
  assert.ok(took < hover + lock + 575 + 900, `after ${took} ms`)
})
test('the swatter waits for whoever is still learning, whoever hosts', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join({at: [0.2, 0.005, 0.1], learning: true})
  let t = 0,
    first = 0
  const roam = () => {
    a.person.at = [Math.sin((t += 0.01)) * 0.5, 0.005, 0]
    if (a.table.strike && !first) first = k.t
  }
  start(k)
  assert.deepEqual(k.hosts, [a])
  k.run(5000, roam)
  const i = b.table.guiding(b.id)
  assert.ok(i >= 0, 'it knows which fly sits there for it')
  assert.equal(a.table.guiding(b.id), i)
  assert.deepEqual(b.table.flies[i]!.home, [0.35, 0.004, 0.1])
  assert.equal(b.table.guiding(a.id), -1)
  k.run(35_000, roam)
  assert.equal(a.table.strike, null)
  b.person.learning = false
  const now = k.t
  k.run(CALM + 3000, roam)
  assert.equal(a.table.strike!.who, b.id)
  assert.ok(first - now >= CALM - 50, `after ${first - now} ms`)
  assert.ok(a.table.strike!.speed < 0.9, 'and it is slow at first')
  assert.equal(b.table.guiding(b.id), -1)
  const s: Report = {
    t: 5,
    at: [0, 0, 0],
    q: [0, 0, 0, 1],
    mode: 'ground',
    flight: 0,
    crouch: 0,
    ready: 0,
    here: true,
    flat: false,
    away: false,
    over: false,
    score: 0,
    run: 1,
    caught: 0,
    colour: 1,
  }
  for (const learning of [true, false]) assert.equal(unpackState(packState({...s, learning}), 5)!.learning, learning)
  assert.equal(unpackState(packState(s), 5)!.learning, false)
})
test('where a beginner looks travels along, and the relay and older versions notice nothing', () => {
  const s: Report = {
      t: 5,
      at: [0, 0, 0],
      q: [0.5, -0.5, 0.5, 0.5],
      mode: 'ground',
      flight: 0,
      crouch: 0,
      ready: 0,
      here: true,
      flat: false,
      away: false,
      over: false,
      score: 0,
      run: 1,
      caught: 0,
      colour: 1,
    },
    plain = unpackState(packState(s), 5)!
  assert.equal(plain.look, null)
  for (let look = -3.2; look < 3.2; look += 0.05)
    for (const q of [s.q, [0, 0.6, 0, 0.8], [0.1, -0.7, 0.7, 0.1]]) {
      const row = packState({...s, q, look}),
        got = unpackState(row, 5)!,
        size = Math.hypot(...row.slice(4, 8)),
        whole = unpackState(packState({...s, q}), 5)!
      assert.ok(
        Math.abs(Math.atan2(Math.sin(got.look! - look), Math.cos(got.look! - look))) < 0.09,
        look + ' came as ' + got.look,
      )
      assert.ok(size >= 900 && size <= 1100 && row.every(Number.isInteger), 'the relay refuses it')
      got.q.forEach((v, i) => assert.ok(Math.abs(v - whole.q[i]) < 0.002))
    }
})
test('a kitchen full of new players: whoever has a fly of its own knows it, and the messages stay short enough', () => {
  const k = kitchen(),
    all = Array.from({length: 12}, (_, i) => k.join({at: [i * 0.15 - 0.8, 0.005, (i % 2) * 0.3], learning: true}))
  k.run(12_000)
  const of = all.map(p => k.hosts[0].table.guiding(p.id)),
    own = of.filter(i => i >= 0)
  assert.ok(own.length > 4, own.length + ' have one')
  assert.equal(new Set(own).size, own.length, 'nobody shares')
  assert.deepEqual(
    all.map(p => p.table.guiding(p.id)),
    of,
  )
})
test('no recording ends under the swatter right next to somebody who is still learning', () => {
  for (const [learning, at, falls] of [
    [true, [0.15, 0.005, 0.2], 0],
    [true, [0.6, 0.005, 0.2], 1],
    [false, [0.15, 0.005, 0.2], 1],
  ] as [learning: boolean, at: Point, falls: number][]) {
    const k = createTable({
        random: dice(3),
        send() {},
        seat: i => ({home: [i * 0.05 - 0.8, 0.004, -0.4], up: [0, 1, 0]}),
        cast: () => ({catches: [], blows: [{by: 9e8, t: 9000, at: [0.1, 0.004, 0.2]}]}),
      }),
      all: Hunter[] = [
        {id: 1, life: 1, away: false, hunting: true, learning, at, speed: 0, air: false, level: 1},
        {id: 9e8, recorded: true, hunting: true, at: [0.1, 0.004, 0.2], speed: 0, air: false, level: 1},
      ]
    let t = 1e6,
      n = 0
    k.arrive(1, [], t)
    k.step((t += 16), all.slice(0, 1))
    for (const end = t + 10_000; t < end;) {
      k.step((t += 16), all)
      if (k.strike?.who === 9e8) n = 1
    }
    assert.equal(n, falls, JSON.stringify([learning, at]))
  }
})
test('somebody new always has a fly in plain sight, which puts up with more', () => {
  const spots: Point[] = [
    [0.2, 0.004, 0.1],
    [0.25, 0.004, 0.05],
  ]
  let asked = 0
  const k = createTable({
    random: dice(3),
    send() {},
    ahead: () => ({home: spots[asked++ % 2], up: [0, 1, 0]}),
    seat: (i, how, away, was, goal) => ({home: goal?.home || [i * 0.05 - 0.8, 0.004, -0.4], up: [0, 1, 0]}),
  })
  let t = 1e6
  const me: Hunter = {
      id: 1,
      life: 1,
      away: false,
      hunting: true,
      learning: true,
      at: [0.1, 0.005, 0.2],
      speed: 0,
      air: false,
      level: 1,
    },
    run = (ms: number) => {
      for (const end = t + ms; t < end;) k.step((t += 16), [me])
    },
    there = (at: Point) => k.flies.filter(r => r!.kind !== CAUGHT && String(r!.home) === String(at)).length
  k.arrive(1, [], t)
  run(16)
  assert.equal(there(spots[0]), 1, 'it sits there from the start')
  run(30_000)
  assert.equal(there(spots[0]), 1)
  assert.equal(asked, 1, 'and stays')
  const bot: Hunter = {
    id: 9e8,
    life: 1,
    recorded: true,
    hunting: true,
    at: [0.2, 0.005, 0.12],
    speed: 0.3,
    air: false,
    level: 1,
  }
  for (let n = 0; n < 60; n++) k.step((t += 16), [me, bot])
  assert.equal(there(spots[0]), 1, 'also when a recorded rival runs past')
  assert.equal(asked, 1)
  Object.assign(me, {at: [0.2, 0.005, 0.16], speed: 0.2})
  run(420)
  assert.equal(there(spots[0]), 1)
  me.learning = false
  run(300)
  assert.equal(there(spots[0]), 0)
  Object.assign(me, {life: 2, learning: true, at: [0.1, 0.005, 0.2], speed: 0})
  run(4000)
  assert.equal(there(spots[1]), 1, 'the next life has one as well')
  me.learning = false
  run(60_000)
  assert.equal(asked, 2, 'nobody else gets one')
})
test('a novice keeps getting flies in plain sight after the first catch, and so does anybody who goes without for long', () => {
  const near: Point = [0.2, 0.004, 0.1],
    build = () => {
      let asked = 0
      const k: Table & {way?: Point | null} = createTable({
        random: dice(3),
        send() {},
        ahead: (at, way) => {
          asked++
          k.way = way
          return {home: near, up: [0, 1, 0]}
        },
        seat: (i, how, away, was, goal) => ({home: goal?.home || [i * 0.05 - 0.8, 0.004, -0.4], up: [0, 1, 0]}),
      })
      return {
        k,
        get asked() {
          return asked
        },
      }
    }
  const me = (more: Partial<Hunter>): Hunter => ({
    id: 1,
    life: 1,
    away: false,
    hunting: true,
    learning: false,
    at: [0.1, 0.005, 0.2],
    speed: 0,
    air: false,
    level: 1,
    way: [0, 0, -1],
    ...more,
  })
  const at = 1e6,
    there = (k: Table) => k.flies.filter(r => r!.kind !== CAUGHT && String(r!.home) === String(near)).length
  {
    const n = build(),
      p = me({novice: true, caught: 1})
    let t = at
    const run = (ms: number) => {
      for (const end = t + ms; t < end;) n.k.step((t += 16), [p])
    }
    n.k.arrive(1, [], t)
    run(4000)
    assert.equal(there(n.k), 1)
    assert.deepEqual(n.k.way, [0, 0, -1], 'the way it looks')
    assert.ok(n.k.guiding(1) >= 0)
    Object.assign(p, {at: [0.2, 0.005, 0.16], speed: 0.2})
    run(420)
    assert.equal(there(n.k), 1, 'it puts up with more')
    Object.assign(p, {novice: false, caught: 3})
    run(300)
    assert.equal(there(n.k), 0)
    assert.equal(n.k.guiding(1), -1)
  }
  {
    const n = build(),
      p = me({caught: 5})
    let t = at
    const run = (ms: number) => {
      for (const end = t + ms; t < end;) n.k.step((t += 16), [p])
    }
    n.k.arrive(1, [], t)
    run(DRY - 1000)
    assert.equal(n.asked, 0, 'not yet')
    p.caught = 6
    run(DRY - 1000)
    assert.equal(n.asked, 0, 'a catch starts it anew')
    run(4000)
    assert.ok(n.asked > 0)
    assert.ok(n.k.guiding(1) >= 0)
    p.caught = 7
    run(32)
    assert.equal(n.k.guiding(1), -1, 'and after a catch it is on its own again')
  }
  {
    const n = build(),
      p = me({novice: true, caught: 1})
    let t = at
    const run = (ms: number) => {
      for (const end = t + ms; t < end;) n.k.step((t += 16), [p])
    }
    n.k.arrive(1, [], t)
    run(4000)
    Object.assign(p, {at: [0.2, -0.03, 0.1], speed: 0.2, level: -1})
    run(20_000)
    assert.equal(there(n.k), 1, 'nobody is heard through the table')
  }
  {
    const n = build(),
      p = me({})
    let t = at
    n.k.arrive(1, [], t)
    for (const end = t + 3 * DRY; t < end;) n.k.step((t += 16), [p])
    assert.equal(n.asked, 0, 'whoever does not say what it caught, an older version, gets none')
  }
})
test('recorded rivals come while one is alone, one after the other, and not while somebody else is here', () => {
  const asked: number[] = [],
    k = createTable({
      send() {},
      seat: () => ({home: [0.4, 0.004, 0.3], up: [0, 1, 0]}),
      cast: at => {
        asked.push(Math.round(at))
        return {catches: [], blows: []}
      },
    })
  let t = 1e6
  const me: Hunter = {id: 1, life: 1, hunting: true, at: [9, 0, 9], speed: 0, air: false, level: 1},
    tape: Hunter = {id: 9e8, recorded: true, hunting: true, at: [0, 0, 0], speed: 0, air: false, level: 1},
    run = (ms: number, ...more: Hunter[]) => {
      for (const end = t + ms; t < end;) k.step((t += 16), [me, ...more])
    }
  k.arrive(1, [], t)
  run(16)
  assert.deepEqual(asked, [0], 'with the first fly')
  run(20_000, tape)
  assert.equal(asked.length, 1)
  run(VACANT - 100)
  assert.equal(asked.length, 1)
  run(200)
  assert.equal(asked.length, 2)
  assert.ok(Math.abs(asked[1] - 20_000 - VACANT) < 100)
  run(10_000, {...me, id: 2})
  assert.equal(asked.length, 2)
  me.hunting = false
  run(9000)
  assert.equal(asked.length, 2, 'nor in a pause')
  me.hunting = true
  run(100)
  assert.equal(asked.length, 3)
})
test('the swatter goes for whoever sits still, and all agree on where it lands', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join({at: [0.2, 0.005, 0.1]})
  start(k)
  let t = 0
  k.run(30_000, () => {
    a.person.at = [Math.sin((t += 0.01)) * 0.5, 0.005, 0]
  })
  const s = a.table.strike!
  assert.ok(s)
  assert.equal(s.who, b.id)
  assert.equal(b.table.strike!.n, s.n)
  a.table.lock(s.n, [0, 0, 0])
  assert.equal(s.locked, null, 'only the one it is after may say')
  b.table.lock(s.n, [0.21, 0, 0.12])
  k.run(200)
  assert.deepEqual(a.table.strike!.locked, [0.21, 0, 0.12])
})
test('the host stays under the limits of the server', () => {
  const k = kitchen(),
    all = Array.from({length: 12}, () => k.join())
  start(k)
  let n = 0
  const r = dice(5)
  k.run(40_000, () => {
    if (++n % 3) return
    for (const p of all) {
      p.person.at = [r() * 1.6 - 0.8, 0.005, r() * 0.8 - 0.4]
      p.person.speed = 0.2
    }
  })
  for (let s = 0; s < 40; s++)
    assert.ok(
      k.sent.filter(([t, id]) => id === 1 && t > 1_004_000 + s * 1000 && t <= 1_005_000 + s * 1000).length <= EVENTS,
    )
})
test('other spiders are drawn between places they were at', () => {
  const pose = (t: number, x: number, more?: Partial<Report>) =>
    unpackState(
      packState({
        t,
        at: [x, 0.005, 0],
        q: [0, 0, 0, 1],
        mode: 'ground',
        flight: 0,
        crouch: 0,
        ready: 0,
        here: true,
        flat: false,
        away: false,
        over: false,
        score: 100,
        run: 1,
        caught: 1,
        colour: 2,
        ...more,
      }),
      t + 40,
    )!
  assert.equal(
    packState({
      at: [0, 0, 0],
      q: [0, 0, 0, 1],
      mode: 'air',
      t: 5,
      flight: 0,
      crouch: 0,
      ready: 0,
      score: 0,
      run: 0,
      caught: 0,
      colour: 0,
    }).length,
    STATE,
  )
  const t0 = 1_764_800_000_000,
    a = pose(t0, 0.1)
  assert.equal(a.t, t0)
  assert.equal(a.colour, 2)
  assert.equal(a.here, true)
  const track = createTrack(),
    r = dice(3)
  let last: number | null = null,
    worst = 0
  const box: {at: number; p: Snapshot}[] = []
  for (let n = 0; n < 90; n++) if (n % 5) box.push({at: t0 + n * 66 + 90 + r() * 40, p: pose(t0 + n * 66, n * 0.0132)})
  for (let t = t0 + 200; t < t0 + 5500; t += 16) {
    while (box[0]?.at <= t) {
      const {p} = box.shift()!
      track.push(p, t)
    }
    const p = track.at(t)!
    if (t > t0 + 1500) {
      worst = Math.max(worst, Math.abs(p.at[0] - last!))
      assert.ok(p.speed < 0.3)
    }
    last = p.at[0]
  }
  assert.ok(worst < 0.0066, 'no jumps: at most twice the usual step, was ' + worst)
  assert.ok(track.lag >= LAG.least && track.lag <= LAG.most)
  const far = createTrack()
  far.push(pose(t0, 0), t0 + 50)
  far.push(pose(t0 + 66, 0.6), t0 + 116)
  assert.equal(far.at(t0 + 66 + far.lag - 5)!.cut, true, 'a new start is a cut, not a glide')
  assert.deepEqual(between([0, 0, 0, 1], [0, 0, 0, -1], 0.5).map(Math.abs), [0, 0, 0, 1])
  for (const bad of [null, [1], Array(STATE).fill('1'), [0, 9e9, ...Array<number>(STATE - 2).fill(0)]])
    assert.equal(unpackState(bad, 0), null)
})
test('the clock follows the least late message', () => {
  const c = createClock(1000),
    r = dice(4)
  assert.equal(c.set, false)
  assert.ok(Math.abs(c.hear(900_000, 50) - 898_950) < 1e-6)
  for (let n = 1; n < 200; n++) c.hear(900_000 + n * 50, 50 + n * 50 - 20 + r() * 80)
  const off = c.at(0) - 899_950
  assert.ok(off > 0 && off <= 20, 'off by ' + off)
})
test('only what the protocol allows gets in', () => {
  for (const bad of [
    '',
    '{',
    '[]',
    '{"t":"join"}',
    '{"t":"event","from":"1"}',
    '{"t":"snap","players":[]}',
    '{"t":"welcome","id":7}',
    '{"t":"what"}',
  ])
    assert.equal(read(bad), null)
  assert.deepEqual((read('{"t":"snap","time":5,"players":[["a",1,2],["!",3]]}') as Snap).players, [[10, [1, 2]]])
  assert.equal((read('{"t":"join","player":{"id":"z","name":"Mia"}}') as Join).player.id, 35)
  assert.equal(roomOf("Mia & Bo's table!"), 'mia-bo-s-table')
  assert.equal(worldOf("Mia & Bo's table!"), 'mia-bo-s-table-s')
  for (const all of ['', null, 'Kitchen', 'breakfast'])
    assert.equal(worldOf(all), OPEN + '-s', 'everybody is in the same one')
  assert.match(worldOf('ü'.repeat(80) + 'x'.repeat(80)), /^[a-z0-9-]{1,32}$/)
})
test('no ticket, no connection', async () => {
  const win: TicketWindow = {location: {search: '?room=x&mp=ws://127.0.0.1:1/v1/spider-simulator'}}
  win.parent = win
  assert.equal(await ticket(win), null, 'a shipped game takes no server from its address')
  assert.equal((await ticket(win, {dev: true}))!.server, 'ws://127.0.0.1:1/v1/spider-simulator')
  assert.equal(
    await ticket({location: {search: ''}, OWA: {realtime: {session: async () => ({server: 'http://x', ticket: 't'})}}}),
    null,
  )
  assert.equal(
    await ticket({
      location: {search: ''},
      OWA: {
        realtime: {
          session() {
            throw new Error('not signed in')
          },
        },
      },
    }),
    null,
  )
  let opened = 0
  const said: string[] = []
  await createWire({
    world: 'x',
    session: async () => null,
    on: {status: s => said.push(s), message() {}},
    open: () => {
      opened++
      return {} as Line
    },
  }).connect()
  assert.equal(opened, 0)
  assert.deepEqual(said, ['connecting', 'none'])
})
test('a missed arcade ticket at boot retries without reloading or opening two sockets', async t => {
  t.mock.timers.enable({apis: ['setTimeout']})
  const said: string[] = [],
    out: ClientMessage[] = []
  const socket: Line = {readyState: 1, send: data => out.push(JSON.parse(data) as ClientMessage), close() {}}
  let attempts = 0,
    opened = 0
  const wire = createWire({
    world: 'kitchen-s',
    hosted: true,
    session: async () => (++attempts === 1 ? null : {ticket: 'fresh', server: 'wss://example.test'}),
    open() {
      opened++
      return socket
    },
    on: {status: s => said.push(s), message() {}},
  })
  await wire.connect()
  assert.equal(opened, 0)
  t.mock.timers.tick(1000)
  await Promise.resolve()
  socket.onopen!()
  socket.onmessage!({data: JSON.stringify({t: 'welcome', id: '1', players: []})})
  t.mock.timers.tick(30000)
  assert.deepEqual(said, ['connecting', 'offline', 'connecting', 'online'])
  assert.equal(opened, 1)
  assert.equal((out[0] as Hello).ticket, 'fresh')
  wire.close()
})
test('arcade retries go on behind the hunt, and stop on teardown', async t => {
  t.mock.timers.enable({apis: ['setTimeout']})
  for (const stop of [true, false]) {
    const said: string[] = []
    let asked = 0
    const wire = createWire({
      world: 'kitchen-s',
      hosted: true,
      session: async () => {
        asked++
        return null
      },
      open() {
        assert.fail('no socket without a ticket')
      },
      on: {status: (s, room, alone) => said.push(alone ? 'alone' : s), message() {}},
    })
    await wire.connect()
    if (stop) wire.close()
    for (const delay of [1000, 2000, 4000, 8000, 60000]) {
      t.mock.timers.tick(delay)
      await Promise.resolve()
    }
    assert.deepEqual(
      said,
      stop
        ? ['connecting', 'offline']
        : ['connecting', 'offline', 'connecting', 'offline', 'connecting', 'offline', 'alone'],
    )
    assert.ok(stop ? asked === 1 : asked >= 6, 'asked ' + asked + ' times')
    wire.close()
  }
})
function relay(t: TestContext, how: Network) {
  t.mock.timers.enable({apis: ['setTimeout']})
  let clock = 0
  const said: string[] = [],
    heard: ServerMessage[] = [],
    sockets: Socket[] = [],
    net = {how}
  const wire = createWire({
    world: 'x',
    hosted: true,
    now: () => clock,
    session: async () => ({server: 'wss://a', ticket: 'owa1.a.b'}),
    on: {status: (s, room, alone) => said.push(alone ? 'alone' : s), message: m => heard.push(m)},
    open() {
      const s: Socket = {
        readyState: 0,
        sent: [],
        send(m) {
          this.sent.push(JSON.parse(m) as ClientMessage)
        },
        close() {
          if (this.readyState === 3) return
          this.readyState = 3
          this.onclose!({code: 1006})
        },
      }
      sockets.push(s)
      if (net.how === 'open')
        queueMicrotask(() => {
          s.readyState = 1
          s.onopen!()
          s.onmessage!({data: JSON.stringify({t: 'welcome', id: '7', room: 'kitchen-s', players: []})})
        })
      return s
    },
  })
  return {
    wire,
    said,
    heard,
    sockets,
    net,
    async pass(ms: number) {
      for (let n = 0; n < ms; n += 500) {
        clock += 500
        t.mock.timers.tick(500)
        for (let k = 0; k < 4; k++) await Promise.resolve()
      }
    },
  }
}
test('a dead line the browser does not report as closed is given up all the same, and only once', async t => {
  const r = relay(t, 'silent')
  await r.wire.connect()
  const dead = r.sockets[0]
  dead.close = () => {
    dead.readyState = 2
  }
  await r.pass(WELCOME + 1500)
  assert.equal(dead.readyState, 2)
  assert.equal(r.sockets.length, 2)
  r.net.how = 'open'
  dead.readyState = 3
  dead.onclose!({code: 1006})
  assert.equal(r.sockets.length, 2, 'its end is no news by then')
  await r.pass(WELCOME + 3000)
  assert.deepEqual(r.said, ['connecting', 'alone', 'online'])
  assert.equal(r.sockets.length, 3)
  r.wire.close()
})
test('who hunts alone tells the relay nothing but hello before it has let them in', async t => {
  const r = relay(t, 'silent')
  await r.wire.connect()
  const s = r.sockets[0]
  s.readyState = 1
  s.onopen!()
  await r.pass(PATIENCE)
  assert.ok(r.wire.alone)
  assert.equal(r.wire.state([1]), false)
  assert.deepEqual(
    s.sent.map(m => m.t),
    ['hello'],
  )
  s.onmessage!({data: JSON.stringify({t: 'welcome', id: '7', room: 'kitchen-s', players: []})})
  assert.ok(!r.wire.alone)
  assert.equal(r.wire.state([1]), true)
  assert.deepEqual(
    s.sent.map(m => m.t),
    ['hello', 'state'],
  )
  r.wire.close()
})
test('a network that swallows the connection does not keep anybody from hunting', async t => {
  const r = relay(t, 'silent')
  await r.wire.connect()
  await r.pass(PATIENCE - 500)
  assert.deepEqual(r.said, ['connecting'])
  await r.pass(500)
  assert.deepEqual(r.said, ['connecting', 'alone'])
  assert.deepEqual(r.heard, [{t: 'welcome', id: 1, room: OPEN, players: []}])
  assert.ok(r.wire.clock.set)
  assert.ok(r.wire.alone)
  assert.equal(r.wire.event({k: 'b'}), true)
  assert.equal(r.sockets[0].sent.length, 0, 'nobody is there to hear it')
  await r.pass(WELCOME + 2000)
  assert.equal(r.sockets[0].readyState, 3, 'it hangs up')
  assert.equal(r.sockets.length, 2, 'and tries again')
  assert.deepEqual(r.said, ['connecting', 'alone'], 'without a word')
  r.net.how = 'open'
  await r.pass(WELCOME + 3000)
  assert.deepEqual(r.said, ['connecting', 'alone', 'online'])
  assert.equal((r.heard.at(-1) as Welcome).id, 7)
  assert.ok(!r.wire.alone)
  r.wire.close()
})
test('a line that breaks leaves the hunt running, and the way back is short', async t => {
  const r = relay(t, 'open')
  await r.wire.connect()
  await r.pass(500)
  assert.deepEqual(r.said, ['connecting', 'online'])
  await r.pass(PATIENCE * 2)
  assert.deepEqual(r.said, ['connecting', 'online'], 'it is there, so nothing opens without it')
  r.sockets[0].close()
  assert.deepEqual(r.said, ['connecting', 'online', 'offline', 'alone'], 'at once: no frame is drawn in between')
  await r.pass(1500)
  assert.deepEqual(r.said.slice(4), ['online'])
  r.wire.close()
})
test('a full kitchen opens for one until there is room, a newer tab or version ends it', async t => {
  for (const [code, end] of [
    [4503, 'alone'],
    [4409, 'elsewhere'],
    [4426, 'refused'],
  ] as [code: number, end: string][]) {
    const r = relay(t, 'silent')
    await r.wire.connect()
    r.sockets[0].readyState = 3
    r.sockets[0].onclose!({code})
    assert.equal(r.said.at(-1), end)
    await r.pass(29_000)
    assert.equal(r.sockets.length, 1)
    await r.pass(2000)
    assert.equal(r.sockets.length, end === 'alone' ? 2 : 1, String(code))
    assert.equal(r.said.at(-1), end)
    r.wire.close()
    t.mock.timers.reset()
  }
})
test('says hello the way the server wants it, and holds back before the limit', async () => {
  const out: ClientMessage[] = [],
    said: string[] = []
  let t = 0
  const socket: Line = {readyState: 1, send: m => out.push(JSON.parse(m) as ClientMessage), close() {}},
    w = createWire({
      world: 'x',
      session: async () => ({server: 'wss://a', ticket: 'owa1.a.b'}),
      now: () => t,
      open: () => socket,
      on: {status: s => said.push(s), message() {}},
    })
  await w.connect()
  socket.onopen!()
  assert.deepEqual(out, [{t: 'hello', v: 1, ticket: 'owa1.a.b', world: 'x', profile: {}}])
  for (let i = 0; i < 40; i++) w.event({k: 'x'})
  assert.equal(out.length, 1 + EVENTS)
  t = 1001
  assert.ok(w.event({k: 'x'}))
  socket.onclose!({code: 4409})
  assert.equal(said.at(-1), 'elsewhere')
})
test('somebody who leaves the page hangs up, and comes back when the page does', async () => {
  const said: string[] = []
  let opened = 0
  const open = (): Line => {
    opened++
    return {
      readyState: 1,
      send() {},
      close() {
        this.readyState = 3
        this.onclose!({code: 1005})
      },
    }
  }
  const w = createWire({
    world: 'x',
    session: async () => ({server: 'wss://a', ticket: 'owa1.a.b'}),
    open,
    on: {status: s => said.push(s), message() {}},
  })
  await w.connect()
  w.leave()
  assert.equal(w.online, false)
  assert.equal(said.at(-1), 'offline')
  await new Promise(r => setTimeout(r, 1150))
  assert.equal(opened, 2)
  assert.equal(w.online, true)
  w.close()
})
test('if the next in line is frozen too, someone else hosts', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join(),
    c = k.join()
  start(k)
  a.asleep = b.asleep = true
  k.run(SILENT * 2 + 800)
  assert.ok(c.table.hosting())
  b.asleep = false
  k.run(1500)
  assert.ok(!b.table.hosting())
  assert.equal(b.table.host, c.id)
})
test('two who come in at once end up with one host, and the same flies', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join()
  b.table.arrive(b.id, [], k.t)
  assert.equal(k.hosts.length, 2)
  k.run(2000)
  same(a, b)
  assert.deepEqual(k.hosts, [a])
  assert.deepEqual(b.table.round, a.table.round)
})
test('a world begun alone gives way to the one that is there', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join({at: [0.3, 0.005, 0]})
  b.table.arrive(b.id, [], k.t)
  b.table.step(k.t, [b.person])
  assert.equal(b.table.round.n, 1)
  k.run(3000, () => {})
  start(k)
  k.run(1500)
  b.table.arrive(b.id, [a.id], k.t)
  a.table.greet()
  k.run(600)
  assert.deepEqual(b.table.round, a.table.round)
  assert.deepEqual(k.hosts, [a])
  same(a, b)
})
test('back from a lost connection, nobody keeps flies that only they had', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join(),
    at: Point = [0.3, 0.005, 0]
  start(k)
  k.run(9000)
  b.table.arrive(b.id, [], k.t)
  let t = k.t
  for (; t < k.t + 12_000; t += 16) {
    for (const r of b.table.flies) if (r && r.kind !== CAUGHT) at.splice(0, 3, ...r.home)
    b.table.step(t, [{...b.person, at: [...at], speed: 1}])
  }
  k.all.delete(b.id)
  k.run(t - k.t)
  k.all.set(b.id, b)
  assert.ok(b.table.flies.some((r, i) => r!.v > a.table.flies[i]!.v))
  b.person.at = [9, 0, 9]
  b.table.arrive(b.id, [a.id], k.t)
  a.table.greet()
  k.run(1200)
  assert.deepEqual(k.hosts, [a])
  assert.deepEqual(b.table.round, a.table.round)
  a.table.flies.forEach((r, i) => {
    if (k.t - a.table.round.start - r!.t > 400) assert.deepEqual(pack(i, b.table.flies[i]!), pack(i, r!))
  })
})
test('who takes over before hearing of every fly lets new ones in for the rest', () => {
  const k = kitchen(),
    a = k.join()
  start(k)
  k.run(9000)
  const b = k.join()
  k.run(70)
  const known = b.table.flies.filter(Boolean).length
  assert.ok(known > 0 && known < COUNT, known + ' flies')
  k.leave(a)
  k.run(6000)
  assert.ok(b.table.hosting())
  assert.equal(b.table.round.n, 1)
  assert.equal(b.table.flies.filter(Boolean).length, COUNT)
})
const hide = (k: Kitchen, p: Guest) => {
    p.person.away = true
    k.run(16)
    p.asleep = true
  },
  back = (p: Guest) => {
    p.person.away = p.asleep = false
  }
test('who comes back from another tab joins the kitchen that is running, and does not bring back the old one', () => {
  const k = kitchen(),
    a = k.join()
  start(k)
  for (let n = 0; n < 3; n++) {
    hide(k, a)
    k.run(1500)
    back(a)
    k.run(1500)
  }
  assert.ok(a.table.term > 1)
  hide(k, a)
  k.run(3000)
  const b = k.join()
  k.run(6000)
  const {start: begun} = b.table.round
  assert.deepEqual(k.hosts, [b])
  back(a)
  k.run(5000, () => assert.equal(b.table.round.start, begun, 'the kitchen of the one who is hunting stays'))
  assert.equal(a.table.round.start, begun)
  assert.deepEqual(k.hosts, [b])
})
test('who watched from the menu while the host changed joins the kitchen that is running', () => {
  const k = kitchen(),
    a = k.join(),
    c = k.join({}, true)
  start(k)
  for (let n = 0; n < 3; n++) {
    hide(k, a)
    k.run(1500)
    back(a)
    k.run(1500)
  }
  assert.equal(c.table.host, a.id)
  k.leave(a)
  k.run(1000)
  const b = k.join()
  k.run(6000)
  const {start: begun} = b.table.round
  assert.ok(b.table.term < 3)
  c.menu = false
  k.run(5000, () => assert.equal(b.table.round.start, begun))
  assert.equal(c.table.round.start, begun)
  assert.deepEqual(k.hosts, [b])
})
test('who hosts again after a lost connection does not judge by bites from before', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join()
  start(k)
  k.run(3000)
  k.leave(a)
  a.table.arrive(a.id, [], k.t)
  let t = k.t
  const alone = (ms: number) => {
      for (const end = t + ms; t < end;) a.table.step((t += 16), [a.person])
    },
    ate = new Set<string>()
  for (let n = 0; n < 12; n++) {
    const i = a.table.flies.findIndex(r => r && r.kind !== CAUGHT && t > a.table.round.start + r.t + r.dur)
    a.person.at = a.table.flies[i]!.home
    ate.add(i + '.' + a.table.flies[i]!.v)
    a.table.bite(i, t)
    alone(250)
    a.person.at = [9, 0, 9]
    alone(900)
  }
  assert.equal(a.won.length, 12)
  k.run(t - k.t)
  a.table.arrive(a.id, [b.id], k.t)
  k.all.set(a.id, a)
  b.table.greet()
  k.run(1500)
  assert.deepEqual(k.hosts, [b])
  const c = k.join()
  k.run(500)
  k.leave(b)
  k.run(1500)
  assert.deepEqual(k.hosts, [a])
  let same = 0
  for (let n = 0; n < 4000 && same < 3; n++) {
    k.run(50)
    const i = c.table.flies.findIndex(
      (r, i) => r && r.kind !== CAUGHT && k.t > c.table.round.start + r.t + r.dur + 200 && ate.has(i + '.' + r.v),
    )
    if (i < 0) continue
    ate.delete(i + '.' + c.table.flies[i]!.v)
    same++
    c.person.at = c.table.flies[i]!.home
    const {length} = c.won
    c.table.bite(i, k.t)
    k.run(700)
    assert.equal(c.won.length, length + 1, 'lost to a bite from before')
    c.person.at = [9, 0, 9]
  }
  assert.ok(same > 0)
})
const claims: Record<string, (k: Kitchen, a: Guest) => Omit<BeatEvent, 'k'>> = {
  'a number nobody can top': (k, a) => ({h: 1e15, n: 1, s: a.table.round.start, f: []}),
  'the highest number there is': (k, a) => ({h: 1e6, n: 1, s: a.table.round.start, f: []}),
  'a kitchen that begins in years': (k, a) => ({h: a.table.term + 5, n: 1, s: k.t + 1e12, f: []}),
  'one that began long ago': (k, a) => ({h: a.table.term + 5, n: 1e6, s: 0, f: []}),
  'everything at its largest': () => ({h: 1e15, n: 1e15, s: 1e15, f: []}),
  'flies that never land': (k, a) => ({
    h: a.table.term + 5,
    n: 1,
    s: a.table.round.start,
    f: a.table.flies.map((r, i) => pack(i, {...r!, v: 9e8, kind: FLY, t: 9e8, dur: 9e8})),
  }),
  'flies with the highest number': (k, a) => ({
    h: a.table.term + 5,
    n: 1,
    s: a.table.round.start,
    f: a.table.flies.map((r, i) => pack(i, {...r!, v: 1e6})),
  }),
  'a swatter with the highest number': (k, a) => ({
    h: a.table.term + 5,
    n: 1,
    s: a.table.round.start,
    f: [],
    w: [1e9, 1, 9e8, 100, 0, 0, 0, 0],
  }),
}
for (const [what, bad] of Object.entries(claims))
  test('nobody can break the kitchen for the others: ' + what, () => {
    const k = kitchen(),
      a = k.join(),
      b = k.join(),
      c = k.join(),
      d = k.join()
    start(k)
    k.run(4000)
    for (const p of [a, b, c]) p.table.hear(d.id, {k: 'b', ...bad(k, a)}, k.t)
    k.run(100)
    k.leave(d)
    k.run(9000)
    k.join()
    k.run(16_000)
    assert.equal(k.hosts.length, 1)
    const [h] = k.hosts
    for (const p of k.all.values()) {
      assert.ok(p.table.running(k.t), 'nothing runs')
      assert.deepEqual(p.table.round, h.table.round)
    }
    for (const p of k.all.values())
      h.table.flies.forEach((r, i) => {
        assert.ok(r && r.t < k.t - h.table.round.start + 1000 && r.dur < 10_000, 'a fly that never lands')
        if (k.t - h.table.round.start - r!.t > 700) assert.deepEqual(pack(i, p.table.flies[i]!), pack(i, r!))
      })
    k.leave(h)
    k.run(2500)
    assert.equal(k.hosts.length, 1)
    for (const p of k.all.values()) p.person.at = [0.2, 0.005, 0.1]
    k.run(40_000)
    const seen = [...k.all.values()].map(p => p.table.strike?.n)
    assert.ok(seen[0]! > 0 && seen[0]! <= 1e6 && new Set(seen).size === 1, 'swatters ' + seen)
  })
test('a bad swatter is refused at once, and flies with the highest number do not outlast a lost connection', () => {
  const k = kitchen(),
    a = k.join(),
    b = k.join(),
    d = k.join()
  start(k)
  k.run(4000)
  const {start: begun} = a.table.round,
    say = (p: Guest, more: Partial<BeatEvent>) =>
      p.table.hear(d.id, {k: 'b', h: a.table.term + 5, n: 1, s: begun, f: [], ...more}, k.t)
  const was = a.table.strike
  for (const w of [
    [1e9, 1, 100, 100, 0, 0, 0, 0],
    [5, 1, 9e8, 100, 0, 0, 0, 0],
    [0, 1, 100, 100, 0, 0, 0, 0],
  ] as PackedBlow[]) {
    say(a, {w})
    assert.equal(a.table.strike, was)
  }
  say(a, {w: [7, 1, k.t - begun + 120, 100, 0, 0, 0, 0]})
  assert.equal(a.table.strike!.n, 7)
  say(b, {f: b.table.flies.map((r, i) => pack(i, {...r!, v: 1e6}))})
  assert.equal(b.table.flies[3]!.v, 1e6)
  k.leave(d)
  k.leave(a)
  k.leave(b)
  b.table.arrive(b.id, [], k.t)
  k.all.set(b.id, b)
  b.person.at = [0.3, 0.005, 0]
  const c = k.join()
  k.run(25_000)
  assert.deepEqual(k.hosts, [b])
  b.table.flies.forEach((r, i) => {
    assert.ok(r!.v < 1e3)
    if (k.t - b.table.round.start - r!.t > 700) assert.deepEqual(pack(i, c.table.flies[i]!), pack(i, r!))
  })
})

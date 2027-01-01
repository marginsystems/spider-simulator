import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {
  createTape,
  encode,
  decode,
  createReel,
  aside,
  borrow,
  bots,
  keep,
  stamp,
  REV,
  LONG,
  SHORT,
} from '../src/net/tape.ts'
import {createTable, COUNT, CAUGHT, FLY, VACANT, swatTimes} from '../src/net/table.ts'
import {shape} from '../tools/table.ts'
import type {Errand} from '../src/net/seats.ts'
import type {Blow, FlyRecord, Goal, Hunter, TableSetup} from '../src/net/table.ts'
import type {Bitten, Filmed, Recording, Shelf} from '../src/net/tape.ts'
import type {Point} from '../src/net/track.ts'
import type {TableEvent} from '../src/net/wire.ts'

interface Plan {
  long?: number
  catches?: [at: number, where: Point][]
  swatted?: boolean
  flights?: Record<number, Partial<Bitten>>
}

const V = T.Vector3,
  still = {airTime: 0, flight: 0.1, landing: 0, charging: false, ready: 0}
const spider = (): Filmed => ({
  mode: 'ground',
  pos: new V(-0.245, 0.004, 0.335),
  orientation: new T.Quaternion(),
  ...still,
})
const fly = (at: Point, more: Partial<Bitten> = {}): Bitten => ({
  trip: 1,
  home: new V(...at),
  up: new V(0, 1, 0),
  from: new V(),
  arch: 0.07,
  time: 1,
  fled: false,
  ...more,
})
function played({
  long = 76,
  catches = [
    [5, [0, 0.004, 0.2]],
    [12, [0.2, 0.004, 0.1]],
    [30, [0.3, 0.004, -0.1]],
    [31, [-0.3, 0.004, -0.2]],
  ],
  swatted = false,
  flights = {},
}: Plan = {}) {
  const p = spider(),
    tape = createTape(p, () => 0.5)
  tape.start()
  let next = 0
  for (let t = 1 / 60; t < long; t += 1 / 60) {
    const c = catches[next]
    if (c) p.pos.lerp(new V(...c[1]), Math.min(1, 1 / 60 / Math.max(1 / 60, c[0] - t)))
    p.mode = c && c[0] - t < 0.2 ? 'air' : 'ground'
    tape.step(1 / 60)
    if (c && t >= c[0]) {
      tape.caught(tape.bite(fly(c[1], flights[next])), 100 * (next + 1))
      next++
    }
  }
  return tape.end(swatted)
}

test('a round fits in a small text and comes out the same', () => {
  const was = played({
      flights: {
        2: {trip: 0.5, from: new V(0.1, 0.004, -0.1), home: new V(0.5, 0.004, -0.1), time: 0.9, arch: 0, fled: true},
      },
    })!,
    text = encode(was),
    got = decode(text)!
  assert.ok(text.length < 40_000, text.length + ' characters')
  assert.match(text, /^[A-Za-z0-9_-]+$/)
  assert.notEqual(text.length % 4, 1)
  assert.equal(got.id, was.id)
  assert.equal(got.swatted, false)
  assert.equal(got.steps.length, was.steps.length)
  assert.equal(got.catches.length, 4)
  got.steps.forEach((s, i) => {
    const w = was.steps[i]
    assert.ok(Math.abs(s.t - w.t) <= 8, 'time')
    assert.equal(s.mode, w.mode)
    s.at.forEach((v, n) => assert.ok(Math.abs(v - w.at[n]) < 1e-4))
    s.q.forEach((v, n) => assert.ok(Math.abs(v - w.q[n]) < 0.01))
  })
  got.catches.forEach((c, i) => {
    const w = was.catches[i]
    assert.ok(Math.abs(c.t - w.t) <= 2)
    assert.equal(c.points, w.points)
    assert.equal(c.sits, w.sits)
    assert.equal(c.fled, w.fled)
    assert.ok(Math.abs(c.trip - w.trip) < 1e-3)
    c.home.forEach((v, n) => assert.ok(Math.abs(v - w.home[n]) < 1e-4))
  })
})
test('only a real round is kept', () => {
  assert.equal(
    played({
      catches: [
        [5, [0, 0.004, 0.2]],
        [9, [0.1, 0.004, 0.2]],
      ],
    }),
    null,
    'two flies',
  )
  assert.equal(played({long: 15}), null, 'left at once')
  assert.equal(played({long: 15, swatted: true}), null, 'swatted at once')
  const left = played({long: 50})!
  assert.ok(!left.swatted)
  assert.equal(decode(encode(left))!.catches.length, 4, 'who leaves early hunted all the same')
  const flat = played({long: 50, swatted: true})!
  assert.ok(flat.swatted)
  assert.ok(decode(encode(flat))!.swatted)
  const long = played({long: 200, swatted: true})!
  assert.ok(!long.swatted, 'the swatter came after what is on the recording')
  assert.ok(long.steps.at(-1)!.t <= LONG)
})
test('a recording with anything off is not used', () => {
  const text = encode(played()!),
    raw = Buffer.from(text, 'base64url'),
    broken = (at: number, v: number) => {
      const b = Buffer.from(raw)
      b[at] = v
      return b.toString('base64url')
    },
    steps = raw.readUInt16BE(6),
    first = 10 + steps * 14
  assert.ok(decode(text))
  for (const bad of [
    null,
    7,
    '',
    'AAAA',
    '!!',
    text.slice(0, -8),
    text + 'AAAA',
    'A'.repeat(70_000),
    broken(0, 9),
    broken(1, 3),
    broken(7, raw[7] ^ 1),
    broken(9, 0),
    broken(10 + 11, 7),
    broken(first + 4, 250),
    broken(first + 2, 255),
  ])
    assert.equal(decode(bad), null)
  const early = Buffer.from(raw)
  early.writeUInt16BE(30_000, first)
  assert.equal(decode(early.toString('base64url')), null, 'catches out of order')
  let s = 5
  const dice = () => (s = (s * 16807) % 2147483647)
  for (let n = 0; n < 400; n++) {
    const b = Buffer.from(raw)
    for (let k = 0; k < 4; k++) b[dice() % b.length] = dice() % 256
    const got = decode(b.toString('base64url'))
    if (got) for (const step of got.steps) assert.ok([...step.at, ...step.q, step.t].every(Number.isFinite))
  }
})
test('it moves the way it did, and stays where it ended', () => {
  const {steps, catches} = played()!,
    reel = createReel(steps, () => 5000)
  assert.deepEqual(reel.at(4000).at, steps[0].at)
  for (const c of catches) assert.ok(new V(...reel.at(5000 + c.t).at).distanceTo(new V(...c.home)) < 0.012)
  const end = reel.at(5000 + 90_000)
  assert.deepEqual(end.at, steps.at(-1)!.at)
  assert.equal(end.speed, 0)
  assert.ok(new V(...reel.at(5000 + 5000).at).distanceTo(new V(0, 0.004, 0.2)) < 0.012, 'and back again')
})
test('one that has to begin elsewhere is on its own way before its first fly', () => {
  const {steps, catches} = played()!,
    moved = aside(steps, [0.04, 0.01], catches[0].t)
  assert.ok(Math.abs(moved[0].at[0] - steps[0].at[0] - 0.04) < 1e-9)
  moved.forEach((m, i) => {
    if (steps[i].t > catches[0].t - 150) assert.deepEqual(m.at, steps[i].at)
  })
  assert.ok(
    moved.every(
      (m, i) =>
        !i ||
        steps[i].t > catches[0].t ||
        Math.hypot(m.at[0] - moved[i - 1].at[0], m.at[2] - moved[i - 1].at[2]) < 0.03,
    ),
  )
})

test('who leaves is only written down once there is something to keep', () => {
  const p = spider(),
    tape = createTape(p)
  assert.equal(tape.enough, false)
  tape.start()
  const wait = (s: number) => {
      for (let t = 0; t < s; t += 1 / 60) tape.step(1 / 60)
    },
    eat = () => tape.caught(tape.bite(fly([0, 0.004, 0.2])), 100)
  wait(5)
  eat()
  eat()
  wait(SHORT / 1000)
  assert.equal(tape.enough, false, 'two flies')
  eat()
  assert.equal(tape.enough, true)
  assert.ok(decode(encode(tape.end()!)))
  assert.equal(tape.enough, false, 'it is over')
  assert.equal(tape.end(), null)
})
test('bots hunt along where nobody has been recorded, first those about as good as the player', async () => {
  const all = await bots(0),
    many = await bots(30),
    flies = (b: Recording) => b.catches.length
  assert.equal(all.length, 6)
  assert.equal(new Set(all.map(b => b.name)).size, 6)
  assert.equal(new Set(all.map(b => b.id)).size, 6)
  assert.ok(
    all.every(b => b.bot && b.steps.at(-1)!.t >= SHORT),
    'each can be read',
  )
  assert.equal(flies(all[0]), Math.min(...all.map(flies)))
  assert.equal(flies(many[0]), Math.max(...all.map(flies)))
  assert.ok(flies(many[0]) >= 2 * flies(all[0]))
  assert.equal(all.filter(b => b.swatted).length, 2)
  for (const b of all) {
    const first = b.steps[0].at
    assert.ok(b.steps.every(s => s.at.every(Number.isFinite)))
    assert.ok(Math.hypot(first[0] + 0.245, first[2] - 0.335) < 0.02, 'begins where everybody does')
  }
})

const GUEST = 900_000_001
function empty(
  tape: Recording,
  {seat = null, random = null}: {seat?: TableSetup['seat'] | null; random?: (() => number) | null} = {},
) {
  let n = 3,
    t = 1_000_000
  const dice = () => (n = (n * 16807) % 2147483647) / 2147483647,
    sent: TableEvent[] = [],
    won: number[] = [],
    lost: [i: number, by: number][] = [],
    asked: [how: Errand, goal: Goal | null | undefined][] = []
  const cast = () => ({
    catches: tape.catches.map(c => ({...c, by: GUEST})),
    blows: tape.swatted ? [{by: GUEST, t: tape.steps.at(-1)!.t, at: tape.steps.at(-1)!.at}] : [],
  })
  const table = createTable({
    random: random || dice,
    cast,
    send: e => sent.push(e),
    won: i => won.push(i),
    lost: (i, by) => lost.push([i, by]),
    seat:
      seat ||
      ((i, how, away, was, goal) => {
        asked.push([how, goal])
        return {
          home: goal?.home || [dice() * 1.6 - 0.8, 0.004, dice() * 0.3 - 0.45],
          up: [0, 1, 0],
          from: how === 'arrive' ? [1.3, 0.4, 0] : was?.home,
          time: 0.8,
          arch: 0.07,
        }
      }),
  })
  const me: Hunter = {id: 1, life: 1, away: false, hunting: true, at: [9, 0, 9], speed: 0, air: false, level: 1},
    reel = createReel(tape.steps, () => table.round.start),
    k = {
      table,
      me,
      sent,
      won,
      lost,
      asked,
      others: [] as Hunter[],
      guest: true,
      get t() {
        return t
      },
      get time() {
        return t - table.round.start
      },
      run(ms: number, each: (t: number) => void = () => {}): void {
        for (const end = t + ms; t < end;) {
          t += 16
          const p = reel.at(t)
          table.step(t, [
            me,
            ...k.others,
            ...(k.guest
              ? [
                  {
                    id: GUEST,
                    recorded: true,
                    hunting: table.running(t),
                    at: p.at,
                    speed: p.speed,
                    air: p.mode !== 'ground',
                    level: 1,
                  },
                ]
              : []),
          ])
          each(t)
        }
      },
      until(ms: number, each?: (t: number) => void): void {
        k.run(ms - k.time, each)
      },
    }
  table.arrive(1, [], t)
  k.run(16)
  return k
}
test('a recorded rival catches real flies, where and when it did', () => {
  const tape = decode(
      encode(
        played({
          flights: {2: {trip: 0.5, from: new V(0.1, 0.004, -0.1), home: new V(0.5, 0.004, -0.1), time: 0.9, arch: 0}},
        })!,
      ),
    )!,
    k = empty(tape),
    seen: [t: number, r: FlyRecord][] = []
  const was: (FlyRecord | null)[] = []
  k.until(40_000, () =>
    k.table.flies.forEach((r, i) => {
      if (r?.kind === CAUGHT && was[i] !== r) seen.push([k.time, r])
      was[i] = r
    }),
  )
  assert.equal(seen.length, 4)
  seen.forEach(([t, r], i) => {
    assert.equal(r.by, GUEST)
    assert.ok(Math.abs(t - tape.catches[i].t) < 250)
    assert.ok(new V(...r.home).distanceTo(new V(...createReel(tape.steps, () => 0).at(tape.catches[i].t).at)) < 0.06)
  })
  assert.deepEqual(k.table.earned(GUEST), {score: 1000, caught: 4})
  assert.ok(
    k.sent.every(e => e.k !== 'v'),
    'nobody is told about the bites of a recording',
  )
  assert.equal(k.table.host, 1)
})
test('the player can be first, and then the rival gets nothing for it', () => {
  const tape = decode(encode(played()!))!,
    k = empty(tape),
    at = tape.catches[1].home
  k.until(9000)
  const i = k.table.flies.findIndex(r => r && r.kind !== CAUGHT && new V(...r.home).distanceTo(new V(...at)) < 0.002)
  assert.ok(i >= 0, 'the fly is there early enough to be had')
  Object.assign(k.me, {at, air: true})
  k.table.bite(i, k.t)
  k.run(400)
  assert.deepEqual(k.won, [i])
  k.until(14_000)
  assert.deepEqual(
    k.table.earned(GUEST),
    {score: 100, caught: 1},
    'nobody sends another fly right to where the player is',
  )
})
test('a fly the player scares away is not caught, and one that is bitten at the same moment goes to the earlier bite', () => {
  const tape = decode(encode(played()!))!,
    k = empty(tape),
    at = tape.catches[1].home
  k.until(9800)
  Object.assign(k.me, {at: [at[0] + 0.03, at[1], at[2]], speed: 0.2})
  k.run(700)
  k.until(14_000)
  assert.equal(k.table.earned(GUEST).caught, 1)
  for (const [ago, mine] of [
    [60, 1],
    [-60, 0],
  ]) {
    const k = empty(tape)
    k.until(tape.catches[1].t - 700)
    const i = k.table.flies.findIndex(r => r && r.kind !== CAUGHT && new V(...r.home).distanceTo(new V(...at)) < 0.002)
    Object.assign(k.me, {at: [at[0], at[1] + 0.01, at[2]], air: true})
    k.until(tape.catches[1].t - ago)
    k.table.bite(i, k.t)
    k.run(600)
    assert.equal(k.won.length, mine)
    assert.equal(k.lost.length, 1 - mine)
    assert.equal(k.table.earned(GUEST).caught, 2 - mine)
  }
})
test('no way to where it caught one: it leaps at nothing', () => {
  const k = empty(decode(encode(played()!))!, {
    seat: (i, how, away, was, goal) =>
      goal && how !== 'place'
        ? null
        : {home: goal?.home || [i * 0.09 - 0.8, 0.004, -0.4], up: [0, 1, 0], from: was?.home, time: 0.8},
  })
  k.until(40_000)
  assert.equal(k.table.earned(GUEST).caught, 1, 'only the one that sat there from the start')
})
test('a round that ended under the swatter ends under it again, and it goes for the player alone otherwise', () => {
  const tape = decode(encode(played({long: 50, swatted: true})!))!,
    k = empty(tape),
    end = tape.steps.at(-1)!,
    strikes: Blow[] = []
  k.me.at = [0.1, 0.004, 0.1]
  k.until(60_000, () => {
    const s = k.table.strike
    if (s && !strikes.includes(s)) strikes.push(s)
  })
  const [mine] = strikes.filter(s => s.who === GUEST),
    {hover, lock} = swatTimes(mine.speed)
  assert.equal(strikes.filter(s => s.who === GUEST).length, 1)
  assert.ok(Math.abs(mine.t + hover + lock + 75 - end.t) < 40)
  assert.ok(strikes.some(s => s.who === 1))
  for (const s of strikes) if (s !== mine) assert.ok(Math.abs(s.t - mine.t) > 3400, 'one at a time')
  const calm = empty(decode(encode(played()!))!),
    who = new Set<number>()
  calm.until(74_000, () => {
    if (calm.table.strike) who.add(calm.table.strike.who)
  })
  assert.ok(!who.has(GUEST))
})
test('someone comes in: the recording is out of it, and the flies go on for both', () => {
  const tape = decode(encode(played()!))!,
    k = empty(tape)
  k.until(6000)
  k.table.dismiss(GUEST)
  k.guest = false
  k.others = [{id: 2, life: 1, away: false, hunting: true, at: [0.5, 0.004, 0.3], speed: 0, air: false, level: 1}]
  k.until(40_000)
  assert.equal(k.table.earned(GUEST).caught, 1)
  assert.equal(k.table.host, 1)
  assert.equal(k.table.flies.filter(Boolean).length, COUNT)
  assert.ok(
    k.table.flies.some(r => r!.kind === FLY && r!.t > 20_000),
    'none waits for the recording for ever',
  )
})
test('the next recording starts from now, and catches its flies as well', () => {
  const tape = decode(encode(played()!))!,
    k = empty(tape)
  k.until(LONG)
  assert.equal(k.table.earned(GUEST).caught, tape.catches.length)
  k.guest = false
  k.run(VACANT + 48)
  const from = Math.round(k.time) - 16
  assert.equal(k.table.earned(GUEST).caught, 0)
  const reel = createReel(tape.steps, () => k.table.round.start + from)
  let t = k.t
  const last = tape.catches.at(-1)!.t
  for (const end = t + last + 1000; t < end;) {
    t += 16
    const p = reel.at(t)
    k.table.step(t, [
      k.me,
      {id: GUEST, recorded: true, hunting: true, at: p.at, speed: p.speed, air: p.mode !== 'ground', level: 1},
    ])
  }
  assert.ok(
    k.table.earned(GUEST).caught >= tape.catches.length - 1,
    `${k.table.earned(GUEST).caught} of ${tape.catches.length}`,
  )
})
test('a recording never hosts, and nothing starts anew with it', () => {
  const k = empty(decode(encode(played()!))!)
  k.until(LONG + 9000)
  assert.equal(k.table.round.n, 1)
  k.me.away = true
  k.run(9000)
  assert.notEqual(k.table.host, GUEST)
})

test('the newest round comes first, and only those of others come back', async () => {
  const now = Date.UTC(2027, 0, 5)
  assert.ok(stamp(now + 60_000) < stamp(now))
  assert.ok(
    Number.isInteger(stamp(now)) &&
      stamp(now) >= 1000 &&
      stamp(now) <= 3_600_000 &&
      stamp(Date.UTC(2040, 0, 1)) === 1000,
  )
  const first = Date.UTC(2026, 11, 23, 20)
  assert.ok(stamp(first + 60_000) < stamp(first), 'from the first day on')
  const saved: Parameters<ArcadeGhosts['save']>[] = [],
    round = played()!
  assert.equal(
    keep(
      {
        save: (...a) => {
          saved.push(a)
          return true
        },
      },
      round,
      now,
    ),
    true,
  )
  const [ms, data, {board}] = saved[0]
  assert.equal(ms, stamp(now))
  assert.equal(board, `hunt-${REV}-few`)
  assert.match(board, /^[a-z0-9-]{1,32}$/)
  for (let i = 0; i < 5; i++)
    void keep(
      {
        save: (...a) => {
          saved.push(a)
          return true
        },
      },
      round,
      now,
    )
  assert.equal(saved.length, 3, 'three a visit')
  const asked: string[] = [],
    shelf: Shelf = {
      list: async o => {
        asked.push(o.board)
        return o.board === board
          ? [
              {name: 'Ana', data},
              {name: 'Broken', data: 'AAAA'},
              {name: 'Bo', data: encode({...round, id: 77})},
            ]
          : []
      },
    }
  assert.deepEqual(
    (await borrow(shelf, {own: [String(round.id)]})).map(r => r.name),
    ['Bo'],
  )
  assert.equal(asked.length, 3)
  assert.equal(asked[0], board)
})
test('without the arcade, or when it fails, there are simply no recordings', async () => {
  for (const shelf of [
    undefined,
    null,
    {},
    {
      list: () => {
        throw new Error('no')
      },
    },
    {
      list: async () => {
        throw new Error('no')
      },
    },
    {list: async () => null},
    {list: async () => [null, {}]},
  ] as (Shelf | null | undefined)[])
    assert.deepEqual(await borrow(shelf), [])
  assert.equal(keep(undefined, played()), false)
  assert.equal(
    keep(
      {
        save() {
          throw new Error('no')
        },
      },
      played(),
    ),
    false,
  )
  assert.equal(keep({save() {}} as Shelf & {save(): void}, null), false)
})
test('the table is still the one that recordings were made on', async () => {
  const look = createHash('sha256')
  for (const v of await shape()) look.update(String(Math.round(v * 1e4)) + ' ')
  assert.equal(
    look.digest('hex').slice(0, 12),
    'eff7da73d026',
    'the table has changed: raise REV in src/net/tape.ts, so older recordings are left alone, and put the new value here',
  )
})

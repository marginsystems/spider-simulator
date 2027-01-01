import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createFight,
  createNerve,
  passed,
  MOST,
  MERCY,
  HEAL,
  SAFE,
  SETTLED,
  GONE,
  NOTHING,
  STRUCK,
  BEATEN,
  CLASH,
  SAVED,
} from '../src/net/fight.ts'
import {pack, unpack, STATE} from '../src/net/track.ts'
import type {Fight, Outcome} from '../src/net/fight.ts'
import type {Point, Report} from '../src/net/track.ts'
import type {GameEvent} from '../src/net/wire.ts'

interface Entrant {
  id: number
  name: string
  at: Point
  up: boolean
  leaping: boolean
  saved: boolean
  thrown: [from: number, what: Outcome, dir: Point][]
  answered: [id: number, what: Outcome, left: number][]
  seen: [from: number, to: number, what: Outcome][]
}
interface Fighting extends Entrant {
  fight: Fight
}
interface Letter {
  at: number
  to: Fighting
  from: number
  text: string
}
type Rubbish = {[field in 'k' | 'to' | 'n' | 'p' | 'd' | 'r' | 'l']?: unknown}
type Ring = ReturnType<typeof ring>

function ring(names = ['a', 'b', 'c'], late = 60) {
  const all: Fighting[] = [],
    post: Letter[] = []
  let t = 1e6
  const k = {
    all,
    get t() {
      return t
    },
    run(ms: number) {
      for (const end = t + ms; t < end;) {
        t += 16
        for (let i = 0; i < post.length; i++)
          if (post[i].at <= t) {
            const {to, from, text} = post.splice(i--, 1)[0]
            to.fight.hear(from, JSON.parse(text) as GameEvent, t)
          }
        for (const p of all) p.fight.step(t)
      }
    },
  }
  names.forEach((name, i) => {
    const p: Entrant & Partial<Fighting> = {
      id: i + 1,
      name,
      at: [i * 0.05, 0.005, 0],
      up: true,
      leaping: false,
      saved: false,
      thrown: [],
      answered: [],
      seen: [],
    }
    p.fight = createFight({
      mine: () => p,
      rival: id => {
        const r = all.find(o => o.id === id)
        return r && {at: r.at, fights: true}
      },
      send: e => {
        const text = JSON.stringify(e)
        assert.ok(text.length < 200)
        for (const o of all) if (o !== p) post.push({at: t + late, to: o, from: p.id, text})
      },
      thrown: (from, dir, what) => p.thrown.push([from, what, dir]),
      answered: (id, what, left) => p.answered.push([id, what, left]),
      seen: (from, to, what) => p.seen.push([from, to, what]),
    })
    all.push(p as Fighting)
  })
  return k
}
const hit = (k: Ring, p: Fighting, o: Fighting) => {
  p.fight.strike(o.id, o.at, [1, 0, 0], k.t)
  k.run(200)
}

test('three hits beat a spider, the one who struck hears of it, and so does everybody else', () => {
  const k = ring(),
    [a, b, c] = k.all
  for (let n = 0; n < 3; n++) {
    hit(k, a, b)
    k.run(MERCY)
  }
  assert.deepEqual(
    b.thrown.map(([from, what]) => [from, what]),
    [
      [1, STRUCK],
      [1, STRUCK],
      [1, BEATEN],
    ],
  )
  assert.ok(Math.abs(Math.hypot(...b.thrown[0][2]) - 1) < 1e-6)
  assert.deepEqual(a.answered, [
    [2, STRUCK, 2],
    [2, STRUCK, 1],
    [2, BEATEN, 0],
  ])
  assert.deepEqual(c.seen, [
    [1, 2, STRUCK],
    [1, 2, STRUCK],
    [1, 2, BEATEN],
  ])
  assert.equal(a.fight.waiting, 0)
  hit(k, a, b)
  assert.equal(a.answered.at(-1)![1], NOTHING, 'one that is beaten cannot be hit again')
  b.fight.nerve.come(k.t)
  assert.equal(b.fight.nerve.left, MOST)
})
test('two hits at once count as one, and a spider that is left alone gets its courage back', () => {
  const k = ring(),
    [a, b, c] = k.all
  a.fight.strike(2, b.at, [1, 0, 0], k.t)
  c.fight.strike(2, b.at, [0, 0, 1], k.t)
  k.run(300)
  assert.equal(b.fight.nerve.left, 2)
  assert.deepEqual([a.answered[0][1], c.answered[0][1]], [STRUCK, NOTHING])
  k.run(HEAL - 1000)
  assert.equal(b.fight.nerve.left, 2)
  k.run(1500)
  assert.equal(b.fight.nerve.left, MOST)
  k.run(HEAL * 2)
  assert.equal(b.fight.nerve.left, MOST)
})
test('who has just come in is left alone, unless they strike themselves', () => {
  const k = ring(),
    [a, b] = k.all
  b.fight.nerve.come(k.t)
  hit(k, a, b)
  assert.equal(b.fight.nerve.left, MOST)
  assert.deepEqual(b.thrown, [])
  assert.equal(a.answered[0][1], NOTHING)
  k.run(SAFE)
  hit(k, a, b)
  assert.equal(b.fight.nerve.left, 2)
  b.fight.nerve.come(k.t)
  assert.ok(b.fight.nerve.safe(k.t))
  hit(k, b, a)
  assert.ok(!b.fight.nerve.safe(k.t))
  hit(k, a, b)
  assert.equal(b.fight.nerve.left, 2)
})
test('two that meet in mid leap only bounce, and a hit from under the swatter is a favour, even to somebody who is left alone', () => {
  const k = ring(),
    [a, b] = k.all
  b.leaping = true
  hit(k, a, b)
  assert.deepEqual([b.thrown[0][1], a.answered[0][1], b.fight.nerve.left], [CLASH, CLASH, MOST])
  b.leaping = false
  b.saved = true
  b.fight.nerve.come(k.t)
  hit(k, a, b)
  assert.deepEqual([b.thrown[1][1], a.answered[1][1], b.fight.nerve.left], [SAVED, SAVED, MOST])
})
test('when both pounces have already bounced locally, crossing claims still clash without a second knock or damage', () => {
  for (const late of [20, 150, 280]) {
    const k = ring(['a', 'b'], late),
      [a, b] = k.all
    a.fight.strike(b.id, b.at, [1, 0, 0], k.t)
    b.fight.strike(a.id, a.at, [-1, 0, 0], k.t)
    k.run(650)
    for (const p of [a, b]) {
      assert.deepEqual(p.thrown, [])
      assert.deepEqual(p.answered, [[p === a ? b.id : a.id, CLASH, MOST]])
      assert.equal(p.fight.nerve.left, MOST)
      assert.ok(p.fight.nerve.safe(k.t))
    }
  }
})
test('a pounce grants no shield against a third player, or a later attack when the reply went missing', () => {
  for (const [from, delay] of [
    [3, 30],
    [2, 800],
  ]) {
    const k = ring(['a', 'b', 'c'], 2000),
      [a, b] = k.all
    a.fight.strike(b.id, b.at, [1, 0, 0], k.t)
    assert.equal(a.fight.suffer(from, a.at, [-1, 0, 0], k.t + delay), STRUCK)
  }
})
test('a leaping recorded rival also clashes, without losing a hit', () => {
  const n = createNerve()
  assert.equal(n.take(0, true), CLASH)
  assert.equal(n.left, MOST)
  assert.equal(n.take(MERCY - 1), NOTHING)
  assert.equal(n.take(MERCY), STRUCK)
})
test('nobody can be hit from afar, while they are away, or by rubbish', () => {
  const k = ring(),
    [a, b] = k.all
  a.at = [0.7, 0, 0]
  hit(k, a, b)
  assert.equal(b.fight.nerve.left, MOST)
  a.at = [0, 0.005, 0]
  a.fight.strike(2, [0.5, 0, 0.4], [1, 0, 0], k.t)
  k.run(200)
  assert.equal(b.fight.nerve.left, MOST)
  b.up = false
  hit(k, a, b)
  assert.equal(b.fight.nerve.left, MOST)
  b.up = true
  for (const e of [
    {},
    {k: 'h'},
    {k: 'h', to: 2, n: 1, p: [1, 2], d: [1, 0, 0]},
    {k: 'h', to: 2, n: 1, p: ['x', 0, 0], d: [1, 0, 0]},
    {k: 'h', to: 2, n: 1.5, p: [500, 50, 0], d: [100, 0, 0]},
    {k: 'r', to: 2, n: 1, r: 9, l: 1},
    {k: 'r', to: 2, n: 77, r: 2, l: 0},
    {k: 'r', to: null, n: 1, r: 1, l: 1},
  ] as Rubbish[])
    b.fight.hear(1, e as GameEvent, k.t)
  assert.equal(b.fight.nerve.left, MOST)
  assert.deepEqual(b.answered, [])
  assert.deepEqual(b.thrown, [])
})
test('an answer that never comes is forgotten', () => {
  const k = ring(['a']),
    [a] = k.all
  a.fight.strike(9, [0, 0, 0], [1, 0, 0], k.t)
  assert.equal(a.fight.waiting, 1)
  k.run(GONE + 100)
  assert.equal(a.fight.waiting, 0)
})
test('a fast pounce does not slip past between two pictures', () => {
  assert.ok(passed([0, 0, 0], [0.05, 0, 0], [0.025, 0.004, 0.003]) < 0.006)
  assert.ok(passed([0, 0, 0], [0.05, 0, 0], [0.09, 0, 0]) > 0.039)
  assert.ok(Math.abs(passed([1, 1, 1], [1, 1, 1], [1, 1, 0]) - 1) < 1e-9)
  const n = createNerve()
  n.come(0)
  assert.equal(n.take(10), NOTHING)
  assert.equal(n.take(SAFE), STRUCK)
  assert.equal(n.take(SAFE + 10), NOTHING)
  n.shift(5e5)
  assert.equal(n.take(SAFE + 5e5 + 10), NOTHING)
  assert.equal(n.take(SAFE + 5e5 + MERCY), STRUCK)
})
test('what the others need to know about a fight goes along with every place, and an older game is simply not in it', () => {
  const p: Report = {
      t: 5000,
      at: [0.1, 0.005, -0.2],
      q: [0, 0, 0, 1],
      mode: 'air',
      flight: 0.5,
      crouch: 0,
      ready: 0,
      here: true,
      flat: false,
      away: false,
      over: false,
      learning: false,
      score: 400,
      run: 2,
      caught: 3,
      colour: 5,
    },
    full: Report = {...p, nerve: 2, safe: true, hurt: true, beaten: false, wave: true, threat: false}
  const got = unpack(pack(full), 5000)!
  assert.equal(pack(full).length, STATE)
  for (const k of [
    'mode',
    'here',
    'flat',
    'away',
    'over',
    'learning',
    'nerve',
    'safe',
    'hurt',
    'beaten',
    'wave',
    'threat',
  ] as const)
    assert.equal(got[k], full[k], k)
  assert.equal(unpack(pack({...full, beaten: true, threat: true, nerve: 0}), 5000)!.beaten, true)
  const old = unpack(pack(p), 5000)!
  assert.deepEqual(
    [old.nerve, old.safe, old.hurt, old.beaten, old.wave, old.threat],
    [0, false, false, false, false, false],
  )
})
test('whoever won cannot hit the loser again for a while, unless the loser starts it', () => {
  const k = ring(),
    [a, b, c] = k.all,
    beat = (p: Fighting, o: Fighting) => {
      for (let n = 0; n < 3; n++) {
        hit(k, p, o)
        k.run(MERCY)
      }
    }
  beat(a, b)
  assert.equal(b.thrown.at(-1)![1], BEATEN)
  b.fight.nerve.come(k.t)
  k.run(SAFE + 100)
  hit(k, a, b)
  assert.equal(b.fight.nerve.left, MOST)
  hit(k, c, b)
  assert.equal(b.fight.nerve.left, 2, 'anybody else can')
  k.run(MERCY)
  hit(k, b, a)
  k.run(MERCY)
  hit(k, a, b)
  assert.equal(b.fight.nerve.left, 1, 'they started again')
  k.run(HEAL * 2 + 1000)
  beat(a, b)
  b.fight.nerve.come(k.t)
  k.run(SETTLED)
  hit(k, a, b)
  assert.equal(b.fight.nerve.left, 2)
})
test('a winner stops targeting that loser, across lives and clock corrections, until the loser strikes back or the truce ends', () => {
  const k = ring(),
    [a, b, c] = k.all
  for (let n = 0; n < 3; n++) {
    hit(k, a, b)
    k.run(MERCY)
  }
  a.fight.reset()
  a.fight.forget(b.id)
  b.fight.forget(a.id)
  b.fight.nerve.come(k.t)
  k.run(SAFE)
  assert.equal(a.fight.spared(b.id, k.t), true)
  assert.equal(c.fight.spared(b.id, k.t), false)
  a.fight.shift(60000)
  assert.equal(a.fight.spared(b.id, k.t + 60000), true)
  assert.equal(a.fight.spared(b.id, k.t + 60000 + SETTLED), false)
  a.fight.shift(-60000)
  hit(k, b, a)
  assert.equal(a.fight.spared(b.id, k.t), false)
})
test('a recorded rival can fight back after a rematch or when a new spider borrows its seat', () => {
  for (const rematch of [true, false]) {
    const k = ring(['a']),
      [a] = k.all,
      rival = 900000001
    const strike = () => a.fight.suffer(rival, a.at, [1, 0, 0], k.t)
    for (let i = 0; i < MOST; i++) {
      strike()
      k.run(MERCY)
    }
    assert.equal(a.fight.nerve.left, 0)
    a.fight.nerve.come(k.t)
    k.run(SAFE)
    assert.equal(strike(), NOTHING)
    if (rematch) a.fight.challenge(rival, k.t)
    else a.fight.forget(rival, true)
    assert.equal(strike(), STRUCK)
  }
})

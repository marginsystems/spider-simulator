import test from 'node:test'
import assert from 'node:assert/strict'
import {createSkills, levels, impact} from '../src/skills.ts'
import {createNerve, HEAL, MERCY, createFight, GONE, SAVED, STRUCK} from '../src/net/fight.ts'
import {pack, unpack} from '../src/net/track.ts'
import type {Fight, Fighter, FightSetup, Outcome} from '../src/net/fight.ts'
import type {Point, Report} from '../src/net/track.ts'
import type {Trait} from '../src/skills.ts'

test('first catch gives a skill point, spending and peaceful mode survive a new hunt', () => {
  let value: string | undefined
  const storage = () => ({
    getItem: () => value,
    setItem: (_: string, v: string) => {
      value = v
    },
  })
  const p = createSkills({storage})
  p.spend('spring')
  assert.equal(p.ranks.spring, 0)
  p.gain('fly')
  assert.deepEqual([p.level, p.free, p.xp], [2, 1, 10])
  p.spend('spring')
  p.spend('grip')
  p.peaceful(true)
  p.gain('air')
  const q = createSkills({storage, catches: 30})
  assert.deepEqual([q.level, q.xp, q.free, q.peace], [2, 25, 0, true])
  assert.deepEqual(q.ranks, {spring: 1, grip: 0, mend: 0})
  q.refund()
  q.spend('mend')
  assert.deepEqual(q.ranks, {spring: 0, grip: 0, mend: 1})
  assert.equal(q.xp, 25)
})
test('older coats count once, storage failures leave all skills usable and points stay bounded', () => {
  const p = createSkills({
    storage() {
      throw Error()
    },
    catches: 5,
  })
  assert.equal(p.xp, 50)
  p.gain('constructor')
  assert.equal(p.xp, 50)
  for (let i = 0; i < 100; i++) p.gain('win')
  assert.deepEqual([p.level, p.free, p.xp], [10, 9, levels.at(-1)])
  for (const k of ['spring', 'grip', 'mend'] as Trait[]) for (let i = 0; i < 5; i++) p.spend(k)
  assert.deepEqual(p.ranks, {spring: 3, grip: 3, mend: 3})
  assert.equal(p.free, 0)
  const malformed = createSkills({
    storage: () => ({getItem: () => JSON.stringify({xp: 35, peace: '1', ranks: {spring: 12, grip: -2, mend: 1}})}),
  })
  assert.deepEqual(malformed.ranks, {spring: 2, grip: 0, mend: 0})
  assert.equal(malformed.peace, false)
})
test('attack and defense affect push only, mend shortens the recovery interval', () => {
  assert.equal(impact(0, 0), 1)
  assert.equal(impact(3, 0), 1.24)
  assert.equal(impact(0, 3), 0.7)
  const n = createNerve()
  n.take(0)
  assert.equal(n.left, 2)
  assert.equal(n.safe(MERCY - 1), true)
  assert.equal(n.safe(MERCY), false)
  assert.equal(n.heal(HEAL - 3001, 3), false)
  assert.equal(n.heal(HEAL - 3000, 3), true)
  assert.equal(n.left, 3)
})
test('new and legacy players share the same 16 numbers and low flags, including opt-out', () => {
  const pose: Report = {
    t: 1500,
    mode: 'ground',
    at: [0.1, 0.004, 0],
    q: [0, 0, 0, 1],
    flight: 0,
    crouch: 0,
    ready: 0,
    score: 450,
    run: 2,
    caught: 4,
    colour: 7,
    chosen: 7,
    nerve: 0,
    safe: true,
    wave: true,
    here: true,
  }
  const old = pack(pose)
  for (const signal of [0, 1, 2, 3, 4]) {
    const packet = pack({...pose, level: 10, spring: 3, signal})
    assert.equal(packet.length, 16)
    const o = unpack(packet, pose.t)!
    assert.deepEqual([o.level, o.spring, o.signal, o.nerve, o.safe], [10, 3, signal, 0, true])
    packet[8] &= 32767
    assert.deepEqual(packet, old)
  }
  const previous = unpack(old, pose.t)!
  assert.deepEqual([previous.level, previous.signal, previous.spring], [0, 0, 0])
  assert.equal(unpack(pack({...pose, signal: 7}), pose.t)!.signal, 0)
})
test('repeat messages and nonparticipants cannot launch another spider or farm rescue rewards', () => {
  const me = {id: 1, at: [0, 0, 0] as Point, up: true, saved: true},
    hits: Outcome[] = []
  const fight = createFight({
    mine: () => me,
    rival: () => ({fights: true, at: me.at}),
    send() {},
    thrown: (_, d, what) => hits.push(what),
  })
  const hit = (t: number, n: number) => fight.hear(2, {k: 'h', to: 1, n, p: [0, 0, 0], d: [100, 0, 0]}, t)
  hit(0, 1)
  hit(10, 2)
  hit(MERCY + 1, 1)
  me.up = false
  hit(MERCY + 2, 3)
  assert.deepEqual(hits, [SAVED])
  assert.equal(fight.nerve.left, 3)
})
test('a late confirmation after a hidden tab or a new life cannot award points', () => {
  const at: Point = [0, 0, 0],
    rewards: number[] = []
  const fight = (createFight as (setup: Omit<FightSetup, 'rival'>) => Fight)({
    mine: () => ({id: 1}) as Fighter,
    send() {},
    answered: id => rewards.push(id),
  })
  const answer = (n: number, t: number) => fight.hear(2, {k: 'r', to: 1, n, r: STRUCK, l: 2}, t)
  fight.strike(2, at, [1, 0, 0], 0)
  answer(1, GONE + 1)
  fight.strike(2, at, [1, 0, 0], GONE + 2)
  fight.reset()
  answer(2, GONE + 3)
  assert.deepEqual(rewards, [])
})
test('a second tab keeps the first tab’s progress, ranks and peaceful setting', () => {
  let value: string | undefined
  const storage = () => ({
    getItem: () => value,
    setItem: (_: string, v: string) => {
      value = v
    },
  })
  const first = createSkills({storage}),
    second = createSkills({storage})
  first.gain('air')
  first.spend('grip')
  first.peaceful(true)
  second.gain('fly')
  assert.deepEqual([second.xp, second.ranks.grip, second.peace], [25, 1, true])
  second.refund()
  second.spend('spring')
  first.refresh()
  assert.deepEqual([first.xp, first.free, first.ranks.grip, first.ranks.spring], [25, 0, 0, 1])
})

test('XP beyond level ten keeps accumulating without issuing combat points', () => {
  let value = JSON.stringify({xp: 895, ranks: {grip: 1}, peace: true})
  const events: [up?: number, star?: boolean][] = [],
    storage = () => ({
      getItem: () => value,
      setItem: (_: string, v: string) => {
        value = v
      },
    })
  const s = createSkills({storage, changed: (up, star) => events.push([up, star])})
  s.gain('air')
  assert.deepEqual([s.level, s.xp, s.totalXP, s.toStar, s.free], [10, 900, 910, 490, 8])
  assert.deepEqual(events.pop(), [1, false])
  for (let i = 0; i < 48; i++) s.gain('fly')
  s.gain('daily')
  assert.deepEqual(events.pop(), [0, true])
  const q = createSkills({storage})
  assert.deepEqual([q.stars, q.totalXP, q.toStar, q.level, q.free, q.peace], [1, 1415, 485, 10, 8, true])
  q.refund()
  for (let i = 0; i < 100; i++) s.gain('win')
  assert.deepEqual([s.stars, s.free, s.toStar], [6, 9, 485])
})

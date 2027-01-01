import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createFight, createNerve, BEATEN, MOST, MERCY, HEAL, SETTLED} from '../src/net/fight.ts'
import {createSession} from '../src/net/session.ts'
import {createShell} from '../src/net/shell.ts'
import {pack, unpack} from '../src/net/track.ts'
import type {Point, Report} from '../src/net/track.ts'
import type {AnswerEvent} from '../src/net/wire.ts'

type Plates = T.Mesh<T.BufferGeometry<{position: T.BufferAttribute}>>

test('each fly restores one HP without changing mercy, passive healing, streak or shell', () => {
  const nerve = createNerve(),
    session = createSession(nerve),
    hit = 5000
  session.start()
  session.win()
  session.win()
  session.equip()
  nerve.take(hit - MERCY)
  nerve.take(hit)
  assert.equal(nerve.left, 1)
  assert.equal(session.feed(), true)
  assert.deepEqual(session.read(MOST, nerve.safe(hit + MERCY - 1)), {
    wins: 2,
    deaths: 0,
    streak: 2,
    left: 2,
    most: MOST,
    safe: true,
    shield: true,
  })
  assert.equal(nerve.safe(hit + MERCY), false)
  assert.equal(nerve.heal(hit + HEAL - 1), false)
  assert.equal(nerve.heal(hit + HEAL), true)
  nerve.take(hit + HEAL + MERCY)
  assert.equal(session.feed(), true)
  assert.equal(nerve.left, MOST)
  assert.equal(session.feed(), false)
  assert.equal(nerve.left, MOST)
})

test('a fly cannot heal before a life starts, after a swat or at zero HP', () => {
  const nerve = createNerve(),
    session = createSession(nerve)
  nerve.take(5000)
  assert.equal(session.feed(), false)
  assert.equal(nerve.left, MOST - 1)
  session.start()
  session.died()
  assert.equal(session.feed(), false)
  assert.equal(nerve.left, MOST - 1)
  session.start()
  nerve.take(5000 + MERCY)
  nerve.take(5000 + 2 * MERCY)
  assert.equal(session.feed(), false)
  assert.equal(nerve.left, 0)
})

test('a confirmed KO refills HP, keeping mercy and the truce intact across a duplicate reply', () => {
  const at: Point = [0, 0.005, 0.1]
  const fight = createFight({
    mine: () => ({id: 1, up: true, at}),
    rival: () => ({at, fights: true}),
    send() {},
    answered: (id, what) => {
      if (what === BEATEN) session.win()
    },
  })
  const session = createSession(fight.nerve),
    stats = () => session.read(MOST, false)
  session.start()
  session.equip()
  fight.nerve.take(5000)
  fight.strike(2, at, [0, 0, 1], 5100)
  const reply: AnswerEvent = {k: 'r', to: 1, n: 1, r: BEATEN, l: 0}
  fight.hear(3, reply, 5150)
  fight.hear(2, {...reply, l: 1}, 5175)
  assert.equal(stats().left, 2)
  fight.hear(2, reply, 5200)
  fight.hear(2, reply, 5300)
  assert.deepEqual(stats(), {wins: 1, streak: 1, deaths: 0, left: 3, most: 3, safe: false, shield: true})
  assert.equal(fight.nerve.safe(5000 + MERCY - 1), true)
  assert.equal(fight.spared(2, 5200 + SETTLED - 1), true)
  session.win()
  assert.equal(stats().streak, 2)
  fight.strike(4, at, [0, 0, 1], 5400)
  session.died()
  session.died()
  session.equip()
  fight.hear(4, {...reply, n: 2}, 5600)
  assert.equal(stats().left, 0)
  assert.equal(session.read(3, true).safe, false)
  assert.equal(session.shield, false)
  session.start()
  assert.deepEqual(stats(), {wins: 3, streak: 0, deaths: 1, left: 3, most: 3, safe: false, shield: false})
  session.equip()
  assert.equal(session.absorb(), true)
  assert.equal(session.absorb(), false)
  assert.equal(stats().deaths, 1)
})

test('the last positive bit of a pose carries the shell independently of stars, title and HP', () => {
  const pose: Report = {
    t: 0,
    mode: 'ground',
    at: [0, 0, 0],
    q: [0, 0, 0, 1],
    ready: 0,
    flight: 0,
    crouch: 0,
    score: 0,
    run: 1,
    caught: 0,
    colour: 15,
    nerve: 2,
    level: 10,
    stars: 15,
    title: 8,
  }
  const old = pack(pose),
    guarded = pack({...pose, shield: true})
  assert.equal(guarded.length, 16)
  assert.equal(guarded[8] - old[8], 1 << 30)
  const decoded = unpack(guarded, 0)!
  assert.equal(decoded.shield, true)
  assert.deepEqual({...decoded, shield: false}, unpack(old, 0))
})

test('shell opens symmetrically at different frame rates and reverses without a jump', () => {
  const WIDE = 53
  function inspect(hz: number) {
    const scene = new T.Scene(),
      joint = new T.Group(),
      shell = createShell(scene, 4),
      gear = (joint.userData.gear = new T.Vector4())
    const rig = scene.children[0] as Plates,
      pose = () => Array.from(rig.geometry.attributes.position.array)
    const tick = (n: number, armed: boolean) => {
      for (let i = 0; i < n; i++) {
        joint.rotation.x += 0.015
        joint.rotation.y = 0.18 * Math.sin((i / hz) * 5)
        joint.updateMatrixWorld()
        shell.update(1 / hz, joint, armed, true)
        if (!rig.visible) continue
        assert.ok(rig.matrix.equals(joint.matrixWorld))
        const at = pose()
        for (let row = 0; row < 19; row++)
          for (let j = 0; j < WIDE; j++) {
            const a = (row * WIDE + j) * 3,
              b = (row * WIDE + WIDE - 1 - j) * 3
            assert.ok(
              Math.abs(at[a] + at[b]) < 1e-5 &&
                Math.abs(at[a + 1] - at[b + 1]) < 1e-5 &&
                Math.abs(at[a + 2] - at[b + 2]) < 1e-5,
            )
          }
      }
    }
    tick(hz / 2, true)
    const halfway = pose(),
      half = gear.x
    assert.ok(half > 0.4 && half < 0.6)
    shell.update(0, joint, false, true)
    assert.deepEqual(pose(), halfway)
    assert.equal(gear.x, half)
    tick(hz * 0.6, true)
    const last = (at: number[]) => Math.max(...at.slice(-900).filter((_, i) => i % 3 === 0))
    assert.equal(gear.x, 1)
    assert.ok(last(pose()) > last(halfway) * 1.2, 'the last plate comes later')
    tick(hz / 2, false)
    assert.equal(rig.visible, false)
    assert.equal(gear.x, 0)
    shell.dispose()
    assert.equal(scene.children.length, 0)
    return halfway.map(n => +n.toFixed(4))
  }
  assert.deepEqual(inspect(30), inspect(120))
})

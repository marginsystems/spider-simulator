import test from 'node:test'
import assert from 'node:assert/strict'
import {createRaid, resolveRoaches} from './raiders.ts'
import type {Raid, RaidEvent, RaidPose} from './raiders.ts'

const pose = (x: number, z: number, extra: Partial<RaidPose> = {}): RaidPose => ({
  id: 1,
  x,
  y: 0.0052,
  z,
  leaping: false,
  seq: 0,
  ...extra,
})
const leap = (seq: number, y = 0.012) => ({leaping: true, seq, y})
function ticks(raid: Raid, count: number, players: RaidPose[] = []) {
  const events: RaidEvent[] = []
  for (let i = 0; i < count; i++) events.push(...raid.step(1 / 60, players))
  return events
}

test('a ten-centimetre opening leap lands a hit, then a second makes it flee and return', () => {
  const raid = createRaid(),
    [bug] = raid.actors,
    p = pose(0.17, 0.035)
  const events = raid.step(1 / 60, [p])
  for (let i = 1; i <= 12; i++) {
    const t = i / 12
    Object.assign(p, {seq: 1, z: 0.035 - 0.1 * t, y: 0.0052 + 0.024 * 4 * t * (1 - t), leaping: i < 12})
    events.push(...raid.step(1 / 60, [p]))
  }
  assert.deepEqual(events, [{kind: 'hit', id: 1, bot: 0, dx: 0, dz: -1}])
  assert.equal(bug.phase, 'dazed')
  assert.equal(bug.hp, 1)
  assert.ok(bug.flash > 0)
  ticks(raid, 20, [p])
  const finish = raid.step(0.1, [pose(bug.x, bug.z, leap(2))])
  assert.equal(finish[0].kind, 'win')
  assert.equal(bug.hp, 0)
  assert.equal(bug.phase, 'flee')
  ticks(raid, 24)
  assert.equal(bug.visible, false)
  assert.equal(bug.phase, 'away')
  ticks(raid, 360)
  assert.equal(raid.actors[0], bug)
  assert.equal(bug.hp, 2)
  assert.equal(bug.visible, true)
  assert.equal(bug.phase, 'prowl')
})

test('a defeated roach pivots and scurries away from a spider when it has room', () => {
  for (const side of [-1, 1]) {
    const r = createRaid(),
      a = r.actors[0],
      x = a.x
    const here = pose(x + 0.012 * side, a.z, leap(1))
    assert.equal(r.step(0.005, [here])[0].kind, 'hit')
    assert.equal(r.step(0.005, [{...here, seq: 2}])[0].kind, 'win')
    assert.equal(a.yaw, 0)
    ticks(r, 16)
    assert.ok((a.x - x) * side < -0.07)
    assert.ok(createRaid().restore(r.save()))
  }
})

test('a fast low sweep hits between snapshots, a high pass or teleport does not', () => {
  function pass(start: number, end: number, y: number, dt: number) {
    const r = createRaid()
    r.step(0.01, [pose(start, -0.09, leap(1, y))])
    return r.step(dt, [pose(end, -0.09, leap(1, y))])
  }
  assert.equal(pass(0.116, 0.224, 0.012, 0.1)[0].kind, 'hit')
  assert.deepEqual(pass(0.116, 0.224, 0.029, 0.1), [])
  assert.deepEqual(pass(0.01, 0.34, 0.012, 0.1), [])
  assert.deepEqual(pass(-0.05, 0.17, 0.012, 0.05), [])
  assert.deepEqual(pass(0.116, 0.224, 0.012, 0.9), [])
})

test('the 36 by 13 mm body leaves space just beyond the nose and either flank', () => {
  const at = (x: number, z: number) => createRaid().step(0.01, [pose(0.17 + x, -0.09 + z, leap(1))]).length
  assert.equal(at(0.017, 0), 1)
  assert.equal(at(-0.018, 0), 0)
  assert.equal(at(0, 0.028), 1)
  assert.equal(at(0, -0.03), 0)
})

test('the first grounded snapshot still counts a close landing', () => {
  const r = createRaid()
  r.step(0.016, [pose(0.17, -0.044, leap(1, 0.028))])
  assert.equal(r.step(0.05, [pose(0.17, -0.082, {seq: 1})])[0].kind, 'hit')
  assert.deepEqual(ticks(r, 20, [pose(0.17, -0.082, {seq: 1})]), [])
})

test('one pounce cannot score twice across contacts, stale packets or a brief absence', () => {
  const r = createRaid(),
    [a, b] = r.actors,
    p = pose(a.x, a.z, leap(2))
  assert.equal(r.step(0.05, [p, p]).length, 1)
  assert.deepEqual(r.step(0.05, [pose(a.x, a.z, leap(1))]), [])
  ticks(r, 3)
  assert.deepEqual(r.step(0.05, [pose(b.x, b.z, leap(2))]), [])
  assert.equal(b.hp, 2)
  assert.deepEqual(r.step(0.05, [p]), [])
  assert.deepEqual(r.step(3, [p]), [])
  assert.equal(a.hp, 1)
})

test('two players can share the fight and only one gets the finishing hit', () => {
  const r = createRaid(),
    b = r.actors[1]
  const players = [2, 5, 9].map(id => pose(b.x, b.z, {id, ...leap(1)}))
  const events = r.step(0.05, players)
  assert.deepEqual(
    events.map(e => [e.kind, e.id, e.bot]),
    [
      ['hit', 2, 1],
      ['win', 5, 1],
    ],
  )
  for (const e of events) assert.ok(Math.abs(Math.hypot(e.dx, e.dz) - 1) < 1e-8)
  assert.deepEqual(ticks(r, 75, players), [])
})

test('a grounded spider gets a visible warning, a single bump and time to leave', () => {
  const r = createRaid(),
    a = r.actors[0],
    p = pose(0.245, -0.09)
  assert.deepEqual(ticks(r, 14, [p]), [])
  assert.equal(a.phase, 'windup')
  assert.deepEqual(ticks(r, 26, [p]), [])
  assert.equal(a.phase, 'windup')
  const events = ticks(r, 30, [p])
  assert.equal(events.length, 1)
  assert.equal(events[0].kind, 'bump')
  assert.ok(events[0].dx > 0.99)
  assert.equal(a.phase, 'dazed')
  assert.equal(a.hp, 2)
})

test('a sidestep after the warning dodges the locked charge', () => {
  const r = createRaid(),
    p = pose(0.245, -0.09)
  ticks(r, 32, [p])
  assert.equal(r.actors[0].phase, 'windup')
  p.z = -0.16
  assert.deepEqual(ticks(r, 46, [p]), [])
  assert.equal(r.actors[0].phase, 'dazed')
})

test('a hit makes the roach recoil then counterattack, including after host handoff', () => {
  const r = createRaid(),
    a = r.actors[0]
  const attacker = pose(0.183, -0.09, leap(1))
  assert.equal(r.step(0.01, [attacker])[0].kind, 'hit')
  const p = pose(0.224, -0.09, {seq: 1})
  assert.deepEqual(ticks(r, 32, [p]), [])
  assert.ok(a.x < 0.16)
  assert.equal(a.phase, 'windup')
  const next = createRaid()
  assert.ok(next.restore(r.save()))
  for (const raid of [r, next]) {
    assert.deepEqual(ticks(raid, 24, [p]), [])
    const contacts = ticks(raid, 54, [p])
    assert.deepEqual(
      contacts.map(e => e.kind),
      ['bump'],
    )
    assert.ok(contacts[0].dx > 0.99)
  }
})

test('a charge cannot bite from the tail or above the head', () => {
  for (const evade of ['tail', 'high', 'jump', 'wait']) {
    const raid = createRaid(),
      a = raid.actors[0],
      p = pose(0.245, -0.09)
    assert.deepEqual(ticks(raid, 39, [p]), [])
    assert.equal(a.phase, 'windup')
    const contact = pose(a.x + (evade === 'tail' ? -0.022 : 0.024), a.z, {
      id: 2,
      y: evade === 'high' ? 0.014 : 0.0052,
      leaping: evade === 'jump',
    })
    const hits = ticks(raid, 20, [contact])
    assert.deepEqual(
      hits.map(e => e.kind),
      evade === 'wait' ? ['bump'] : evade === 'jump' ? ['hit'] : [],
    )
  }
})

test('the left passage stays open and malformed poses cannot poison a patrol', () => {
  const r = createRaid()
  assert.deepEqual(r.step(NaN, []), [])
  assert.deepEqual(r.step(-1, []), [])
  for (let i = 0; i < 400; i++) {
    const p = pose(0.04, -0.03 - (i % 100) / 300)
    assert.deepEqual(
      r.step(0.05, [null, pose(0.17, -0.09, {id: -1, ...leap(1)}), pose(NaN, -0.09), pose(0.17, Infinity), p]),
      [],
    )
    for (const a of r.actors) {
      assert.equal(a.phase, 'prowl')
      assert.ok(a.x >= 0.045 && a.x <= 0.365 && a.z >= -0.305 && a.z <= -0.065 && a.y === 0)
      assert.ok(a.progress >= 0 && a.progress <= 1 && Number.isFinite(a.yaw))
    }
  }
})

test('walkers stop at either flank or the nose, including while a roach is stunned', () => {
  const {actors} = createRaid(),
    a = actors[0]
  a.phase = 'dazed'
  for (const angle of [0, 0.74, Math.PI, -1.4]) {
    a.yaw = angle
    for (const side of [-1, 1]) {
      const x = Math.cos(angle) * side,
        z = -Math.sin(angle) * side
      const p = pose(a.x + x * 0.032, a.z + z * 0.032)
      for (let i = 0; i < 50; i++) {
        p.x -= x * 0.002
        p.z -= z * 0.002
        resolveRoaches(p, actors, false)
        assert.ok((p.x - a.x) * x + (p.z - a.z) * z >= 0.013 - 1e-8)
      }
      assert.ok(Math.abs(Math.hypot(p.x - a.x, p.z - a.z) - 0.013) < 1e-8)
    }
  }
  a.yaw = 0
  const nose = pose(a.x, a.z + 0.021)
  resolveRoaches(nose, actors, false)
  assert.ok(Math.abs(nose.z - a.z - 0.0245) < 1e-8)
  for (const changes of [{leaping: true}, {y: 0.029}, {hp: 0}]) {
    const p = pose(a.x, a.z, changes)
    if (changes.hp === 0) a.hp = 0
    resolveRoaches(p, actors, p.leaping)
    assert.equal(p.x, a.x)
    assert.equal(p.z, a.z)
  }
})

test('a blocked approach gets a warning and one bite, with a chance to dodge or pounce', () => {
  for (const response of ['wait', 'back', 'pounce']) {
    const raid = createRaid(),
      a = raid.actors[0]
    const p = pose(a.x, a.z + 0.04)
    const events: RaidEvent[] = []
    for (let tick = 0; tick < 120; tick++) {
      p.z += tick < 30 ? -0.0015 : response === 'back' ? 0.0015 : 0
      if (tick === 30 && response === 'pounce') Object.assign(p, leap(1))
      resolveRoaches(p, raid.actors, p.leaping)
      events.push(...raid.step(1 / 120, [p]))
      if (tick === 29) {
        assert.equal(a.phase, 'windup')
        assert.equal(events.length, 0)
      }
    }
    assert.deepEqual(
      events.map(e => e.kind),
      response === 'wait' ? ['bump'] : response === 'back' ? [] : ['hit'],
    )
    if (response === 'wait') assert.ok(events[0].dz > 0.99)
  }
})

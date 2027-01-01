import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {kitchen, firstRound} from '../tools/beginner.ts'
import {createPlayer, START} from '../src/player.ts'
import {sighted} from '../src/hunt.ts'
import type {FirstRoundOptions} from '../tools/beginner.ts'
import type {PlayerEvents} from '../src/player.ts'
const {createFlies} = await import('../src/flies.ts'),
  bvh = await kitchen()

test('a beginner catches the first fly within seconds', () => {
  const all = Array.from({length: 40}, (_, i) => firstRound(bvh, i + 1).time).sort((a, b) => a - b)
  assert.ok(all[20] < 6, 'half need ' + all[20].toFixed(1) + ' s')
  assert.ok(all[35] < 20, '90% need ' + all[35].toFixed(1) + ' s')
})
test('the open kitchen is as kind to a beginner, also to one who reads the controls first', () => {
  const play = (n: number, how?: FirstRoundOptions) =>
      Array.from({length: n}, (_, i) => firstRound(bvh, i + 1, {open: true, ...how})).sort((a, b) => a.time - b.time),
    all = play(20),
    late = play(10, {reads: 25})
  assert.ok(all[10].time < 6, 'half need ' + all[10].time.toFixed(1) + ' s')
  assert.ok(all[17].time < 20, '90% need ' + all[17].time.toFixed(1) + ' s')
  assert.ok(late[8].time < 45, 'after 25 s of reading 90% need until ' + late[8].time.toFixed(1) + ' s')
  for (const r of [...all, ...late])
    assert.ok(
      !r.struck || r.struck > r.time,
      `the swatter came after ${r.struck?.toFixed(1)} s, before the first catch`,
    )
})
test('the second and the third fly are no harder to find than the first', () => {
  const all = Array.from({length: 24}, (_, i) => firstRound(bvh, i + 1, {open: true, want: 3, most: 120}))
    .map(r => r.times[2] - r.times[0] || Infinity)
    .sort((a, b) => a - b)
  assert.ok(all[12] < 20, 'half need ' + all[12].toFixed(1) + ' s from the first to the third')
  assert.ok(all[19] < 40, '80% need ' + all[19].toFixed(1) + ' s')
})
test('every round begins with a fly ahead, the nearest one, that can be reached with a leap and stays for a while', () => {
  const player = createPlayer(bvh, new Proxy({} as PlayerEvents, {get: () => () => {}})),
    idle = new T.Vector2(),
    to = new T.Vector3()
  const F = createFlies(new T.Scene(), bvh),
    yaw = Math.atan2(-START.look.x, -START.look.z),
    far = new T.Vector3(0, -9, 0),
    quat = new T.Quaternion()
  for (let n = 0; n < 300; n++) {
    const f = F.reset(null, {from: START.at, look: START.look, shy: 1})
    assert.ok(f, `round ${n}: no room for it`)
    const d = f.pos.clone().sub(START.at),
      off = Math.abs(Math.atan2(Math.sin(Math.atan2(-d.x, -d.z) - yaw), Math.cos(Math.atan2(-d.x, -d.z) - yaw)))
    assert.ok(
      d.length() > 0.13 && d.length() < 0.2 && off < 0.86 && f.pos.y < 0.006,
      `round ${n}: ${(d.length() * 100).toFixed(1)} cm away, ${off.toFixed(2)} rad off, ${(f.pos.y * 100).toFixed(1)} cm up`,
    )
    assert.ok(
      F.flies.every(o => o === f || o.pos.distanceTo(START.at) > d.length()),
      `round ${n}: the arrow points to another fly`,
    )
    player.reset()
    player.pos.copy(f.pos).addScaledVector(to.copy(d).setY(0).normalize(), -0.09).setY(START.at.y)
    const at = Math.atan2(-d.x, -d.z)
    assert.equal(sighted(F.flies, player, at, bvh), f, `round ${n}: it looks at another fly`)
    player.press()
    player.plan(idle, at, f.pos)
    assert.ok(player.prey, `round ${n}: something is in the way of the leap`)
  }
  const f = F.flies[0],
    was = f.pos.clone()
  for (let t = 0; t < 30; t += 1 / 60)
    F.update(
      1 / 60,
      t,
      far,
      {airborne: false, speed: 0, mouth: far, quat},
      () => {},
      () => {},
    )
  assert.ok(f.pos.distanceTo(was) < 1e-6, 'it left within 30 seconds')
})

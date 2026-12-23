// The first half minute decides whether someone stays: a beginner needs a fly in sight, and a catch soon.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {kitchen, firstRound} from '../tools/beginner.mjs'
import {START} from '../src/player.js'
import {sighted} from '../src/hunt.js'
const {createFlies} = await import('../src/flies.js'), bvh = await kitchen()

test('a beginner catches the first fly within seconds', () => {
  const all = Array.from({length: 40}, (_, i) => firstRound(bvh, i + 1).time).sort((a, b) => a - b)
  assert.ok(all[20] < 6, 'half need ' + all[20].toFixed(1) + ' s'); assert.ok(all[35] < 20, '90% need ' + all[35].toFixed(1) + ' s')
})
test('every round begins with a fly ahead, down on the table, that stays for a while', () => {
  const F = createFlies(new T.Scene(), bvh), yaw = Math.atan2(-START.look.x, -START.look.z), up = new T.Vector3(0, 1, 0), far = new T.Vector3(0, -9, 0), quat = new T.Quaternion()
  for (let n = 0; n < 200; n++) {
    F.reset(null, {from: START.at, look: START.look, shy: 1}); const f = F.flies[0], d = f.pos.clone().sub(START.at), off = Math.abs(Math.atan2(Math.sin(Math.atan2(-d.x, -d.z) - yaw), Math.cos(Math.atan2(-d.x, -d.z) - yaw)))
    assert.ok(d.length() > .13 && d.length() < .2 && off < .6 && f.pos.y < .006, `round ${n}: ${(d.length() * 100).toFixed(1)} cm away, ${off.toFixed(2)} rad off, ${(f.pos.y * 100).toFixed(1)} cm up`)
    assert.ok(F.flies.every(o => o === f || o.pos.distanceTo(f.pos) > .05), 'another fly sits on it')
  }
  const f = F.flies[0], was = f.pos.clone(); for (let t = 0; t < 30; t += 1 / 60) F.update(1 / 60, t, far, {airborne: false, speed: 0, mouth: far, quat}, () => {}, () => {})
  assert.ok(f.pos.distanceTo(was) < 1e-6, 'it left within 30 seconds')
  // From where it can be reached, the spider looks straight at it.
  const near = f.pos.clone().addScaledVector(f.pos.clone().sub(START.at).setY(0).normalize(), -.09).setY(START.at.y); assert.equal(sighted([f], {pos: near, up}, Math.atan2(-(f.pos.x - near.x), -(f.pos.z - near.z)), bvh), f)
})

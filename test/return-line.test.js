import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3 as V} from 'three'
import {createReturnLine} from '../src/return-line.js'

function rig() {
  let t = 0
  const player = {mode: 'ground', pos: new V(), ride(path, reverse) { this.riding = {path, reverse}; return true }}
  const skills = {level: 2}, label = {}, timer = {}
  const button = {querySelector: q => q === 'strong' ? label : timer, classList: {toggle() {}}, setAttribute() {}}
  const message = [], shown = []
  const line = createReturnLine({player, skills, button, sound() {}, toast: msg => message.push(msg), now: () => t})
  return {line, player, skills, button, label, message, step(s, playing = true) {
    t += s
    return line.frame({showLine: (path, time) => shown.push([path, time])}, playing)
  }, shown}
}
const route = {points: [new V(0, .1, 0), new V(.1, 0, 0)]}

test('weaving unlocks at level 3, can be cancelled and never spends a previous line on a failed jump', () => {
  const {line, player, skills, button, step, label} = rig()
  step(0); line.action()
  assert.ok(!player.weave && button.hidden)
  skills.level++
  step(0); line.action()
  assert.equal(player.weave, true)
  step(.1, false)
  assert.equal(player.weave, false)
  line.action(); line.action()
  assert.equal(player.weave, false)
  line.action(); player.weave = false; line.launched(); line.woven(route)
  step(9); line.action()
  assert.equal(player.weave, false)
  step(1); line.action()
  assert.equal(player.weave, true)
  line.launched(); line.woven(null)
  assert.equal(line.path, route)
  player.pos.copy(route.points[1]); step(0)
  assert.equal(label.textContent, 'Climb')
  line.action()
  assert.equal(player.riding.reverse, true)
  player.riding = null
  player.pos.copy(route.points[0]); step(0)
  assert.equal(label.textContent, 'Ride')
  line.action()
  assert.equal(player.riding.reverse, false)
})

test('one live line expires in real time after 45s, preserves a rider to dismount and clears on death', () => {
  const {line, skills, player, step, shown} = rig()
  skills.level++
  line.woven(route)
  const other = {points: [new V(), new V(.4, 0, 0)]}
  step(12)
  line.woven(other)
  assert.equal(step(44.9).points, other.points)
  line.action()
  assert.ok(player.riding)
  step(.2)
  assert.equal(line.path, other)
  player.riding = null
  assert.equal(step(0), null)
  assert.deepEqual(shown.at(-1), [null, 0])
  line.woven(route); line.clear()
  assert.equal(step(0), null)
  assert.deepEqual(shown.at(-1), [null, 0])
})

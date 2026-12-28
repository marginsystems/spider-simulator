import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createReturnLine, LIFE, COOLDOWN, GRACE} from '../src/return-line.js'
import {PRESENT_MS} from '../src/net/track.js'
import {createPlayer} from '../src/player.js'
import {weavePath} from '../src/line-path.js'

const V = T.Vector3, idle = new T.Vector2(), ahead = new T.Vector2(0, 1), up = new V(0, 1, 0), plane = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2))
// Strung between two posts, high enough to hang from: the ends are where a jump of the player began and ended.
const boxes = [[-.2, .1], [.2, .16]].map(([x, h]) => new T.BoxGeometry(.05, h, .05).translate(x, h / 2, 0)), merged = [new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ...boxes].map(g => g.toNonIndexed().attributes.position.array)
const all = new Float32Array(merged.reduce((n, a) => n + a.length, 0)); merged.reduce((o, a) => (all.set(a, o), o + a.length), 0)
const posts = new MeshBVH(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(all, 3)))
const flight = [[-.2, .1052], [-.1, .16], [0, .2], [.1, .2], [.2, .1652]].map(([x, y]) => new V(x, y, 0))
const route = () => weavePath(posts, flight, [up, up], .0052)

function rig(bvh = posts) {
  let t = 100, caught = 0
  const player = createPlayer(bvh, {jump() { line.launched() }, land() {}, woven(path) { line.woven(path) }, caught() { caught++ }}), skills = {level: 2}, label = {}, timer = {}, lit = new Set()
  const button = {querySelector: q => q === 'strong' ? label : q === 'small' ? timer : null, classList: {toggle: (n, on) => on ? lit.add(n) : lit.delete(n)}, setAttribute() {}}
  const message = [], shown = [], sounds = [], hints = []
  const line = createReturnLine({player, skills, button, sound: n => sounds.push(n), toast: msg => message.push(msg), hint: text => hints.push(text), now: () => t}); player.reset()
  function step(s, playing = true, input = idle) {
    let out; for (let left = s; left > 1e-9; left -= 1 / 60) { const dt = Math.min(left, 1 / 60); t += dt; player.update(dt, input, 0); out = line.frame({showLine: (path, time) => shown.push([path, time])}, playing, dt) }
    return out ?? line.frame({showLine: (path, time) => shown.push([path, time])}, playing, 0)
  }
  const stand = path => { player.pos.copy(path.points[0]).addScaledVector(up, .005); player.mode = 'ground' }
  return {line, player, skills, button, label, message, hints, step, shown, sounds, lit, stand, get caught() { return caught }}
}

test('weaving unlocks at level 3, can be cancelled and never spends a previous line on a failed jump', () => {
  const {line, player, skills, button, step, label, message, stand} = rig(), first = route(); assert.ok(first)
  step(0); line.press(); line.release()
  assert.ok(!player.weave && button.hidden); assert.match(message[0], /level 3/)
  skills.level++
  step(0); line.press(); line.release()
  assert.equal(player.weave, true); assert.equal(label.textContent, 'Weave'); step(0); assert.equal(label.textContent, 'Ready')
  step(.1, false); assert.equal(player.weave, false)
  line.press(); line.press(); assert.equal(player.weave, false)
  line.press(); player.weave = false; line.launched(); line.woven(first)
  player.pos.set(.6, .0052, .6); step(9); line.press(); line.release()
  assert.equal(player.weave, false, 'a fresh line cannot be replaced yet')
  step(COOLDOWN - 9 + .1); line.press(); line.release(); assert.equal(player.weave, true)
  line.launched(); line.woven(null); assert.equal(line.path, first)
  stand(first); step(1 / 60); assert.equal(label.textContent, 'Climb'); player.weave = false
  line.press(); line.release(); assert.equal(player.mode, 'silk'); step(1 / 60); assert.equal(label.textContent, 'On silk')
})

test('riding, leaping off and catching it again never winds the clock back, and it breaks under whoever hangs there too long', () => {
  const {line, skills, player, step, shown, stand, label, sounds, lit} = rig(); skills.level = 3; line.woven(route()); stand(line.path)
  step(.1); line.press(); line.release(); assert.equal(player.mode, 'silk'); step(1.6, true, ahead); step(.4); assert.equal(player.riding.hang, 1)
  player.press(); for (let i = 0; i < 20; i++) { player.plan(idle, 0, null, -.9); step(1 / 60) } player.release(); step(.12); assert.equal(player.mode, 'air')
  line.path.sway.rest(line.path.length / 2, player.pos).y += .03; player.vel.set(0, -.8, 0); line.press(); assert.ok(player.grab, 'held in the air it feels for the strand'); step(.1); assert.equal(player.mode, 'silk'); line.release()
  const left = shown.at(-1)[1], before = step(0).left; assert.ok(before < LIFE - 2.4 && left === before, 'the time runs on: ' + before)
  step(before - .2); assert.equal(player.mode, 'silk'); assert.ok(lit.has('fading') && sounds.includes('creak'))
  step(.4); assert.equal(player.mode, 'silk', 'its feet are still on it'); assert.equal(shown.at(-1)[1], 0); assert.equal(label.textContent, 'Breaking')
  step(GRACE); assert.notEqual(player.mode, 'silk'); assert.equal(player.riding, null); assert.equal(line.path, null); assert.ok(sounds.includes('snapped')); assert.deepEqual(shown.at(-1), [null, 0])
  assert.ok(GRACE * 1000 < PRESENT_MS - 1000, 'before the others stop believing in it')
})

test('an empty line goes when its time is up, a new one takes its place, and death clears it', () => {
  const {line, skills, player, step, shown} = rig(); skills.level = 3; player.pos.set(.6, .0052, .6); const other = route()
  line.woven(route()); step(12); line.woven(other); assert.equal(line.path, other); step(44.8); assert.equal(line.path, other); step(.3); assert.equal(line.path, null); assert.deepEqual(shown.at(-1), [null, 0])
  line.woven(route()); line.clear(); assert.equal(step(0), null); assert.equal(player.line, null); assert.deepEqual(shown.at(-1), [null, 0])
})

test('it lights up where the claws would take hold, on the ground and in a fall', () => {
  const {line, skills, player, step, stand, label, button} = rig(); skills.level = 3; line.woven(route()); stand(line.path); let seen; for (let i = 0; i < 30; i++) seen = step(1 / 60)
  assert.ok(seen.glow > .9 && seen.at.distanceTo(line.path.points[0]) < .01); player.pos.set(.6, .0052, .6); for (let i = 0; i < 60; i++) seen = step(1 / 60); assert.ok(seen.glow < .01); assert.equal(line.feel, null)
  player.mode = 'air'; player.airTime = .2; player.flight = 1; line.path.sway.rest(line.path.length / 2, player.pos).y += .035; player.vel.set(0, .3, 0); step(1 / 60); assert.equal(label.textContent, 'Hold to grab'); assert.equal(line.feel, null)
  line.press(); player.vel.set(0, .4, 0); step(1 / 60); step(1 / 60); assert.equal(label.textContent, 'Reaching'); assert.ok(line.feel?.k > 0, 'its legs go out for it'); assert.equal(button.disabled, false)
  step(1); assert.equal(player.mode, 'silk'); assert.equal(line.feel, null)
})

test('the first two rides and leaps say which keys to use, after that it is quiet', () => {
  const {line, player, skills, hints, step, stand} = rig(); skills.level = 3; const path = route(); step(0); line.woven(path); stand(path)
  for (let i = 0; i < 4; i++) {
    stand(path); step(0); line.press(); line.release(); assert.equal(player.mode, 'silk'); step(.8, true, ahead)
    player.press(); for (let n = 0; n < 20; n++) { player.plan(idle, 0); step(1 / 60) } player.release(); step(.3); assert.notEqual(player.mode, 'silk'); step(1)
  }
  assert.deepEqual(hints.map(h => h.split(' ')[0]), ['W', 'Hold', 'W', 'Hold'])
})

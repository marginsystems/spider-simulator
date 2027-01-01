import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createReturnLine, LIFE, COOLDOWN, GRACE} from '../src/return-line.ts'
import type {LineRoom, WovenLine} from '../src/return-line.ts'
import {createLines} from '../src/net/lines.ts'
import type {LineOwner, VisibleLine} from '../src/net/lines.ts'
import {PRESENT_MS} from '../src/net/track.ts'
import {createPlayer} from '../src/player.ts'
import {mount} from '../src/silk-ride.ts'
import {weavePath} from '../src/line-path.ts'
import type {SilkPath} from '../src/line-path.ts'
import type {Feel} from '../src/spider.ts'
import type {Neighbour} from '../src/walkover.ts'

type Owner = LineOwner & {path?: SilkPath; silk?: VisibleLine; state: {t: number}}
type FakeButton = {
  querySelector(q: string): Element | null
  setAttribute(name: string, value: string): void
  classList: {toggle(n: string, on: boolean): boolean | Set<string>}
} & Partial<Pick<HTMLButtonElement, 'hidden' | 'disabled'>>

const V = T.Vector3,
  idle = new T.Vector2(),
  ahead = new T.Vector2(0, 1),
  up = new V(0, 1, 0)
const boxes = [
    [-0.2, 0.1],
    [0.2, 0.16],
  ].map(([x, h]) => new T.BoxGeometry(0.05, h, 0.05).translate(x, h / 2, 0)),
  merged = [new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ...boxes].map(
    g => g.toNonIndexed().attributes.position.array,
  )
const all = new Float32Array(merged.reduce((n, a) => n + a.length, 0))
merged.reduce((o, a) => (all.set(a, o), o + a.length), 0)
const posts = new MeshBVH(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(all, 3)))
const flight = [
  [-0.2, 0.1052],
  [-0.1, 0.16],
  [0, 0.2],
  [0.1, 0.2],
  [0.2, 0.1652],
].map(([x, y]) => new V(x, y, 0))
const route = () => weavePath(posts, flight, [up, up], 0.0052)!

function rig(bvh = posts, read: (t: number) => VisibleLine[] = () => []) {
  let t = 100,
    caught = 0
  const player = createPlayer(bvh, {
      jump() {
        line.launched()
      },
      land() {},
      woven(path) {
        line.woven(path)
      },
      caught() {
        caught++
      },
    }),
    skills = {level: 2},
    label = {} as HTMLElement,
    timer = {} as HTMLElement,
    lit = new Set<string>()
  const button: FakeButton = {
    querySelector: (q: string) => (q === 'strong' ? label : q === 'small' ? timer : null),
    classList: {toggle: (n: string, on: boolean) => (on ? lit.add(n) : lit.delete(n))},
    setAttribute() {},
  }
  const message: string[] = [],
    shown: [path: SilkPath | null, time: number][] = [],
    sounds: string[] = [],
    hints: string[] = []
  const line = createReturnLine({
    player,
    skills,
    button: button as HTMLButtonElement,
    sound: n => sounds.push(n),
    toast: msg => message.push(msg),
    hint: text => hints.push(text),
    now: () => t,
  })
  player.reset()
  const net: LineRoom = {showLine: (path, time) => shown.push([path, time])}
  function step(s: number, playing = true, input = idle) {
    let out: WovenLine | null
    do {
      const dt = Math.min(s, 1 / 60)
      t += dt
      s -= dt
      net.lines = read(t)
      line.sync(net)
      if (dt) player.update(dt, input, 0)
      out = line.frame(net, playing, dt)
    } while (s > 1e-9)
    return out
  }
  const stand = (path: SilkPath) => {
    player.pos.copy(path.points[0]).addScaledVector(up, 0.005)
    player.mode = 'ground'
  }
  return {
    line,
    player,
    skills,
    button,
    label,
    message,
    hints,
    step,
    shown,
    sounds,
    lit,
    stand,
    get caught() {
      return caught
    },
  }
}

function visitor() {
  const owner = {here: true, state: {here: true, run: 1, level: 3}} as Owner,
    receiver = createLines(new Map([[2, owner]]))
  const sender = createLines(new Map(), event => {
    receiver.hear(2, event, event.at)
    return true
  })
  let ends = 0,
    previous: SilkPath | undefined
  const it = rig(posts, t => {
    const now = (owner.state.t = Math.round(t * 1000))
    if (owner.path !== previous) {
      previous = owner.path
      ends = t + LIFE
    }
    sender.show(owner.path, ends - t)
    sender.step(now, 1)
    return receiver.read(now)
  })
  return {it, owner}
}

const otherLine = () => weavePath(posts, [new V(0.3, 0.0052, 0.3), new V(0.5, 0.0052, 0.3)], [up, up], 0.0052)!

test('a rival strand unlocks at level 3 and can be boarded during the cooldown without taking ownership', () => {
  const {it, owner} = visitor(),
    {line, player, skills, step, stand, label, shown} = it
  owner.path = route()
  stand(owner.path)
  step(0)
  line.press()
  line.release()
  assert.equal(player.mode, 'ground')
  assert.equal(player.shared.length, 0)
  assert.equal(player.weave, false)
  skills.level = 3
  const own = otherLine()
  line.woven(own)
  step(0.1)
  const strand = owner.silk!
  assert.notEqual(strand.sway, owner.path!.sway)
  assert.equal(label.textContent, 'Climb')
  assert.ok(strand.glow > 0)
  line.press()
  line.release()
  assert.equal(player.riding?.line, strand.sway)
  step(1.6, true, ahead)
  step(0.6)
  assert.equal(owner.silk, strand, 'the next broadcast keeps the same strand')
  assert.equal(player.shared.length, 1)
  assert.equal(player.shared[0], player.riding.path)
  assert.equal(player.riding!.hang, 1)
  assert.equal(player.line, own)
  assert.ok(
    shown.every(([path]) => !path || path === own),
    'the visitor never advertises the borrowed line',
  )
})

test('a falling visitor catches the middle of a rival strand and stays on it when its own runs out', () => {
  const {it, owner} = visitor(),
    {line, player, skills, step, shown, sounds} = it
  skills.level = 3
  player.pos.set(0.6, 0.0052, 0.6)
  line.woven(otherLine())
  step(LIFE - 0.2)
  owner.path = route()
  player.mode = 'air'
  player.airTime = 0.2
  player.flight = 1
  owner.path.sway.rest(owner.path.length / 2, player.pos).y += 0.035
  player.vel.set(0, -0.8, 0)
  step(0)
  line.press()
  step(0.1)
  line.release()
  assert.equal(it.caught, 1)
  assert.equal(player.riding?.line, owner.silk!.sway)
  assert.ok(Math.abs(player.riding.t - 0.5) < 0.08)
  step(0.6)
  assert.equal(player.riding?.line, owner.silk!.sway)
  assert.equal(line.path, null)
  assert.deepEqual(shown.at(-1), [null, 0])
  assert.ok(!sounds.includes('snapped'))
})

test('replacement and disconnect each release a visitor once, at its current position', () => {
  for (const change of ['replace', 'disconnect']) {
    const {it, owner} = visitor(),
      {line, player, skills, step, stand, sounds} = it
    skills.level = 3
    owner.path = route()
    stand(owner.path)
    step(0)
    line.press()
    line.release()
    step(1.6, true, ahead)
    step(0.2)
    const strand = owner.silk!,
      before = player.pos.clone()
    assert.equal(player.riding?.line, strand.sway)
    assert.ok(strand.sway.loaded)
    if (change === 'replace') owner.path = otherLine()
    else owner.here = false
    step(0)
    assert.equal(player.mode, 'air')
    assert.equal(player.riding, null)
    assert.ok(player.pos.equals(before))
    assert.equal(strand.sway.loaded, false)
    step(0.1)
    assert.equal(sounds.filter(s => s === 'snapped').length, 1)
  }
})

test('weaving unlocks at level 3, can be cancelled and never spends a previous line on a failed jump', () => {
  const {line, player, skills, button, step, label, message, stand} = rig(),
    first = route()
  assert.ok(first)
  step(0)
  line.press()
  line.release()
  assert.ok(!player.weave && button.hidden)
  assert.match(message[0], /level 3/)
  skills.level++
  step(0)
  line.press()
  line.release()
  assert.equal(player.weave, true)
  assert.equal(label.textContent, 'Weave')
  step(0)
  assert.equal(label.textContent, 'Ready')
  step(0.1, false)
  assert.equal(player.weave, false)
  line.press()
  line.press()
  assert.equal(player.weave, false)
  line.press()
  player.weave = false
  line.launched()
  line.woven(first)
  player.pos.set(0.6, 0.0052, 0.6)
  step(9)
  line.press()
  line.release()
  assert.equal(player.weave, false, 'a fresh line cannot be replaced yet')
  step(COOLDOWN - 9 + 0.1)
  line.press()
  line.release()
  assert.equal(player.weave, true)
  line.launched()
  line.woven(null)
  assert.equal(line.path, first)
  stand(first)
  step(1 / 60)
  assert.equal(label.textContent, 'Climb')
  player.weave = false
  line.press()
  line.release()
  assert.equal(player.mode, 'silk')
  step(1 / 60)
  assert.equal(label.textContent, 'On silk')
})

test('riding, leaping off and catching it again never winds the clock back, and it breaks under whoever hangs there too long', () => {
  const {line, skills, player, step, shown, stand, label, sounds, lit} = rig()
  skills.level = 3
  line.woven(route())
  stand(line.path!)
  step(0.1)
  line.press()
  line.release()
  assert.equal(player.mode, 'silk')
  step(1.6, true, ahead)
  step(0.4)
  assert.equal(player.riding!.hang, 1)
  player.press()
  for (let i = 0; i < 20; i++) {
    player.plan(idle, 0, null, -0.9)
    step(1 / 60)
  }
  player.release()
  step(0.12)
  assert.equal(player.mode, 'air')
  line.path!.sway.rest(line.path!.length / 2, player.pos).y += 0.03
  player.vel.set(0, -0.8, 0)
  line.press()
  assert.ok(player.grab, 'held in the air it feels for the strand')
  step(0.1)
  assert.equal(player.mode, 'silk')
  line.release()
  const left = shown.at(-1)![1],
    before = step(0)!.left
  assert.ok(before < LIFE - 2.4 && left === before, 'the time runs on: ' + before)
  step(before - 0.2)
  assert.equal(player.mode, 'silk')
  assert.ok(lit.has('fading') && sounds.includes('creak'))
  step(0.4)
  assert.equal(player.mode, 'silk', 'its feet are still on it')
  assert.equal(shown.at(-1)![1], 0)
  assert.equal(label.textContent, 'Breaking')
  step(GRACE)
  assert.notEqual(player.mode, 'silk')
  assert.equal(player.riding, null)
  assert.equal(line.path, null)
  assert.ok(sounds.includes('snapped'))
  assert.deepEqual(shown.at(-1), [null, 0])
  assert.ok(GRACE * 1000 < PRESENT_MS - 1000, 'before the others stop believing in it')
})

test('an empty line goes when its time is up, a new one takes its place, and death clears it', () => {
  const {line, skills, player, step, shown} = rig()
  skills.level = 3
  player.pos.set(0.6, 0.0052, 0.6)
  const other = route()
  line.woven(route())
  step(12)
  line.woven(other)
  assert.equal(line.path, other)
  step(44.8)
  assert.equal(line.path, other)
  step(0.3)
  assert.equal(line.path, null)
  assert.deepEqual(shown.at(-1), [null, 0])
  line.woven(route())
  line.clear()
  assert.equal(step(0), null)
  assert.equal(player.line, null)
  assert.deepEqual(shown.at(-1), [null, 0])
})

test('it lights up where the claws would take hold, on the ground and in a fall', () => {
  const {line, skills, player, step, stand, label, button} = rig()
  skills.level = 3
  line.woven(route())
  stand(line.path!)
  let seen!: WovenLine
  for (let i = 0; i < 30; i++) seen = step(1 / 60)!
  assert.ok(seen.glow > 0.9 && seen.at.distanceTo(line.path!.points[0]) < 0.01)
  player.pos.set(0.6, 0.0052, 0.6)
  for (let i = 0; i < 60; i++) seen = step(1 / 60)!
  assert.ok(seen.glow < 0.01)
  assert.equal(line.feel, null)
  player.mode = 'air'
  player.airTime = 0.2
  player.flight = 1
  line.path!.sway.rest(line.path!.length / 2, player.pos).y += 0.035
  player.vel.set(0, 0.3, 0)
  step(1 / 60)
  assert.equal(label.textContent, 'Hold to grab')
  assert.equal(line.feel, null)
  line.press()
  player.vel.set(0, 0.4, 0)
  step(1 / 60)
  step(1 / 60)
  assert.equal(label.textContent, 'Reaching')
  assert.ok(((line.feel as Feel | null)?.k as number) > 0, 'its legs go out for it')
  assert.equal(button.disabled, false)
  step(1)
  assert.equal(player.mode, 'silk')
  assert.equal(line.feel, null)
})

test('the first two rides and leaps say which keys to use, after that it is quiet', () => {
  const {line, player, skills, hints, step, stand} = rig()
  skills.level = 3
  const path = route()
  step(0)
  line.woven(path)
  stand(path)
  for (let i = 0; i < 4; i++) {
    stand(path)
    step(0)
    line.press()
    line.release()
    assert.equal(player.mode, 'silk')
    step(0.8, true, ahead)
    player.press()
    for (let n = 0; n < 20; n++) {
      player.plan(idle, 0)
      step(1 / 60)
    }
    player.release()
    step(0.3)
    assert.notEqual(player.mode, 'silk')
    step(1)
  }
  assert.deepEqual(
    hints.map(h => h.split(' ')[0]),
    ['W', 'Hold', 'W', 'Hold'],
  )
})

test('a catch follows a strand still moving after the last rider jumped off', () => {
  const {player} = rig(),
    path = route(),
    {sway} = path
  const middle = sway.length / 2
  sway.pluck(middle, new V(0, 0, 0.24))
  sway.step(1 / 60)
  assert.ok(sway.ringing && !sway.loaded)
  sway.at(middle, player.pos).y += 0.009
  player.vel.set(0, -0.3, 0)
  const ride = mount(posts, player, path, 0.0052, true)
  assert.ok(ride)
  const initial = sway.give(ride.at, new V())
  assert.ok(initial.length() > 0.001)
  assert.ok(ride.give.distanceTo(initial) < 1e-8)
  assert.ok(ride.grip.distanceTo(sway.at(ride.at, new V())) < 1e-8)
})

test('two riders catching the same millimetre can separate in either direction', () => {
  for (const y of [-1, 1]) {
    const starts: number[] = []
    for (const side of [-1, 1]) {
      const {player, line, stand, skills, step} = rig()
      skills.level = 3
      line.woven(route())
      stand(line.path!)
      line.press()
      line.release()
      step(1.3, true, ahead)
      step(0.3)
      const {at, line: silk} = player.riding!
      player.crowd = [{side, riding: {line: silk, at} as Neighbour['riding']} as Neighbour]
      step(0.06, true, new T.Vector2(0, y))
      starts.push(player.riding!.at - at)
    }
    assert.equal(starts.filter(n => Math.abs(n) > 0.001).length, 1, 'only the leader advances')
    assert.equal(starts.filter(n => n === 0).length, 1, 'the follower holds')
  }
})

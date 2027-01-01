import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSpider, RIDE} from '../src/spider.ts'
import {createRival} from '../src/net/rivals.ts'
import type {Footage} from '../src/net/rivals.ts'
import type {Pose, Spider} from '../src/spider.ts'

type Seen = NonNullable<ReturnType<Footage['at']>>

const V = T.Vector3,
  flat = (p: T.Vector3, out: T.Vector3) => out.copy(p).setY(0),
  still = new V()
const s = createSpider({density: 0.01})
const bones = (s: Spider) => [s.body, s.head, s.tail, ...s.legs.flatMap(l => l.bones), ...s.palps.flatMap(p => p.bones)]
const tips = (s: Spider) =>
  s.legs.map(l => {
    s.body.updateMatrix()
    return new V(0, l.bone[2], 0).applyMatrix4(l.bones[2].matrix).applyMatrix4(s.body.matrix)
  })
const sound = (s: Spider) =>
  bones(s).every(b => [...b.position, ...b.quaternion.toArray(), ...b.scale].every(Number.isFinite))
function stand() {
  s.whole()
  s.root.position.set(0, RIDE * 0.001, 0)
  s.root.quaternion.identity()
  s.plant(flat)
  go(60)
}
function go(frames: number, pose: Partial<Pose> = {}, each: (i: number) => void = () => {}, dt = 1 / 60) {
  for (let i = 0; i < frames; i++) {
    s.update(dt, {grounded: true, velocity: still, surface: flat, ...pose})
    each(i)
  }
}
const most = (a: T.Vector3[], b: T.Vector3[]) => Math.max(...a.map((p, i) => p.distanceTo(b[i])))

test('no mix of the poses breaks a bone', () => {
  const v = new V()
  for (let mix = 0; mix < 64; mix++) {
    const on = (n: number) => (mix >> n) & 1,
      pose = {
        threat: on(0),
        hurt: on(1),
        beaten: on(2),
        wave: on(3),
        crouch: on(4),
        ready: on(4),
        grounded: !on(5),
        flight: 0.4,
        near: 0.5,
      }
    stand()
    v.set(0.05, 0, 0.12)
    go(24, {...pose, velocity: v}, i => {
      s.root.position.addScaledVector(v, 1 / 60)
      s.root.rotation.y = i * 0.05
      assert.ok(sound(s), JSON.stringify(pose))
    })
    go(6, {...pose, squash: 1}, () => assert.ok(sound(s)))
    go(6, {}, () => assert.ok(sound(s)))
  }
  stand()
  go(1, {threat: 1, hurt: 1, beaten: 0.5}, undefined, 0)
  assert.ok(sound(s), 'a frame without time')
})
test('a threat lifts the front feet high and wide, and the other feet stay on the ground', () => {
  stand()
  const before = tips(s)
  go(60, {threat: 1})
  const after = tips(s)
  s.legs.forEach((l, i) => {
    if (l.row === 0) {
      assert.ok(after[i].y > 6, 'a front foot is only at ' + after[i].y)
      assert.ok(l.side * after[i].x > l.side * before[i].x + 2.5, 'not spread')
    } else
      assert.ok(Math.abs(after[i].y + RIDE) < 0.3, `a foot of row ${l.row + 1} left the ground: ${after[i].y + RIDE}`)
  })
  assert.ok(s.body.position.y > 1 && s.body.position.z > 0.8, 'the body does not rise and lean forward')
})
test('the threat goes on while it walks', () => {
  stand()
  go(40, {threat: 1})
  const v = new V(0, 0, 0.1)
  let low = 99,
    steps = 0
  go(90, {threat: 1, velocity: v}, () => {
    s.root.position.addScaledVector(v, 1 / 60)
    tips(s).forEach((p, i) => {
      if (s.legs[i].row === 0) low = Math.min(low, p.y)
      else if (s.legs[i].step < 1) steps++
    })
  })
  assert.ok(low > 5, 'a front foot came down to ' + low)
  assert.ok(steps > 40, 'the other legs do not walk')
})
test('a hit pulls the legs in once, and then it stands again though `hurt` is still held', () => {
  stand()
  const before = tips(s),
    span = (p: T.Vector3[]) => p.reduce((n, q) => n + Math.hypot(q.x, q.z), 0) / 8
  let least = 99,
    shaken = 0
  go(100, {hurt: 1}, i => {
    least = Math.min(least, span(tips(s)))
    if (i > 20) shaken = Math.max(shaken, Math.abs(s.body.position.x))
  })
  assert.ok(least < span(before) - 2, `drawn in from ${span(before)} to ${least} only`)
  assert.ok(shaken > 0.25, 'it does not shake itself')
  assert.ok(most(before, tips(s)) < 0.5, 'it does not stand as before')
  go(5)
  least = 99
  go(20, {hurt: 1}, () => {
    least = Math.min(least, span(tips(s)))
  })
  assert.ok(least < span(before) - 2, 'a second hit does not show')
})
test('beaten, it draws all feet in over the belly, twitches and lies still', () => {
  stand()
  s.root.rotation.z = Math.PI
  const before = tips(s)
  go(75, {beaten: 1})
  const after = tips(s)
  before.forEach((p, i) =>
    assert.ok(Math.hypot(after[i].x, after[i].z - 3) < Math.hypot(p.x, p.z - 3) * 0.75, `foot ${i} stayed out`),
  )
  let was = tips(s),
    moved = 0
  go(75, {beaten: 1}, () => {
    const now = tips(s)
    moved = Math.max(moved, most(was, now))
    was = now
  })
  assert.ok(moved > 0.05, 'no twitch')
  moved = 0
  go(60, {beaten: 1}, () => {
    const now = tips(s)
    moved = Math.max(moved, most(was, now))
    was = now
  })
  assert.ok(moved < 0.01, 'it still moves by ' + moved)
})
test('nothing jumps when a pose is switched on or off, and after it the spider stands as before', () => {
  for (const [name, limit] of [
    ['threat', 3.4],
    ['hurt', 3.4],
    ['beaten', 3.4],
  ] as [name: 'threat' | 'hurt' | 'beaten', limit: number][]) {
    stand()
    const before = tips(s)
    let was = before,
      jump = 0
    const watch = () => {
      const now = tips(s)
      jump = Math.max(jump, most(was, now))
      was = now
    }
    go(100, {[name]: 1}, watch)
    go(150, {}, watch)
    assert.ok(jump < limit, `${name}: a foot jumps ${jump} mm in one frame`)
    assert.ok(most(before, tips(s)) < 0.5, `${name}: it stands ${most(before, tips(s))} mm off`)
    assert.ok(s.body.position.length() < 0.15, name + ': the body is off')
  }
})
test('another spider shows what its pose says, and one that comes in fresh shows none of it', () => {
  const rival = createRival({scene: new T.Group(), bvh: null, id: 3}),
    seen: (string | Pose)[] = [],
    real = rival.spider.update,
    eye = new V(0, 0.01, 0.05),
    frustum = {intersectsSphere: () => true}
  rival.spider.plant = () => seen.push('plant')
  rival.spider.update = (dt, o) => {
    seen.push(o)
    real(dt, {...o, surface: flat, open: null})
  }
  const pose = (more: Partial<Seen>) =>
      ({
        here: true,
        at: [0, RIDE * 0.001, 0],
        q: [0, 0, 0, 1],
        mode: 'ground',
        vel: [0, 0, 0],
        flight: 0,
        crouch: 0,
        ready: 0,
        ...more,
      }) as Seen,
    show = (more: Partial<Seen>, n = 1) => {
      ;(rival as {track: Pick<Footage, 'at'>}).track = {at: () => pose(more)}
      for (let i = 0; i < n; i++) rival.update(1 / 60, 0, frustum, eye)
      return seen.at(-1) as Pose
    }
  assert.deepEqual((({wave, threat, hurt, beaten}) => [wave, threat, hurt, beaten])(show({})), [0, 0, 0, 0])
  assert.deepEqual(
    (({wave, threat, hurt, beaten}) => [wave, threat, hurt, beaten])(show({wave: true, threat: true, hurt: true}, 30)),
    [1, 1, 1, 0],
  )
  assert.ok(sound(rival.spider))
  seen.length = 0
  const lying = show({beaten: true, cut: true}, 60)
  assert.equal(lying.beaten, 1)
  assert.equal(lying.open, null)
  assert.ok(!seen.includes('plant'), 'it looks for ground under its feet')
  show({})
  assert.ok(seen.includes('plant'), 'a new life does not begin on its feet')
  assert.ok(rival.spider.body.position.length() < 0.5)
  show({beaten: true}, 60)
  rival.rest()
  assert.equal(rival.beaten, false)
  assert.equal(rival.pose, null)
  rival.size = 1
  show({})
  const feet = tips(rival.spider)
  assert.ok(Math.max(...feet.map(p => Math.hypot(p.x, p.z))) > 11, 'it still lies curled up')
})

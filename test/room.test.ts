import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createRoom} from '../src/room.ts'
import type {Film, Shot} from '../src/room.ts'

type Taken = Shot & {gone: boolean; saw: T.Object3D[]; lit: number; sun: boolean}

function setup(sides = 0) {
  const scene = new T.Scene(),
    sun = new T.DirectionalLight(),
    table = new T.Group(),
    shots: Taken[] = [],
    looks: {saw: T.Object3D[]; lit: number}[] = []
  scene.add(sun, table)
  let dropped = 0
  const take = (s: T.Scene) => {
    const shot = {
      texture: new T.Texture(),
      gone: false,
      dispose() {
        this.gone = true
      },
      saw: s.children.filter(o => o.visible),
      lit: s.environmentIntensity,
      sun: sun.shadow.needsUpdate,
    }
    shots.push(shot)
    return shot
  }
  const shoot = (_: T.WebGLRenderer, s: T.Scene): Film => {
    let left = sides
    return {
      step() {
        if (!left) return take(s)
        left--
        looks.push({saw: s.children.filter(o => o.visible), lit: s.environmentIntensity})
        return null
      },
      drop() {
        dropped++
      },
    }
  }
  return {scene, sun, table, shots, looks, shoot, dropped: () => dropped}
}
test('the room is pictured again, without the animals in it', () => {
  const {scene, sun, table, shots, shoot} = setup(),
    room = createRoom(null!, scene, sun, shoot)
  assert.equal(sun.shadow.autoUpdate, false)
  assert.equal(scene.environment, shots[0].texture)
  const spider = new T.Group(),
    resting = new T.Group()
  resting.visible = false
  scene.add(spider, resting)
  sun.shadow.needsUpdate = false
  room.picture()
  assert.deepEqual(shots[1].saw, [sun, table])
  assert.equal(shots[1].sun, true, 'sun shadows are drawn again')
  assert.equal(shots[1].lit, 0, 'a wiped picture must not light the new one')
  assert.equal(scene.environmentIntensity, 1)
  assert.equal(scene.environment, shots[1].texture)
  assert.equal(shots[0].gone, true)
  assert.equal(shots[1].gone, false)
  assert.equal(spider.visible, true)
  assert.equal(resting.visible, false, 'what was hidden stays hidden')
})
test('a picture that fails still brings the animals back', () => {
  const {scene, sun, shoot} = setup()
  let broken = false
  const room = createRoom(null!, scene, sun, (...a) => {
      if (broken) throw new Error('lost again')
      return shoot(...a)
    }),
    spider = new T.Group()
  scene.add(spider)
  broken = true
  assert.throws(() => room.picture(), /lost again/)
  assert.equal(spider.visible, true)
})
test('a phone pictures the finished room one side at a time and shows the animals in between', async () => {
  const {scene, sun, table, shots, looks, shoot, dropped} = setup(6),
    room = createRoom(null!, scene, sun, shoot),
    spider = new T.Group(),
    lamp = new T.Group(),
    between: boolean[] = []
  scene.add(spider, lamp)
  looks.length = 0
  await room.furnish([sun, table, lamp], async () => {
    between.push(spider.visible && scene.environmentIntensity === 1 && scene.environment === shots[0].texture)
  })
  assert.deepEqual(between, Array(6).fill(true))
  assert.equal(looks.length, 6)
  for (const look of looks) assert.deepEqual(look, {saw: [sun, table, lamp], lit: 0})
  assert.deepEqual(shots[1].saw, [sun, table, lamp])
  assert.equal(scene.environment, shots[1].texture)
  assert.deepEqual([shots[0].gone, shots[1].gone, dropped()], [true, false, 2])
})
test('a graphics reset while the room is being pictured keeps the picture taken after it', async () => {
  const {scene, sun, table, shots, shoot, dropped} = setup(6),
    room = createRoom(null!, scene, sun, shoot)
  let pauses = 0
  await room.furnish([sun, table], async () => {
    if (++pauses === 3) room.picture()
  })
  assert.equal(pauses, 3)
  assert.equal(shots.length, 2)
  assert.equal(scene.environment, shots[1].texture)
  assert.deepEqual([shots[1].gone, dropped()], [false, 3])
})
test('a room that is closed while it is being pictured stays closed', async () => {
  const {scene, sun, table, shots, shoot, dropped} = setup(6),
    room = createRoom(null!, scene, sun, shoot)
  await room.furnish([sun, table], async () => room.dispose())
  assert.equal(scene.environment, null)
  assert.deepEqual([shots.length, shots[0].gone, dropped()], [1, true, 2])
})

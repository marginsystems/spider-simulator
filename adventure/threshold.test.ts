import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {field} from '../src/light.ts'
import {createRoom} from '../src/room.ts'
import {createSun} from '../src/sun.ts'
import {createThreshold} from './threshold.ts'
import {ORIGIN} from './world.ts'

type Look = ReturnType<ReturnType<typeof setup>['look']>

const table = new T.Vector3(),
  towel = new T.Vector3(0, 0.4, 2.2).add(ORIGIN),
  floor = new T.Vector3(0, 0.0052, 2.2).add(ORIGIN),
  pipes = new T.Vector3(0, 0.0052, 1.5).add(ORIGIN),
  street = new T.Vector3(0, 0.0052, -0.4).add(ORIGIN)
const grid = () => new T.Data3DTexture(new Uint8Array(4), 1, 1, 1)
const round = (v: T.Vector3) => v.toArray().map(n => +n.toFixed(6))

function shot() {
  return {
    texture: new T.Texture(),
    gone: false,
    dispose() {
      this.gone = true
    },
  }
}

function setup() {
  const world = new T.Scene(),
    outdoors = new T.Scene(),
    kitchen = new T.Group(),
    daylight = createSun(),
    {sun} = daylight
  world.userData.sky = world.backgroundIntensity = 0.8
  world.background = new T.Texture()
  world.backgroundRotation.y = 0.3
  world.environmentRotation.y = 0.2
  world.add(kitchen, sun)
  outdoors.background = new T.Texture()
  outdoors.backgroundIntensity = 0.91
  outdoors.backgroundRotation.y = outdoors.environmentRotation.y = 2.58
  outdoors.environmentIntensity = 0.56
  daylight.rise(new T.Vector3(-0.4, 0.5, -0.7).normalize(), 3, {sun: 8, close: 8})
  field.probeA.value = grid()
  field.probeB.value = grid()
  const crossing = {
    sun: new T.DirectionalLight(0xffdfb2, 2.15),
    hemi: new T.HemisphereLight(0xb6d6ff, 0xbba094, 0),
    probes: {streetDirection: {value: grid()}, streetColor: {value: grid()}},
  }
  crossing.sun.position.set(-2.9, 3.65, -4.5)
  const look = () => ({
    kitchen: kitchen.visible,
    sun: round(sun.position),
    target: round(sun.target.position),
    colour: sun.color.getHex(),
    power: +sun.intensity.toFixed(6),
    above: crossing.hemi.intensity,
    sky: world.background,
    skyPower: world.backgroundIntensity,
    turned: [world.backgroundRotation.y, world.environmentRotation.y],
    probe: field.probeA.value,
  })
  const films: ReturnType<typeof shot>[] = [],
    shots: (ReturnType<typeof shot> & {saw: Look})[] = []
  const room = createRoom(
    null!,
    world,
    sun,
    () => ({
      step() {
        const taken = Object.assign(shot(), {saw: look()})
        shots.push(taken)
        return taken
      },
      drop() {},
    }),
    [kitchen, sun],
  )
  const underneath = grid()
  const threshold = createThreshold({
    world,
    kitchen,
    outdoors,
    street: crossing,
    path: {
      activate() {
        field.probeA.value = underneath
      },
    },
    daylight,
    shade: {settle() {}, rest() {}},
    film() {
      const film = shot()
      films.push(film)
      return film
    },
  })
  return {world, kitchen, threshold, room, films, shots, look}
}

test('After a graphics reset in the street everybody has their own light again', () => {
  const {world, kitchen, threshold, room, films, shots, look} = setup(),
    home = look()
  for (const at of [table, towel, floor, pipes, street]) threshold.update(at)
  kitchen.visible = false
  const out = look()
  assert.equal(world.environment, films[0].texture)
  assert.notDeepEqual(out.sun, home.sun)
  assert.notEqual(out.sky, home.sky)
  threshold.renew()
  assert.equal(films[0].gone, true)
  threshold.indoors(room.picture)
  assert.deepEqual(shots[1].saw, home, 'the kitchen is filmed the way it looks from the table')
  assert.equal(world.environment, films[1].texture, 'the street is lit by its own film')
  assert.deepEqual(look(), out)
  threshold.update(pipes)
  assert.equal(world.environment, shots[1].texture, 'the way home has the new film of the kitchen')
  assert.deepEqual([shots[0].gone, shots[1].gone], [true, false])
  kitchen.visible = true
  threshold.update(table)
  assert.deepEqual(look(), home)
})

test('A film that fails leaves the street as it was', () => {
  const {world, threshold, films, look} = setup()
  for (const at of [floor, street]) threshold.update(at)
  const out = look()
  assert.throws(
    () =>
      threshold.indoors(() => {
        throw new Error('lost again')
      }),
    /lost again/,
  )
  assert.deepEqual(look(), out)
  assert.equal(world.environment, films[0].texture)
})

test('On the towel the sun stays with the spider, and at the table nothing is touched', () => {
  const {world, threshold, room, shots, look} = setup(),
    home = look()
  threshold.indoors(room.picture)
  threshold.update(table)
  world.environmentIntensity = 0.4
  threshold.indoors(room.picture)
  assert.deepEqual([shots.length, world.environmentIntensity], [3, 0.4])
  for (const at of [floor, towel]) threshold.update(at)
  const out = look()
  assert.notDeepEqual(out.target, home.target)
  threshold.indoors(room.picture)
  assert.deepEqual(shots[3].saw, home)
  assert.deepEqual(look(), out)
  assert.equal(world.environment, shots[3].texture)
})

test('A way down that is thrown away sends the sun back to the kitchen', () => {
  const {threshold, films, look} = setup(),
    home = look()
  for (const at of [floor, towel]) threshold.update(at)
  threshold.dispose()
  assert.deepEqual(look(), home)
  assert.equal(films[0].gone, true)
})

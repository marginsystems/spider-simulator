import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createTrail, EXIT, WAIT} from './trail.ts'
import {cloth, end, rise} from './towel.ts'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {ORIGIN} from './world.ts'
import {shape} from '../tools/table.ts'
import type {BVHOptions} from 'three-mesh-bvh'
import type {Bare, Piece} from './garden.ts'
import type {Climber, Edge} from './trail.ts'

const kitchen = new T.BufferGeometry()
kitchen.setAttribute('position', new T.BufferAttribute(await shape(), 3))
const bvh = new MeshBVH(kitchen, {maxLeafTris: 8} as BVHOptions)

test('The real window-side table rim offers a clear walk and descent', () => {
  const ray = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0))
  const height = (x: number, z: number) => {
    ray.origin.set(x, 0.34, z)
    return bvh.raycastFirst(ray, T.DoubleSide)?.point.y as number
  }
  for (let x = 0.346; x < 0.54; x += 0.006) {
    for (let z = -0.302; z >= -0.476; z -= 0.006) {
      assert.ok(Math.abs(height(x, z)) < 0.002, 'Obstruction at ' + x + ', ' + z)
    }
    assert.ok(Math.abs(height(x, -0.59) + 0.76) < 0.002)
  }
  assert.ok(Math.abs(height(0.44, -0.475)) < 0.001)
  assert.ok(height(0.44, -0.51) < -0.72)
})

function fixture(x: number, z: number) {
  const camera = new T.PerspectiveCamera(47, 16 / 9, 0.001, 8)
  const player: Climber = {
    pos: EXIT.clone()
      .setX(x)
      .setZ(z)
      .setY(EXIT.y + rise(x, z)),
    vel: new T.Vector3(),
    up: new T.Vector3(0, 1, 0),
    forward: new T.Vector3(0, 0, -1),
    orientation: new T.Quaternion(0, 1, 0, 0),
    mode: 'ground',
  }
  camera.position.copy(player.pos).add(new T.Vector3(x - EXIT.x, 0.041, 0.083))
  camera.lookAt(player.pos)
  camera.updateMatrixWorld()
  const input = new T.Vector2(),
    cam = {yaw: 0, pitch: 0.24}
  const trail = createTrail({camera, player, bvh, input, cam})
  return {trail, player, camera, input}
}

test('Proximity, speed and elapsed time never take the player down the thread', () => {
  const {trail, player, input} = fixture(EXIT.x, EXIT.z)
  player.vel.set(0, 0, -0.2)
  const stood = player.pos.clone()
  for (let n = 0; n < 180; n++) trail.update(1 / 30)
  assert.equal(trail.descending, false)
  input.y = 1
  trail.update(0.016, false)
  player.mode = 'air'
  trail.update(0.016)
  assert.equal(trail.descending, false)
  assert.deepEqual(player.pos, stood)
})

for (const fps of [20, 60, 120])
  test('Hold, stop, climb, descend and retrace both hems at ' + fps + ' Hz', () => {
    const {trail, player, camera, input} = fixture(0.453, -0.43)
    input.y = 1
    const at = new T.Vector3(),
      prev = new T.Vector3(),
      eye = new T.Vector3()
    function walk(stop: (edge?: Edge) => boolean) {
      for (let i = 0; i < fps * 7; i++) {
        prev.copy(player.pos)
        eye.copy(camera.position)
        const result = trail.update(1 / fps)
        assert.ok(prev.distanceTo(player.pos) < 0.34 / fps, 'body jumped')
        assert.ok(eye.distanceTo(camera.position) < 1.8 / fps, 'camera jumped')
        assert.ok(camera.position.distanceTo(player.pos) > 0.04)
        at.copy(player.pos).project(camera)
        assert.ok(Math.hypot(at.x, at.y) < 0.42, 'lost sight of player')
        if (stop(result)) return
      }
      assert.fail('never reached destination')
    }
    walk(() => player.pos.y < -0.27)
    assert.ok(player.up.z < -0.93)
    input.y = 0
    const let_go = player.pos.clone()
    for (let i = 0; i < fps * 2; i++) trail.update(1 / fps)
    assert.ok(player.pos.distanceTo(let_go) < 0.018)
    const paused = player.pos.clone(),
      view = camera.position.clone()
    for (let i = 0; i < 100; i++) trail.update(1 / fps)
    assert.deepEqual(player.pos, paused)
    assert.ok(camera.position.distanceTo(view) < 1e-5)
    input.y = -1
    walk(() => player.pos.y > -0.15)
    input.y = 1
    walk(edge => edge === 'floor')
    assert.ok(player.pos.distanceTo(cloth(0.013, end).add(new T.Vector3(0, 0.0052, 0))) < 0.002)
    trail.reset()
    trail.climb()
    input.y = -1
    walk(edge => edge === 'table')
    assert.ok(
      player.pos.z > -0.42 && Math.abs(player.pos.y - rise(player.pos.x, player.pos.z) - EXIT.y) < 0.002,
      'back on the cotton: ' + player.pos.toArray(),
    )
    assert.ok(Math.abs(player.pos.x - 0.453) < 0.002)
    trail.dispose()
  })

test('The installed chair clears the spider and camera along the whole hanging towel', async () => {
  const file = readFileSync('adventure/static/path/route.glb')
  const {scene} = await new GLTFLoader().parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    '',
  )
  scene.position.copy(ORIGIN)
  scene.updateMatrixWorld(true)
  const furniture: MeshBVH[] = []
  scene.traverse((o: Bare | Piece) => {
    if (o.isMesh && o.material.name === 'leg') {
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld)
      furniture.push(new MeshBVH(g))
    }
  })
  assert.ok(furniture.length)
  const ray = new T.Ray(),
    capsule = new T.Sphere(new T.Vector3(), 0.018)
  for (const offset of [-0.09, -0.045, 0, 0.045, 0.09]) {
    const {trail, player, camera, input} = fixture(EXIT.x + offset, -0.43)
    input.y = 1
    for (let frame = 0; frame < 400; frame++) {
      const done = trail.update(1 / 60)
      ray.origin.copy(camera.position)
      ray.direction.subVectors(player.pos, camera.position)
      const far = ray.direction.length()
      ray.direction.normalize()
      capsule.center.copy(player.pos)
      for (const mesh of furniture) {
        assert.ok(!mesh.intersectsSphere(capsule), 'chair intersects spider at ' + player.pos.toArray())
        assert.ok(!mesh.raycastFirst(ray, T.DoubleSide, 0, far), 'chair covers spider at ' + player.pos.toArray())
      }
      if (done === 'floor') break
    }
    assert.ok(player.pos.y < -0.75)
  }
})

test('Whoever gets there before the way down does waits on the cloth and then goes on without a jump', () => {
  const {trail, player, camera, input} = fixture(0.453, -0.43)
  input.y = 1
  const prev = new T.Vector3(),
    eye = new T.Vector3()
  let open = false,
    held = 0,
    edge
  for (let i = 0; i < 60 * 14 && edge !== 'floor'; i++) {
    prev.copy(player.pos)
    eye.copy(camera.position)
    edge = trail.update(1 / 60, true, open)
    assert.ok(prev.distanceTo(player.pos) < 0.34 / 60, 'body jumped')
    assert.ok(eye.distanceTo(camera.position) < 1.8 / 60, 'camera jumped')
    if (edge === 'wait') {
      held++
      assert.ok(!open && Math.abs(trail.far - WAIT) < 1e-9)
      assert.ok(player.pos.y > -0.76 + 0.17, 'It is already in the light of the floor')
      if (held === 90) open = true
    }
  }
  assert.equal(held, 90)
  assert.equal(edge, 'floor')
})
test('It can climb back up while it waits', () => {
  const {trail, input} = fixture(0.453, -0.43)
  input.y = 1
  let edge
  for (let i = 0; i < 60 * 8 && edge !== 'wait'; i++) edge = trail.update(1 / 60, true, false)
  assert.equal(edge, 'wait')
  input.y = -1
  for (let i = 0; i < 60 * 8 && edge !== 'table'; i++) edge = trail.update(1 / 60, true, false)
  assert.equal(edge, 'table')
})

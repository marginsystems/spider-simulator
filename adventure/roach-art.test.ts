import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {createRoachArt} from './roach-art.ts'
import {createRaid} from './raiders.ts'
import {standStill} from './standstill.ts'
import {ORIGIN} from './world.ts'
import {bend} from '../test/bent.ts'
import type {RaidPhase} from './raiders.ts'
import type {Part, Skinned, Solid} from './street/skin.ts'

test('both visible shell meshes follow the shipped rig in the translated street', async t => {
  const bytes = await readFile(new URL('./static/street/roach.glb', import.meta.url))
  const baseURI = 'https://example.invalid/game/'
  const readBlob = globalThis.fetch
  const fetch = async (url: string) => {
    if (String(url).startsWith('blob:')) return readBlob(url)
    assert.equal(url, baseURI + 'street/roach.glb')
    return new Response(bytes)
  }
  for (const [key, value] of Object.entries({
    self: globalThis,
    document: {baseURI},
    fetch,
    createImageBitmap: async () => ({width: 1024, height: 1024, close() {}}),
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else delete (globalThis as Record<string, unknown>)[key]
    })
    ;(globalThis as Record<string, unknown>)[key] = value
  }
  const stage = new T.Group(),
    scene = new T.Scene(),
    art = createRoachArt(stage)
  await art.ready
  const {actors} = createRaid(),
    camera = new T.PerspectiveCamera(58, 1.8, 0.001, 10)
  stage.position.copy(ORIGIN)
  scene.add(stage)
  standStill(scene)
  stage.traverse((o: Part) => {
    if (o.name.endsWith(' posed')) assert.ok((o as Solid).geometry.boundingSphere, 'bounds before the first patrol')
  })
  const p = new T.Vector3(),
    expected = new T.Vector3(),
    bounds = new T.Box3()
  const disposed = new Set<Solid>()
  for (let tick = 0; tick < 12; tick++) {
    Object.assign(actors[0], {phase: 'dazed', flash: Math.max(0, 1 - tick / 5), progress: tick / 11})
    Object.assign(actors[1], {phase: tick < 6 ? 'windup' : 'charge', progress: (tick % 6) / 5})
    for (const actor of actors) {
      actor.speed = actor.phase === 'windup' ? 0 : 0.09
      if (actor.phase === 'windup') actor.yaw += 0.2
      actor.x += (Math.sin(actor.yaw) * actor.speed) / 60
      actor.z += (Math.cos(actor.yaw) * actor.speed) / 60
    }
    art.update(1 / 60, actors)
    scene.updateMatrixWorld(true)
    for (const [index] of actors.entries()) {
      const root = stage.getObjectByName('Crumb raider ' + (index + 1))!
      const rig = root.getObjectByProperty('isSkinnedMesh', true) as Skinned
      let mesh!: Solid
      root.traverseVisible((o: Part) => {
        if (o.name.endsWith(' posed')) mesh = o as Solid
      })
      assert.ok(mesh && !mesh.isSkinnedMesh && mesh.castShadow && mesh.receiveShadow)
      if (!tick) mesh.geometry.addEventListener('dispose', () => disposed.add(mesh))
      const {geometry: g, material: m} = mesh
      assert.ok(m.map && m.normalMap && m.roughnessMap && m.visible && m.opacity === 1)
      assert.equal(m.emissiveIntensity, 0)
      assert.equal(m.emissive.getHex(), 0)
      assert.equal(g.index!.count, 88362)
      const center = root.getWorldPosition(new T.Vector3())
      assert.equal(root.children.length, 1, 'only the roach rig, no props or markers')
      camera.position.copy(center).add(new T.Vector3(0, 0.045, 0.1))
      camera.lookAt(center)
      camera.updateMatrixWorld()
      const frustum = new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
      assert.ok(frustum.intersectsObject(mesh))
      assert.equal(g.attributes.tangent, rig.geometry.attributes.tangent)
      const bent = bend(mesh)
      bounds.makeEmpty()
      for (let i = 0; i < g.attributes.position.count; i += 17) {
        rig.getVertexPosition(i, expected).applyMatrix4(rig.matrixWorld)
        assert.ok(g.boundingSphere!.containsPoint(bent(i, p)))
        p.applyMatrix4(mesh.matrixWorld)
        if (p.distanceTo(expected) > 0.00001) assert.fail('street transform applied twice')
        bounds.expandByPoint(p.sub(center))
      }
      assert.ok(bounds.min.y > -0.0001 && bounds.min.y < 0.002 && bounds.max.y > 0.008)
      assert.ok(bounds.max.x > 0.011 && bounds.min.x < -0.011)
    }
  }
  const root = stage.getObjectByName('Crumb raider 1')!
  function jaw(phase: RaidPhase, progress: number, flash = 0) {
    Object.assign(actors[0], {phase, progress, flash, speed: 0})
    art.update(0, actors)
    return root.worldToLocal(root.getObjectByName('head_e_02')!.getWorldPosition(new T.Vector3()))
  }
  const braced = jaw('windup', 1),
    lunging = jaw('charge', 0.27)
  assert.ok(lunging.z > braced.z + 0.002 && lunging.y > braced.y + 0.001, 'thrust forward and up')
  const hit = jaw('dazed', 0, 1),
    settled = jaw('dazed', 1)
  assert.ok(hit.distanceTo(settled) > 0.0006, 'flinch on impact')
  assert.ok(braced.distanceTo(jaw('windup', 1)) < 1e-7, 'no cumulative rig drift')
  actors[0].visible = false
  art.update(0.01, actors)
  assert.equal(stage.getObjectByName('Crumb raider 1')!.visible, false)
  const rig = root.getObjectByProperty('isSkinnedMesh', true) as Skinned
  const planted: T.Vector3[] = []
  for (const yaw of [Math.PI, 0]) {
    Object.assign(actors[0], {visible: true, phase: 'prowl', yaw, speed: 0, progress: 0, flash: 0})
    art.update(1 / 60, actors)
    const toe = new T.Vector3()
    for (const id of [8018, 11134, 9056, 12173, 13212, 10094]) {
      rig.getVertexPosition(id, toe).applyMatrix4(rig.matrixWorld)
      planted.push(root.worldToLocal(toe.clone()))
    }
    actors[0].visible = false
    art.update(0.01, actors)
  }
  for (let i = 0; i < 6; i++) assert.ok(planted[i].distanceTo(planted[i + 6]) < 0.00001, 'planted on respawn')
  art.dispose()
  assert.equal(disposed.size, 2)
  assert.equal(stage.children.length, 0)
})

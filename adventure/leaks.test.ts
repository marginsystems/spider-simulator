import test from 'node:test'
import assert from 'node:assert/strict'
import {Group, Texture, Vector3} from 'three'
import {waterSurfaces} from './details.ts'
import {bead, filmY, footprint, leaks, waterMotion} from './leaks.ts'
import type {BufferGeometry, InstancedMesh, IUniform, Mesh, ShaderMaterial, Vector4} from 'three'
import type {Ripples} from './leaks.ts'

type Film = Mesh<BufferGeometry, ShaderMaterial & {uniforms: Ripples & {rings: IUniform<Vector4[]>}}>

test('Walking near the stones sends waves from both sides without splashing dry timber', () => {
  const walk = waterMotion(),
    {channel, spill, seep} = walk.pools
  const p = new Vector3(0.076, 0.0052, 1.206)
  walk.update(0, p)
  assert.equal(channel.activeWaves.value, 0)
  p.x = 0.162
  walk.update(0.05, p)
  p.z -= 0.01
  walk.update(0.1, p)
  assert.equal(channel.activeWaves.value, 3)
  const [, a, b] = channel.waves.value
  assert(a.x < p.x && b.x > p.x)
  assert.equal(a.y, b.y)
  assert(Math.abs(a.z - 0.015) < 1e-8)
  assert.equal(spill.activeWaves.value + seep.activeWaves.value, 0)
  walk.update(0.89, p)
  assert.equal(channel.activeWaves.value, 0)
  p.y = 0.032
  walk.update(0.91, p)
  p.y = 0.005
  walk.update(0.97, p)
  assert.equal(channel.activeWaves.value, 1)
  assert(channel.waves.value[0].w > 1)
  walk.update(0.02, p.set(0, 0.005, 2.57))
  assert.equal(channel.activeWaves.value, 0)
})

test('Standing still decays to a quiet surface and footsteps are independent of frame rate', () => {
  function trace(rate: number) {
    const motion = waterMotion(),
      p = new Vector3(0.135, 0.00465, 1.5)
    for (let i = 0; i <= rate; i++) {
      p.z = 1.5 - (i * 0.2) / rate
      motion.update(i / rate, p)
    }
    const {waves, activeWaves} = motion.pools.channel
    assert.equal(activeWaves.value, motion.limit)
    const state = waves.value.map(w => w.toArray().map(n => Math.round(n * 10000)))
    for (let i = 1; i <= rate; i++) motion.update(1 + i / rate, p)
    assert.equal(activeWaves.value, 0)
    return state
  }
  for (const rate of [15, 30, 60, 144]) assert.deepEqual(trace(rate), trace(120))
})

test('Each leak lands on its own reflective film. A jumping spider clears all three waters', () => {
  for (const leak of leaks) {
    const {x, z, period, offset} = leak
    assert.equal(footprint(x, filmY + 0.0052, z), 'seep')
    assert.equal(footprint(x, 0.042, z), null)
    const impact = period - offset
    const falling = bead(impact - 0.06, leak, {}),
      before = bead(impact - 1e-7, leak, {}),
      after = bead(impact + 0.002, leak, {})
    assert(falling.y > before.y)
    assert(Math.abs(before.y - before.height - filmY) < 1e-6)
    assert(after.y > 0.048 && Math.abs(after.age - 0.002) < 1e-6)
  }
  assert.equal(footprint(-0.116, 0.003, 1.16), null)
  assert.equal(footprint(0.15, 0.022, 1.35), null)
  assert.equal(footprint(0.12, 0.005, 1.97), 'spill')
  assert.equal(footprint(0.12, 0.03, 1.97), null)
  assert.equal(footprint(0.42, 0.005, 1.97), null)
})

test('One planar target covers all the pools and each crown and spray shares its ring phase', () => {
  const scene = new Group(),
    mirror = {texture: new Texture()}
  const {surfaces, update} = waterSurfaces(scene, mirror, {rustic_stone_wall: [new Texture(), new Texture()]})
  assert.equal(surfaces.length, 3)
  for (const plane of surfaces) assert.equal(plane.material.uniforms.mirrorImage.value, mirror.texture)
  const uniforms = (scene.getObjectByName('seep') as Film).material.uniforms
  const drops = scene.getObjectByName('Leaking joints and spray') as InstancedMesh
  const crowns = scene.getObjectByName('Splash crowns') as InstancedMesh
  const p = new Vector3()
  for (const [i, leak] of leaks.entries()) {
    const impact = leak.period - leak.offset
    p.set(leak.x, filmY + 0.0052, leak.z)
    update(impact + 0.027, p)
    assert(drops.count > 7 && drops.count <= drops.instanceMatrix.count)
    assert(crowns.count > 0)
    const wave = uniforms.rings.value[i]
    assert.equal(wave.x, leak.x)
    assert.equal(wave.y, leak.z)
    assert(Math.abs(wave.z - 0.027) < 1e-6)
    assert.equal(uniforms.activeWaves.value, 1)
  }
  update(5, p.set(0.55, 0.005, -0.72))
  assert(!drops.visible && !crowns.visible && !scene.getObjectByName('seep')!.visible)
})

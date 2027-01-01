import test from 'node:test'
import assert from 'node:assert/strict'
import {Group, Vector3 as V, Quaternion} from 'three'
import {createSpider} from '../src/spider.ts'
import {pack, unpack} from '../src/net/track.ts'
import {ORIGIN} from './world.ts'
import {createSling, crossThread} from './sling.ts'
import type {InstancedMesh} from 'three'
import type {Report} from '../src/net/track.ts'
import type {Claw} from '../src/silk-gait.ts'
import type {Crosser} from './sling.ts'

type Crossing = Omit<Report, 'flight' | 'crouch' | 'ready'>

const floor = (p: V, out: V) => out.copy(p).setY(ORIGIN.y)
function rig(x: number, z: number, yaw: number) {
  const hero = createSpider({density: 0}),
    scene = new Group()
  scene.position.copy(ORIGIN)
  const player: Crosser = {
    pos: new V(x, 0.0052, z).add(ORIGIN),
    orientation: new Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw),
    vel: new V(),
    forward: new V(),
    calm() {},
  }
  const silk = createSling(scene, hero),
    root = hero.root
  root.position.copy(player.pos)
  root.quaternion.copy(player.orientation)
  root.updateMatrixWorld(true)
  hero.plant(floor)
  silk.begin(player)
  function show(dt: number) {
    root.position.copy(player.pos)
    root.quaternion.copy(player.orientation)
    hero.update(dt, {
      grounded: !player.streamRide,
      velocity: player.vel,
      surface: floor,
      riding: player.streamRide,
      crouch: silk.brace * 0.72,
    })
    root.updateMatrixWorld(true)
    silk.draw(dt)
  }
  return {hero, player, silk, scene, show}
}

test('cast from the spinnerets facing away, turn back and follow the span between wood and overhead silk', () => {
  for (const [x, z, yaw] of [
    [0.012, 1.214, Math.PI],
    [0.087, 1.215, 0],
    [0.036, 1.16, -1],
  ]) {
    const {hero, player, silk, scene, show} = rig(x, z, yaw)
    const group = scene.getObjectByName('Stream crossing silk')!
    const cast = group.children.find(o => (o as InstancedMesh).geometry.attributes.from) as InstancedMesh
    const knot = new V(...crossThread(3)[1]).add(ORIGIN)
    let nearest = Infinity,
      casts = 0,
      seen = false
    for (let i = 0; silk.active && i < 600; i++) {
      silk.step(player, 1 / 120, () => casts++)
      show(1 / 120)
      const p = player.pos.clone().sub(ORIGIN)
      assert.ok(Math.hypot(p.x - 0.036, p.z - 1.214) > 0.018 && p.x < 0.098)
      if (cast.visible && !seen) {
        const tip = hero.tail.localToWorld(hero.spinneret.clone())
        assert.ok(tip.distanceTo(new V().fromBufferAttribute(cast.geometry.attributes.from, 0)) < 1e-6)
        assert.ok(player.forward.z > 0.98)
        seen = true
      }
      const r = player.streamRide
      if (r) {
        assert.ok(player.forward.z < -0.75 && group.children[0].visible)
        const at = r.line.at(r.at, new V())
        nearest = Math.min(nearest, at.distanceTo(knot))
        if (r.at > 0 && r.at < r.line.length)
          assert.ok(at.addScaledVector(new V(0, 1, 0), 0.0052).distanceTo(player.pos) < 1e-6)
        const peer = unpack(
          (pack as (report: Crossing) => ReturnType<typeof pack>)({
            mode: 'silk',
            riding: r,
            t: 0,
            at: p.toArray(),
            q: player.orientation.toArray(),
            score: 0,
            run: 1,
            caught: 0,
            colour: 0,
          }),
          0,
        )!
        assert.ok(Math.abs(silk.visitor(peer.riding)!.at - r.at) <= 0.000501)
      }
    }
    assert.equal(casts, 1)
    assert.ok(seen && nearest < 0.001 && !silk.active && !player.streamRide)
    assert.ok(
      player.pos
        .clone()
        .sub(ORIGIN)
        .distanceTo(new V(0.013, 0.0052, 0.87)) < 0.001,
    )
    show(1 / 60)
    assert.ok(!hero.gait.live && player.vel.length() === 0)
    for (let i = 0; i < 95; i++) silk.draw(1 / 60)
    assert.ok(group.children.every(o => !o.visible))
  }
})

test('all eight claws alternate, stay on their holds, then step down to the boards', () => {
  for (const hz of [30, 60, 120]) {
    const {hero, player, silk, show} = rig(0.014, 1.223, Math.PI)
    const previous = new Map<Claw, number>(),
      used = new Set<Claw>()
    let count = 0,
      holds = 0,
      miss = 0,
      deck = 0
    while (silk.active) {
      for (let i = 0; i < 120 / hz && silk.active; i++) silk.step(player, 1 / 120, () => {})
      show(1 / hz)
      const r = player.streamRide
      if (!r) continue
      if (r.at > r.line.length + 0.014) deck = Math.max(deck, hero.gait.feet.filter(f => !f.on && f.k >= 1).length)
      if (r.at < 0.021 || r.at > r.line.length - 0.021) continue
      count++
      for (const f of hero.gait.feet) {
        if (!f.on || f.k < 1) {
          previous.delete(f)
          continue
        }
        holds++
        used.add(f)
        if (previous.has(f)) assert.equal(f.a, previous.get(f))
        previous.set(f, f.a)
        const tip = new V(0, f.leg.bone[2], 0).applyMatrix4(f.leg.bones[2].matrixWorld)
        miss = Math.max(miss, tip.distanceTo(r.line.at(f.a, new V())))
      }
    }
    assert.equal(used.size, 8)
    assert.ok(miss < 0.0006, hz + ' Hz claw error in mm ' + miss * 1000)
    assert.ok(deck >= 4 && holds / count > 3, hz + ' Hz deck ' + deck + ', mean holds ' + holds / count)
  }
})

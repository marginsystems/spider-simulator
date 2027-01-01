import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createSupply, supplySites, SUPPLY_MS} from '../src/net/supply.ts'
import type {Supply} from '../src/net/supply.ts'
import {START} from '../src/player.ts'

type Seeker = Parameters<Supply['step']>[2]
type Stub = Omit<Seeker, 'down'> & Partial<Pick<Seeker, 'down'>>

const floor = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2))
const spider: () => Stub = () => ({pos: START.at.clone(), mode: 'ground', open: () => true})
function drops(bvh = floor) {
  const scene = new T.Scene()
  const shell = createSupply({scene, bvh}),
    legs = createSupply({scene, bvh, kind: 'legs'})
  return {
    scene,
    shell,
    legs,
    dispose() {
      shell.dispose()
      legs.dispose()
    },
  }
}

test('a late arrival finds legs and shell at the same separate stops as the host', () => {
  const host = drops(),
    guest = drops(),
    player = spider() as Seeker
  const sites = supplySites(floor)
  const seen = new Set<T.Vector3>()
  for (let i = 0; i < sites.length; i++) {
    const t = (i + 17) * SUPPLY_MS
    host.legs.step(t - 1, true, player, false)
    const before = host.legs.pos!.clone()
    for (const {shell, legs} of [host, guest]) {
      shell.step(t, true, player, false)
      legs.step(t, true, player, false)
      assert.ok(legs.pos!.distanceTo(shell.pos!) > 0.032)
      assert.ok(legs.pos!.distanceTo(before) > 0.032)
      const stop = sites.find(site => site.distanceTo(legs.pos!) < 0.015)
      assert.ok(stop)
      seen.add(stop)
    }
    assert.deepEqual(host.legs.pos, guest.legs.pos)
  }
  assert.equal(seen.size, sites.length)
  host.dispose()
  guest.dispose()
})

test('legs and shell can both be taken, once per stop, with a smooth pickup when running through', () => {
  const {scene, legs, shell, dispose} = drops(),
    player = spider() as Seeker
  legs.step(1000, true, player, false)
  const at = legs.pos!.clone()
  player.pos.copy(at)
  player.pos.x += 0.012
  assert.equal(legs.step(1010, true, player, false), true)
  assert.equal(legs.pos, null)
  const badge = scene.getObjectByName('Bionic legs supply')!.children[0]
  const start = badge.quaternion.clone()
  player.pos.x -= 0.024
  assert.equal(legs.step(1090, true, player, true), false)
  assert.ok(start.angleTo(badge.quaternion) < 0.25)
  assert.equal(shell.step(1200, true, player, false), false)
  player.pos.copy(shell.pos!)
  assert.equal(shell.step(1500, true, player, false), true)
  player.pos.copy(at)
  assert.equal(legs.step(3200, true, player, false), false)
  assert.equal(legs.pos, null)
  legs.step(SUPPLY_MS, true, player, true)
  assert.equal(legs.pos, null, 'a new stop cannot replace equipped legs')
  legs.step(SUPPLY_MS + 100, true, player, false)
  player.pos.copy(legs.pos!)
  assert.equal(legs.step(SUPPLY_MS + 200, true, player, false), true)
  dispose()
  assert.equal(scene.children.length, 0)
})

test('a single clear site alternates between shell and legs without stacking them', () => {
  const bvh = new MeshBVH(new T.PlaneGeometry(0.05, 0.1).rotateX(-Math.PI / 2).translate(-0.245, 0, 0.3))
  assert.equal(supplySites(bvh).length, 1)
  const {shell, legs, dispose} = drops(bvh),
    player = spider() as Seeker
  for (let slot = 0; slot < 4; slot++) {
    shell.step(slot * SUPPLY_MS, true, player, false)
    legs.step(slot * SUPPLY_MS, true, player, false)
    assert.equal(!!legs.pos, slot % 2 === 1)
    assert.equal(!!shell.pos, slot % 2 === 0)
  }
  dispose()
})

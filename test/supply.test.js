import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer, START} from '../src/player.js'
import {createSupply, supplySites, SUPPLY_MS} from '../src/net/supply.js'
import {shape} from '../tools/table.mjs'

const floor = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2))
const muted = new Proxy({}, {get: () => () => {}})
const spider = (bvh = floor) => createPlayer(bvh, muted)
const drop = (bvh = floor) => createSupply({scene: new T.Scene(), bvh})

test('the shipped kitchen has short, walkable paths to every armour site', async () => {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(await shape(), 3))
  const bvh = new MeshBVH(geometry), sites = supplySites(bvh), supply = drop(bvh)
  assert.ok(sites.length >= 3)
  assert.ok(sites[0].distanceTo(START.at) < .1)
  const ahead = new T.Vector2(0, 1)
  for (const [slot, site] of sites.entries()) {
    const player = spider(bvh), t = slot * SUPPLY_MS
    player.reset()
    assert.equal(supply.step(t, true, player, false), false, 'the spider must move for it')
    assert.ok(supply.pos.distanceTo(site) < .015)
    const yaw = Math.atan2(player.pos.x - site.x, player.pos.z - site.z)
    let taken = false
    for (let i = 1; i <= 120 && !taken; i++) {
      player.update(1 / 60, ahead, yaw)
      taken = supply.step(t + i * 1000 / 60, true, player, false)
    }
    assert.ok(taken, 'could not reach ' + site.toArray())
    assert.equal(supply.pos, null)
  }
  supply.dispose()
})

test('two peers share the same schedule but can each collect once, even after a late join', () => {
  const a = drop(), b = drop(), p = spider(), q = spider(), t = 91 * SUPPLY_MS + 750
  a.step(1000, true, p, false)
  for (const [s, player] of [[a, p], [b, q]]) assert.equal(s.step(t, true, player, false), false)
  assert.deepEqual(a.pos, b.pos)
  const first = a.pos.clone()
  p.pos.copy(first); q.pos.copy(first)
  assert.equal(a.step(t, true, p, false), true)
  assert.equal(b.step(t, true, q, false), true)
  assert.equal(a.step(t + 50, true, p, true), false)
  assert.equal(a.step(t + 100, false, p, false), false)
  assert.equal(a.step(t + 2000, true, p, false), false, 'no refills after respawning in the same slot')
  assert.equal(a.pos, null)
  assert.equal(a.step(t + SUPPLY_MS, true, p, false), false)
  assert.ok(a.pos.distanceTo(first) > .03)
  p.pos.copy(a.pos)
  assert.equal(a.step(t + SUPPLY_MS, true, p, false), true)
  a.dispose(); b.dispose()
})

test('a paused, down, already armoured, hanging or obstructed spider cannot collect', () => {
  const s = drop(), p = spider()
  s.step(1000, true, p, false)
  p.pos.copy(s.pos)
  assert.equal(s.step(1000, false, p, false), false)
  assert.equal(s.pos, null)
  assert.equal(s.step(1000, true, p, true), false)
  assert.equal(s.pos, null)
  p.down = true
  assert.equal(s.step(1000, true, p, false), false)
  p.down = false; p.mode = 'reel'
  assert.equal(s.step(1000, true, p, false), false)
  p.mode = 'ground'
  const wall = new T.PlaneGeometry(.04, .04).translate(p.pos.x, p.pos.y, p.pos.z + .006)
  const covered = spider(new MeshBVH(wall))
  covered.pos.copy(p.pos); covered.pos.z += .012
  assert.equal(s.step(1000, true, covered, false), false)
  assert.equal(s.step(1000, true, p, false), true)
  s.dispose()
})

test('a kitchen without a landing spot stays empty, and leaving releases each mesh resource once', () => {
  const scene = new T.Scene(), bvh = new MeshBVH(new T.PlaneGeometry(1, 1))
  const s = createSupply({scene, bvh}), counts = new Map()
  assert.equal(s.step(5000, true, spider(), false), false)
  assert.equal(s.pos, null)
  scene.traverse(o => {
    if (!o.isMesh) return
    for (const resource of [o.material, o.geometry]) if (!counts.has(resource)) {
      counts.set(resource, 0)
      resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource) + 1))
    }
  })
  assert.ok(counts.size > 0)
  s.dispose(); s.dispose()
  assert.equal(scene.children.length, 0)
  for (const n of counts.values()) assert.equal(n, 1)
})

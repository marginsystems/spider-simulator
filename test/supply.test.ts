import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer, START} from '../src/player.ts'
import {createSupply, supplySites, SUPPLY_MS} from '../src/net/supply.ts'
import {createTable, CONTEST, BYTES} from '../src/net/table.ts'
import {shape} from '../tools/table.ts'
import type {Hunter} from '../src/net/table.ts'
import type {Point} from '../src/net/track.ts'
import type {BeatEvent, TableEvent} from '../src/net/wire.ts'

type Visible = T.Object3D & Partial<Pick<T.Mesh<T.BufferGeometry, T.Material>, 'isMesh' | 'geometry' | 'material'>>

const floor = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2))
const muted = new Proxy({}, {get: () => () => {}})
const spider = (bvh = floor) => createPlayer(bvh, muted)
const drop = (bvh = floor) => createSupply({scene: new T.Scene(), bvh})

test('the shipped kitchen has short, walkable paths to every armour site', async () => {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(await shape(), 3))
  const bvh = new MeshBVH(geometry),
    sites = supplySites(bvh),
    supply = drop(bvh)
  assert.ok(sites.length >= 3)
  assert.ok(sites[0].distanceTo(START.at) < 0.1)
  const ahead = new T.Vector2(0, 1)
  for (const [slot, site] of sites.entries()) {
    const player = spider(bvh),
      t = slot * SUPPLY_MS
    player.reset()
    assert.equal(supply.step(t, true, player, false), false, 'the spider must move for it')
    assert.ok(supply.pos!.distanceTo(site) < 0.015)
    const yaw = Math.atan2(player.pos.x - site.x, player.pos.z - site.z)
    let taken = false
    for (let i = 1; i <= 120 && !taken; i++) {
      player.update(1 / 60, ahead, yaw)
      taken = supply.step(t + (i * 1000) / 60, true, player, false)
    }
    assert.ok(taken, 'could not reach ' + site.toArray())
    assert.equal(supply.pos, null)
  }
  supply.dispose()
})

const start = 1_000_000
const hunter = (id: number, at: Point = START.at.toArray(), t = start) =>
  ({
    id,
    at,
    t,
    life: 1,
    hunting: true,
    mode: 'ground',
    level: 1,
    speed: 0,
  }) as Hunter & {t: number}
function peer(id: number, others: number[] = []) {
  const player = spider(),
    shell = drop(),
    legs = createSupply({scene: new T.Scene(), bvh: floor, kind: 'legs'})
  const point = new T.Vector3(),
    sent: TableEvent[] = []
  const table = createTable({
    seat: () => ({home: [0, 0, 0], up: [0, 1, 0]}),
    send(e) {
      const text = JSON.stringify(e)
      assert.ok(text.length <= BYTES)
      sent.push(JSON.parse(text) as TableEvent)
    },
    touches: (i, at, t) => (i ? legs : shell).touches(t, point.fromArray(at), player.open),
  })
  table.arrive(id, others, start)
  return {
    table,
    player,
    shell,
    legs,
    sent,
    visit(t: number, i = 0, life = 1) {
      return (i ? legs : shell).step(
        t - table.round.start,
        true,
        player,
        false,
        table.drop(i, t, life),
        table.drop(i, t, life, true) === 'won',
      )
    },
    dispose() {
      shell.dispose()
      legs.dispose()
    },
  }
}

test('the earlier pose wins a contested supply, once per room, even when it arrives later', () => {
  const a = peer(1),
    b = peer(2, [1]),
    c = peer(3, [1, 2])
  const p = hunter(1),
    q = hunter(2),
    t = start + 200
  a.table.step(start, [p, q])
  const first = a.sent.at(-1)!
  b.table.hear(1, first, start)
  for (const x of [a, b]) {
    assert.equal(x.visit(start), false)
    x.player.pos.copy(x.shell.pos!)
    assert.equal(x.visit(t), false, 'no speculative equipment')
  }
  p.at = a.player.pos.toArray()
  a.table.step(t, [p, q])
  assert.equal(a.visit(t), false)
  q.at = b.player.pos.toArray()
  q.t = t - 20
  a.table.step(t + 80, [p, q])
  assert.equal(a.visit(t + 80), false)
  assert.equal(a.shell.pos, null)
  const won = a.sent.at(-1)!
  b.player.pos.copy(START.at)
  b.table.hear(1, won, t + 100)
  assert.ok(b.visit(t + 100))
  b.table.hear(1, first, t + 110)
  b.table.hear(1, won, t + 120)
  assert.equal(b.visit(t + 120), false, 'no replay after a swat consumed the shield')
  assert.equal(b.table.drop(0, t + 120, 2), 'taken', 'no grant to the next life')
  a.table.step(t + 700, [p, q])
  c.table.hear(1, a.sent.at(-1)!, t + 710)
  assert.equal(c.visit(t + 710), false)
  assert.equal(c.shell.pos, null, 'late arrival sees a spent stop')
  assert.equal(c.table.drop(1, t + 710, 1), 'open', 'legs are independent')
  c.table.step(t + 720, [hunter(3, p.at)])
  assert.ok(c.table.hosting())
  assert.equal(c.table.drop(0, t + 720, 1), 'taken', 'a new host keeps the verdict')
  c.table.arrive(4, [2], t + 730)
  c.table.hear(2, first, t + 740)
  assert.equal(c.table.drop(0, t + 740, 1), 'taken', 'a reconnect cannot reopen a stop')
  assert.equal(c.table.drop(0, t + SUPPLY_MS, 1), 'open')
  for (const x of [a, b, c]) x.dispose()
})

test('a last-moment contest survives the boundary alongside the next winner', () => {
  const a = peer(1),
    b = peer(2, [1]),
    p = hunter(1),
    q = hunter(2)
  const edge = start + SUPPLY_MS,
    t = edge - 100
  a.table.step(start, [p, q])
  b.table.hear(1, a.sent.at(-1)!, start)
  b.visit(t)
  b.player.pos.copy(b.shell.pos!)
  q.at = b.player.pos.toArray()
  q.t = t
  assert.equal(b.visit(t), false)
  a.table.step(t, [p, q])
  assert.equal(a.table.drop(0, t, 1), 'open', 'still waiting for the contest')

  b.player.pos.copy(START.at)
  q.at = b.player.pos.toArray()
  q.t = edge
  for (const x of [a, b]) {
    assert.equal(x.visit(edge), false)
    assert.ok(x.shell.pos, 'the new stop opens immediately')
  }
  a.player.pos.copy(a.shell.pos!)
  p.at = a.player.pos.toArray()
  a.table.step(edge, [p, q])
  a.table.step(t + CONTEST, [p, q])
  assert.equal(a.table.drop(0, t + CONTEST, 1, true), 'taken')
  assert.equal(a.table.drop(0, t + CONTEST, 1), 'open')
  a.table.step(edge + CONTEST, [p, q])
  assert.ok(a.visit(edge + CONTEST))

  const beat = a.sent.at(-1)!
  b.table.hear(1, beat, edge + 250)
  assert.equal(b.table.drop(0, edge + 250, 1), 'taken')
  assert.equal(b.table.drop(0, edge + 250, 2, true), 'taken', 'no reward in another life')
  assert.ok(b.visit(edge + 250))
  b.table.hear(1, beat, edge + 300)
  assert.equal(b.visit(edge + 300), false, 'no refill on replay')
  assert.equal(b.shell.pos, null)
  a.dispose()
  b.dispose()
})

test('a fresh earlier pose can start a contest and age past the cutoff during the wait', () => {
  const a = peer(1),
    b = peer(2, [1]),
    p = hunter(1),
    q = hunter(2)
  const edge = start + SUPPLY_MS,
    t = edge - 100
  a.table.step(start, [p, q])
  b.table.hear(1, a.sent.at(-1)!, start)
  b.visit(t)
  b.player.pos.copy(b.shell.pos!)
  assert.equal(b.visit(t), false)
  q.earlier = {run: 1, at: b.player.pos.toArray(), t}
  b.player.pos.copy(START.at)
  q.t = t + 20
  a.table.step(t + 250, [p, q])
  assert.equal(a.table.drop(0, t + 250, 1, true), 'open')
  a.table.step(t + 250 + CONTEST, [p, q])
  b.table.hear(1, a.sent.at(-1)!, t + 500)
  assert.ok(b.visit(t + 500))
  assert.equal(b.table.drop(0, t + 500, 1), 'open')
  assert.equal(b.visit(t + 510), false)
  assert.ok(b.shell.pos, 'the previous award leaves the current stop alone')
  a.dispose()
  b.dispose()
})

test('a tie goes to the older player and each kind has a separate winner', () => {
  const a = peer(1),
    b = peer(2, [1]),
    p = hunter(1),
    q = hunter(2)
  a.table.step(start, [p, q])
  b.table.hear(1, a.sent.at(-1)!, start)
  const t = start + 200
  a.visit(t)
  b.visit(t, 1)
  p.at = q.at = a.shell.pos!.toArray()
  q.t = t
  a.player.pos.copy(a.shell.pos!)
  a.table.step(t, [q, p])
  assert.ok(a.visit(t))
  p.shield = true
  b.player.pos.copy(b.legs.pos!)
  q.at = b.player.pos.toArray()
  q.t = t + 1
  a.table.step(t + 1, [p, q])
  a.table.step(t + 1 + CONTEST, [p, q])
  b.table.hear(1, a.sent.at(-1)!, t + 200)
  assert.ok(b.visit(t + 200, 1))
  assert.equal(b.table.drop(0, t + 200, 1), 'taken')
  assert.equal(a.table.drop(1, t + 200, 1), 'taken')
  a.dispose()
  b.dispose()
})

test('a guest waits for the elected host, ignores bad records, and requires its own contact', () => {
  const b = peer(2, [1]),
    beat: BeatEvent = {k: 'b', h: 1, s: start, n: 1, f: []}
  b.table.hear(1, beat, start)
  assert.equal(b.table.drop(0, start, 1), 'taken', 'older hosts have no shared supplies')
  b.table.hear(
    1,
    {
      ...beat,
      d: [
        [1, 2, 1],
        [0, 2, -1],
      ],
    },
    start,
  )
  b.table.hear(
    3,
    {
      ...beat,
      d: [
        [0, 2, 1],
        [0, 2, 1],
      ],
    },
    start,
  )
  assert.equal(b.table.drop(0, start, 1), 'open')
  assert.equal(b.table.drop(1, start, 1), 'open')
  b.table.hear(1, {...beat, d: [[0, 2, 1], null]}, start)
  assert.equal(b.visit(start), false, 'a verdict without a contact cannot equip a stranger')
  assert.equal(b.shell.pos, null)
  b.dispose()
})

test('the host validates life, pose time, gear, obstruction and eligibility before awarding', () => {
  const a = peer(1),
    p = hunter(1)
  a.table.step(start, [p])
  a.visit(start)
  let t = start + 800
  const at = a.shell.pos!.toArray(),
    q = hunter(2, at, t)
  const high = [at[0], at[1] + 0.03, at[2]]
  for (const bad of [
    {life: 0},
    {hunting: false},
    {away: true},
    {recorded: true},
    {down: true},
    {mode: 'reel'},
    {shield: true},
    {t: start},
    {t: start + 10_000},
    {at: high},
    {at: [1, 0, 1]},
  ] as Partial<Hunter>[]) {
    q.t = t
    a.table.step(t, [p, {...q, ...bad}])
    a.table.step(t + CONTEST, [p, {...q, ...bad}])
    assert.equal(a.table.drop(0, t, 1), 'open')
    t += 200
  }
  const open = a.player.open
  a.player.open = () => false
  q.t = t
  a.table.step(t, [p, q])
  a.table.step(t + CONTEST, [p, q])
  assert.equal(a.table.drop(0, t, 1), 'open')
  a.player.open = open
  q.t = t += 200
  a.table.step(t, [p, q])
  a.table.step(t + CONTEST, [p, {...q, life: 2, at: p.at}])
  assert.equal(a.table.drop(0, t, 1), 'open', 'respawn cancels a pending contact')
  a.table.step(start + SUPPLY_MS, [p, {...q, at: supplySites(floor)[1].toArray(), t: start + SUPPLY_MS - 1}])
  a.table.step(start + SUPPLY_MS + CONTEST, [p, {...q, at: supplySites(floor)[1].toArray(), t: start + SUPPLY_MS - 1}])
  assert.equal(a.table.drop(0, start + SUPPLY_MS, 1), 'open', 'a pose from the previous slot cannot collect')
  a.dispose()
})

test('in a solo kitchen both supplies work immediately, and the next stop is fresh', () => {
  const a = peer(1),
    p = hunter(1)
  a.table.step(start, [p])
  for (const [i, s] of [a.shell, a.legs].entries()) {
    assert.equal(a.visit(start, i), false)
    a.player.pos.copy(s.pos!)
    p.at = a.player.pos.toArray()
    a.table.step(start + i + 1, [p, {...hunter(2, p.at), recorded: true}])
    assert.ok(a.visit(start + i + 1, i))
    assert.equal(a.visit(start + i + 2, i), false)
    assert.equal(s.pos, null)
  }
  const next = start + SUPPLY_MS
  a.visit(next)
  a.player.pos.copy(a.shell.pos!)
  p.at = a.player.pos.toArray()
  a.table.step(next, [p])
  assert.ok(a.visit(next))
  a.dispose()
})

test('a paused, down, already armoured, hanging or obstructed spider cannot collect', () => {
  const s = drop(),
    p = spider()
  s.step(1000, true, p, false)
  p.pos.copy(s.pos!)
  assert.equal(s.step(1000, false, p, false), false)
  assert.equal(s.pos, null)
  assert.equal(s.step(1000, true, p, true), false)
  assert.equal(s.pos, null)
  p.down = true
  assert.equal(s.step(1000, true, p, false), false)
  p.down = false
  p.mode = 'reel'
  assert.equal(s.step(1000, true, p, false), false)
  p.mode = 'ground'
  const wall = new T.PlaneGeometry(0.04, 0.04).translate(p.pos.x, p.pos.y, p.pos.z + 0.006)
  const covered = spider(new MeshBVH(wall))
  covered.pos.copy(p.pos)
  covered.pos.z += 0.012
  assert.equal(s.step(1000, true, covered, false), false)
  assert.equal(s.step(1000, true, p, false), true)
  s.dispose()
})

test('a kitchen without a landing spot stays empty, and leaving releases each mesh resource once', () => {
  const scene = new T.Scene(),
    bvh = new MeshBVH(new T.PlaneGeometry(1, 1))
  const s = createSupply({scene, bvh}),
    counts = new Map<T.Material | T.BufferGeometry, number>()
  assert.equal(s.step(5000, true, spider(), false), false)
  assert.equal(s.pos, null)
  scene.traverse((o: Visible) => {
    if (!o.isMesh) return
    for (const resource of [o.material!, o.geometry!])
      if (!counts.has(resource)) {
        counts.set(resource, 0)
        resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource)! + 1))
      }
  })
  assert.ok(counts.size > 0)
  s.dispose()
  s.dispose()
  assert.equal(scene.children.length, 0)
  for (const n of counts.values()) assert.equal(n, 1)
})

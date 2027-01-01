import test from 'node:test'
import assert from 'node:assert/strict'
import {PlaneGeometry, Quaternion, Vector2, Vector3} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer} from '../src/player.ts'
import {posture, pack, unpack} from '../src/net/track.ts'
import {keyOf, readRider, RISE, towers} from '../src/net/tower.ts'
import type {Player} from '../src/player.ts'
import type {Climber} from '../src/net/tower.ts'

type View = Climber & {
  forward: Vector3
  turn: Quaternion
  vel: Vector3
  up: Vector3
  live: boolean
  life: number
  side: number
}

const dt = 1 / 120,
  R = 0.0052,
  idle = new Vector2(),
  ahead = new Vector2(0, 1)

test('eight players walk on, travel together and close the gap after a middle rider jumps', () => {
  const table = new MeshBVH(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2).toNonIndexed())
  const players = [163, 7, 2, 11, 4, 8, 3, 5].map((id, i) => {
    const p = createPlayer(table, {jump() {}, land() {}, flight() {}})
    p.reset()
    p.id = id
    p.pos.set(0, R, i * 0.04)
    p.forward.set(0, 0, -1)
    return p
  })
  const [base] = players
  const views = players.map(me =>
    players.map((p): View => ({
      id: p.id!,
      life: 1,
      live: true,
      side: me.id! < p.id! ? -1 : 1,
      pos: new Vector3(),
      vel: new Vector3(),
      up: new Vector3(),
      forward: new Vector3(),
      turn: new Quaternion(),
    })),
  )
  let time = 0
  function tick(walker?: Player) {
    time += dt * 1000
    const poses = players.map(p => {
      const state = pack({
        ...posture(p, time),
        t: time,
        at: p.pos.toArray(),
        q: p.orientation.toArray(),
        here: true,
        run: 1,
        score: 0,
        caught: 0,
        colour: 1,
      })
      const pose = unpack(state, time)!
      readRider(pose)
      return pose
    })
    players.forEach((me, i) => {
      const members = views[i],
        self = members[i]
      members.forEach((m, j) => {
        const a = poses[j]
        m.pos.fromArray(a.at)
        m.turn.fromArray(a.q)
        m.up.set(0, 1, 0).applyQuaternion(m.turn)
        m.forward.set(0, 0, 1).applyQuaternion(m.turn)
        m.vel.copy(players[j].vel)
        m.walkable = a.mode === 'ground'
        m.backStep = m.walkable ? a.flight : 0
        m.stackKey = a.stackKey
        m.stackLevel = a.stackLevel
      })
      Object.assign(self, {stackKey: keyOf(me.stackBase), stackLevel: me.stackClaim, backStep: me.backStep})
      towers(members)
      me.tower = self.tower!
      me.slot = self.slot!
      me.crowd = members.filter(m => m !== self && me.pos.distanceToSquared(m.pos) < 0.13 ** 2)
    })
    for (const p of players) p.update(dt, p === walker ? ahead : idle, 0)
  }
  function check(group: Player[]) {
    const ids = group.map(p => p.id)
    group.forEach((p, i) => {
      assert.deepEqual(
        p.tower?.map(m => m.id),
        ids,
        'roster seen by ' + p.id,
      )
      assert.equal(p.mode, 'ground')
      assert.equal(p.stackLevel, i + 1)
      assert.equal(p.onBack?.id, group[i - 1]?.id)
      assert.equal(p.stackBase?.id, i ? base.id : undefined)
      assert.ok(Math.abs(p.pos.y - R - i * RISE) < 0.0002, 'height of ' + p.id)
      assert.ok(Math.hypot(p.pos.x - base.pos.x, p.pos.z - base.pos.z) < 0.005, 'alignment of ' + p.id)
    })
  }

  for (let i = 1; i < players.length; i++) {
    const walker = players[i]
    for (let n = 0; n < 300 && walker.pos.z > 0.01; n++) tick(walker)
    for (let n = 0; n < 72; n++) tick()
    check(players.slice(0, i + 1))
  }
  for (let n = 0; n < 60; n++) {
    tick(base)
    check(players)
  }
  assert.ok(base.pos.z < -0.06)

  const middle = players[3],
    remaining = players.filter(p => p !== middle)
  middle.press()
  for (let n = 0; n < 24; n++) {
    middle.plan(ahead, 0, null)
    tick()
  }
  check(players)
  middle.release()
  let airborne = false
  for (let n = 0; n < 100; n++) {
    tick()
    airborne ||= middle.mode === 'air'
    for (const p of remaining.slice(1)) assert.equal(p.stackBase?.id, base.id)
    if (n >= 12) check(remaining)
  }
  assert.ok(airborne && Math.abs(middle.launch.y - 3 * RISE) < 0.0002)
  assert.equal(middle.mode, 'ground')
  assert.equal(middle.stackLevel, 1)
  assert.equal(middle.onBack, null)
  assert.ok(middle.pos.distanceTo(base.pos) > 0.03)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bearing} from '../src/net/bearing.ts'
const view = {x: 0, y: -0.6, z: -0.8},
  p = {x: 0.25, y: 0.02, z: -0.4}
type Case = [x: number, z: number, label: string, turns: number]
const at = (x: number, z: number, y = 0) => ({x: p.x + x, y: p.y + y, z: p.z + z})

test('the player is the origin and clockwise bearings follow the camera', () => {
  for (const [x, z, label, turns] of [
    [0, -1, 'Ahead', 0],
    [1, -1, 'Ahead right', 1],
    [1, 0, 'Right', 2],
    [1, 1, 'Behind right', 3],
    [0, 1, 'Behind', 4],
    [-1, 1, 'Behind left', 5],
    [-1, 0, 'Left', 6],
    [-1, -1, 'Ahead left', 7],
  ] as Case[]) {
    const b = bearing(view, p, at(x, z))!
    assert.equal(b.label, label)
    assert.ok(Math.cos(b.angle - (turns * Math.PI) / 4) > 0.999)
  }
  assert.equal(bearing({x: -1, z: 0}, p, at(0, -0.2))!.label, 'Right')
  assert.equal(bearing({x: 1, z: 0}, p, at(0, -0.2))!.label, 'Left')
})
test('a climb changes the distance but not the turn, and directly overhead has no sideways jitter', () => {
  const b = bearing(view, p, at(0.03, 0, 0.04))!
  assert.deepEqual([b.label, b.cm], ['Right', 5])
  assert.equal(bearing(view, p, at(0.001, 0, 0.09))!.label, 'Directly above')
  assert.equal(bearing(view, p, at(0, 0, -0.02))!.label, 'Directly below')
  assert.equal(bearing(view, p, p), null)
})

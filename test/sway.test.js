import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {createSway, DRAWN} from '../src/sway.js'

const strand = (n = 30, long = .48) => { const points = Array.from({length: n}, (_, i) => new V(long * i / (n - 1), .3, 0)); return createSway({points, size: points.map(p => p.x), length: long}) }

test('the strand bends under a weight where that is, stays tied at both ends, and springs back when it lets go', () => {
  const s = strand(), out = new V(); s.bear(.16, new V(0, -.014, 0)); assert.ok(s.loaded)
  assert.ok(Math.abs(s.at(.16, out).y - .286) < 1e-9); assert.ok(Math.abs(s.at(0, out).y - .3) < 1e-9 && Math.abs(s.at(.48, out).y - .3) < 1e-9); assert.ok(s.at(.08, out).y > .286 && s.at(.08, out).y < .3)
  const low = Math.min(...s.drawn().map(p => p.y)); assert.ok(low > .2855 && low < .287); assert.equal(s.drawn().length, DRAWN)
  s.free(); const first = s.at(.16, out).y; assert.ok(first < .292, 'it starts from where it was'); let over = 0; for (let i = 0; i < 60; i++) { s.step(1 / 60); over = Math.max(over, s.at(.16, out).y - .3) }
  assert.ok(over > .001 && over < .014, 'it swings past its rest: ' + over); for (let i = 0; i < 300; i++) s.step(1 / 60); assert.equal(s.ringing, false); assert.equal(s.drawn(), s.points)
})

test('it moves the same at 30 frames a second and at 144', () => {
  const at = hz => { const s = strand(), out = new V(); s.bear(.2, new V(.002, -.012, .003)); s.free(new V(0, .3, 0)); for (let i = 0; i < hz / 2; i++) s.step(1 / hz); return s.at(.13, out) }
  assert.ok(at(30).distanceTo(at(144)) < 1e-5 && at(60).distanceTo(at(144)) < 1e-5)
})

test('the nearest place on it is found along the whole way of a fast fall', () => {
  const s = strand(), n = s.near(new V(.31, .5, .004), new V(.31, .1, .004)); assert.ok(Math.abs(n.d - .004) < 1e-9 && Math.abs(n.a - .31) < 1e-9 && Math.abs(n.k - .5) < 1e-9)
})

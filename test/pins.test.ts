import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {beyond, edge, stack} from '../src/net/pins.ts'
import {distance} from '../src/net/bearing.ts'
import type {Edge, Pin} from '../src/net/pins.ts'
import type {Point} from '../src/net/track.ts'

type Screen = [w: number, h: number, coarse?: boolean]
type Side = 'below' | 'above' | 'right' | 'left'
const V = T.Vector3
function lens(w: number, h: number) {
  const c = new T.PerspectiveCamera(58, w / h, 0.001, 8)
  c.position.set(0.3, 0.04, -0.2)
  c.lookAt(0.3, 0.006, -0.28)
  c.updateMatrixWorld()
  return c
}

test('only those on another level, or far off down there, are held in the picture', () => {
  assert.equal(beyond(0.006, 0.006, 0.9), false, 'both on the table')
  assert.equal(beyond(0.006, 0.16, 0.4), false, 'one on the teapot')
  assert.ok(beyond(0.006, -0.2, 0.3))
  assert.ok(beyond(-0.755, 0.006, 0.9))
  assert.ok(beyond(-0.755, -0.3, 0.5))
  assert.equal(beyond(-0.755, -0.755, 0.1), false, 'side by side on the street')
  assert.ok(beyond(-0.755, -0.755, 1.4))
})
test('a name points the right way, stays on every screen and never jumps while they or the view go round', () => {
  for (const [w, h, coarse] of [
    [1280, 720],
    [1720, 1000],
    [390, 844, true],
    [844, 390, true],
    [366, 229, true],
  ] as Screen[]) {
    const cam = lens(w, h),
      at = new V(),
      out = {} as Edge,
      was = {} as Edge
    for (const [p, side] of [
      [[0.3, -0.6, -0.4], 'below'],
      [[1.4, 0.0, -0.3], 'right'],
      [[-0.9, 0, -0.3], 'left'],
      [[0.3, 0.9, -0.35], 'above'],
      [[0.3, -0.5, 0.3], 'below'],
    ] as [p: Point, side: Side][]) {
      edge(cam, at.fromArray(p), w, h, coarse!, out)
      assert.ok(out.held)
      const x = out.x - w / 2,
        y = out.y - h / 2
      assert.ok(
        {
          below: y > 0 && y > Math.abs(x),
          above: y < 0,
          right: x > 0 && x > Math.abs(y) * 0.4,
          left: x < 0 && -x > Math.abs(y) * 0.4,
        }[side],
        `${side} at ${w}: ${x}, ${y}`,
      )
    }
    for (let i = 0; i <= 2000; i++) {
      const a = (i / 2000) * 2 * Math.PI
      edge(cam, at.set(0.3 + Math.sin(a) * 0.5, -0.35, -0.2 + Math.cos(a) * 0.5), w, h, coarse!, out)
      assert.ok(
        out.x > w * 0.15 && out.x < w * 0.85 + 60 && out.y > h * 0.1 && out.y < h - 21,
        `${w}x${h}: ${out.x}, ${out.y}`,
      )
      if (coarse && out.y > (h > w ? h * 0.78 : h * 0.72))
        assert.ok(Math.abs(out.x - w / 2) < w * 0.03, 'under a thumb: ' + out.x)
      if (i)
        assert.ok(
          Math.hypot(out.x - was.x, out.y - was.y) < w * 0.02,
          `jumps at ${i} on ${w}: ${Math.hypot(out.x - was.x, out.y - was.y)}`,
        )
      Object.assign(was, out)
    }
    let inside = 0
    for (let i = 0; i <= 2000; i++) {
      edge(cam, at.set(0.3 - 0.4 + i * 0.0004, -0.02, -0.5), w, h, coarse!, out)
      if (!out.held) inside++
      if (i) assert.ok(Math.hypot(out.x - was.x, out.y - was.y) < w * 0.01)
      Object.assign(was, out)
    }
    assert.ok(inside > 50)
  }
})
test('three names at most, one above the other, and they ease into place', () => {
  const held = [0.9, 0.3, 0.5, 1.4].map((far, id): {id: number; pin: Pin} => ({
    id,
    pin: {x: 600 + id * 9, y: 600, held: true, low: true, far, up: 0, to: 0, fresh: true},
  }))
  const all = held.slice()
  stack(held, 1 / 60)
  assert.deepEqual(
    held.map(r => r.id),
    [1, 2, 0, 3],
  )
  assert.deepEqual(
    held.map(r => r.pin.shown),
    [true, true, true, false],
  )
  assert.deepEqual(
    held.slice(0, 3).map(r => r.pin.up),
    [0, 44, 88],
  )
  all[1].pin.far = 2
  stack(held, 1 / 60)
  const second = all[2].pin
  assert.equal(second.to, 0)
  assert.ok(second.up > 25 && second.up < 44, 'on its way: ' + second.up)
  for (let i = 0; i < 60; i++) stack(held, 1 / 60)
  assert.ok(second.up < 0.1)
  const top = [0.3, 0.5].map((far): {pin: Pin} => ({
    pin: {x: 600, y: 110, held: true, low: false, far, up: 0, to: 0, fresh: true},
  }))
  stack(top, 1 / 60)
  assert.deepEqual(
    top.map(r => r.pin.y - r.pin.up),
    [110, 154],
  )
})
test('distances', () => assert.deepEqual([7, 99, 100, 346].map(distance), ['7 cm', '99 cm', '1.0 m', '3.5 m']))

// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {beside} from '../src/hud.ts'

test('points never rise through a message, wherever it stands and wherever they start', () => {
  const rise = Number(
    /@keyframes float\{.*?translateY\(-(\d+)px\)/.exec(
      readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'),
    )[1],
  )
  for (const [w, h, top, width, height] of [
    [1280, 720, 137, 420, 64],
    [390, 716, 354, 330, 52],
    [844, 390, 218, 300, 48],
    [800, 340, 221, 300, 48],
    [320, 568, 336, 240, 44],
    [366, 229, 103, 220, 36],
  ]) {
    const message = {left: w / 2 - width / 2, top, width, height}
    let moved = 0
    for (let y = h * 0.12; y < h * 0.84; y += 3)
      for (const x of [4, w / 2 - 30, w / 2 + width / 2 - 6, w - 70]) {
        const spot = {x, y, wide: 62, high: 30},
          to = beside(spot, message, h),
          start = to ?? y
        if (to !== null) moved++
        if (x + 62 > message.left && x < message.left + width)
          assert.ok(
            start + 30 <= top || start - rise >= top + height,
            `${w} by ${h}: from ${y.toFixed(0)} they start at ${start.toFixed(0)} and rise ${rise}`,
          )
        assert.ok(to === null || (to > 0 && to + 30 < h), `${w} by ${h}: ${to} is outside`)
      }
    assert.ok(moved, `${w} by ${h}`)
  }
  assert.equal(beside({x: 4, y: 230, wide: 62, high: 30}, {left: 250, top: 218, width: 300, height: 48}, 390), null)
})

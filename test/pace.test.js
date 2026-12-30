// Sharpness is given up only when it helps, and comes back.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createPace} from '../src/pace.js'
const run = (pace, frames, ms) => { let q = 1, least = 1; for (let i = 0; i < frames; i++) { q = pace(typeof ms === 'function' ? ms(q, i) : ms); least = Math.min(least, q) } return {q, least} }
test('a good machine at 60 a second stays sharp', () => { assert.equal(run(createPace(), 6000, 16.7).least, 1) })
test('after one slow second it gets sharp again at 60 a second', () => { const p = createPace(); assert.ok(run(p, 60, 40).q < 1); assert.equal(run(p, 60 * 90, 16.7).q, 1) })
test('a screen held at 30 a second ends up sharp', () => { const p = createPace(); run(p, 600, 33.3); let sum = 0; for (let i = 0; i < 3000; i++) sum += p(33.3); assert.ok(sum / 3000 > .97, 'on average ' + sum / 3000) })
test('a slow graphics card gets a smaller picture and keeps it', () => { const p = createPace(), cost = q => 6 + 26 * q * q; run(p, 900, cost); const r = run(p, 3600, cost); assert.ok(cost(r.q) < 21, 'still slow at ' + r.q); assert.ok(r.q > .55) })
test('a very slow one goes to the smallest', () => { assert.equal(run(createPace(), 1500, q => 10 + 90 * q * q).q, .5) })
// Seconds until the picture is as small as it has to be, on a graphics card that takes `cost` for each size.
const settle = cost => { const p = createPace(); let q = 1, t = 0; while (t < 60_000 && q > .5 && cost(q) > 21) { const ms = cost(q); q = p(ms); t += ms } return {q, after: t / 1000} }
test('a slow computer finds its size before the player gives up', () => {
  for (const [name, cost, size, most] of [['10 a second', q => 10 + 90 * q * q, .5, 5], ['15 a second', q => 6 + 60 * q * q, .5, 5], ['25 a second', q => 4 + 36 * q * q, .6, 5], ['4 a second', q => 20 + 230 * q * q, .5, 8]]) {
    const {q, after} = settle(cost); assert.equal(q, size, name); assert.ok(after < most, `${name}: after ${after.toFixed(1)} s`)
  }
})
test('a long pause is not a slow computer, and one that cannot be helped keeps its picture', () => {
  const p = createPace(); let q = 1; for (let n = 0; n < 40; n++) { q = p(900); for (let i = 0; i < 30; i++) q = p(16.7) } assert.equal(q, 1)
  const slow = createPace(); let sum = 0; for (let i = 0; i < 400; i++) { const s = slow(110); if (i > 100) sum += s } assert.ok(sum / 299 > .95, 'on average ' + sum / 299)
})

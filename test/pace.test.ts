import test from 'node:test'
import assert from 'node:assert/strict'
import {createPace, software} from '../src/pace.ts'
import type {Card, Pace} from '../src/pace.ts'
type Cost = (quality: number, frame?: number) => number
const run = (pace: Pace, frames: number, ms: number | Cost) => {
  let q = 1,
    least = 1
  for (let i = 0; i < frames; i++) {
    q = pace(typeof ms === 'function' ? ms(q, i) : ms)
    least = Math.min(least, q)
  }
  return {q, least}
}
test('a good machine at 60 a second stays sharp', () => {
  assert.equal(run(createPace(), 6000, 16.7).least, 1)
})
test('after one slow second it gets sharp again at 60 a second', () => {
  const p = createPace()
  assert.ok(run(p, 60, 40).q < 1)
  assert.equal(run(p, 60 * 90, 16.7).q, 1)
})
test('a screen held at 30 a second ends up sharp', () => {
  const p = createPace()
  run(p, 600, 33.3)
  let sum = 0
  for (let i = 0; i < 3000; i++) sum += p(33.3)
  assert.ok(sum / 3000 > 0.97, 'on average ' + sum / 3000)
})
test('a slow graphics card gets a smaller picture and keeps it', () => {
  const p = createPace(),
    cost = (q: number) => 6 + 26 * q * q
  run(p, 900, cost)
  const r = run(p, 3600, cost)
  assert.ok(cost(r.q) < 21, 'still slow at ' + r.q)
  assert.ok(r.q > 0.55)
})
test('a very slow one goes to the smallest', () => {
  assert.equal(run(createPace(), 1500, q => 10 + 90 * q * q).q, 0.5)
})
const settle = (cost: Cost) => {
  const p = createPace()
  let q = 1,
    t = 0
  while (t < 60_000 && q > 0.5 && cost(q) > 21) {
    const ms = cost(q)
    q = p(ms)
    t += ms
  }
  return {q, after: t / 1000}
}
test('a slow computer finds its size before the player gives up', () => {
  for (const [name, cost, size, most] of [
    ['10 a second', q => 10 + 90 * q * q, 0.5, 5],
    ['15 a second', q => 6 + 60 * q * q, 0.5, 5],
    ['25 a second', q => 4 + 36 * q * q, 0.6, 5],
    ['4 a second', q => 20 + 230 * q * q, 0.5, 8],
  ] as [name: string, cost: Cost, size: number, most: number][]) {
    const {q, after} = settle(cost)
    assert.equal(q, size, name)
    assert.ok(after < most, `${name}: after ${after.toFixed(1)} s`)
  }
})
test('a long pause is not a slow computer, and one that cannot be helped keeps its picture', () => {
  const p = createPace()
  let q = 1
  for (let n = 0; n < 40; n++) {
    q = p(900)
    for (let i = 0; i < 30; i++) q = p(16.7)
  }
  assert.equal(q, 1)
  const slow = createPace()
  let sum = 0
  for (let i = 0; i < 400; i++) {
    const s = slow(110)
    if (i > 100) sum += s
  }
  assert.ok(sum / 299 > 0.95, 'on average ' + sum / 299)
})
test('a browser that draws without the graphics card is known by its name', () => {
  const gl = (name: string) => ({
    RENDERER: 1,
    getExtension: () => ({UNMASKED_RENDERER_WEBGL: 2}),
    getParameter: (n: number) => (n === 2 ? name : 'WebKit WebGL'),
  })
  for (const name of [
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
    'ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'llvmpipe (LLVM 15.0.7, 256 bits)',
    'Apple Software Renderer',
  ])
    assert.equal(software(gl(name)), true, name)
  for (const name of [
    'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)',
    'ANGLE (NVIDIA, NVIDIA L4 Direct3D11)',
    'Mali-G78',
    'Apple GPU',
    'WebKit WebGL',
  ])
    assert.equal(software(gl(name)), false, name)
  assert.equal(
    (software as (gl: Pick<Card, 'getExtension'>) => boolean)({
      getExtension() {
        throw new Error('lost')
      },
    }),
    false,
  )
})
test('a computer whose processor is the slow part keeps its picture', () => {
  for (const base of [55, 90, 140]) {
    const p = createPace()
    let q = 1,
      sharp = 0,
      t = 0,
      whole = 0
    while (t < 90_000) {
      const ms = base * (1 + 0.15 * Math.sin(t / 2300)) + (Math.floor(t / 1000) % 7 === 0 ? base * 0.6 : 0) + 3 * q * q
      q = p(ms)
      t += ms
      whole += ms
      sharp += ms * q
    }
    assert.ok(sharp / whole > 0.85, `${base} ms: ${(sharp / whole).toFixed(2)} of the picture on average`)
  }
})
test('a picture made smaller while the kitchen still loaded comes back when that was not the reason', () => {
  const p = createPace()
  let q = 1,
    t = 0,
    least = 1,
    back = 0
  while (t < 60_000) {
    const ms = (t < 4000 ? 130 : 60) + 4 * q * q
    q = p(ms)
    t += ms
    least = Math.min(least, q)
    if (q < 1) back = t
  }
  assert.equal(q, 1)
  assert.ok(least < 1)
  assert.ok(back < 25_000, 'after ' + back)
})
test('a slow graphics card is asked about it less and less often', () => {
  const p = createPace(),
    cost = (q: number) => 10 + 90 * q * q
  let q = 1,
    t = 0,
    more = 0,
    asked = 0,
    was = 1
  while (t < 300_000) {
    const ms = cost(q)
    q = p(ms)
    t += ms
    if (t > 10_000 && q > 0.5) more += ms
    if (t > 10_000 && q > was) asked++
    was = q
  }
  assert.ok(asked <= 4, asked + ' times')
  assert.ok(more < 15_000, 'for ' + more + ' ms')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {createBreaks} from '../src/breaks.ts'
type Frames = number | ((t: number) => number)
function game({ms, play = () => true}: {ms: Frames; play?: (t: number) => boolean}) {
  let t = 0
  const b = createBreaks({
    playing: () => play(t),
    rest: async n => {
      for (const end = t + n; t < end;) {
        const m = typeof ms === 'function' ? ms(t) : ms
        t += m
        b.frame(m)
      }
    },
  })
  return {
    b,
    wait: async (most: number) => {
      const from = t
      await b.before(most)
      return t - from
    },
    get t() {
      return t
    },
  }
}
test('a computer that keeps up gets everything after the first moments', async () => {
  for (const ms of [8, 16.7, 25, 33.4]) {
    const g = game({ms}),
      t = await g.wait(60_000)
    assert.ok(t < 1200, `${ms} ms: ${t}`)
    assert.equal(await g.wait(60_000), 0)
  }
})
test('at the menu nobody waits, however slow it is', async () => {
  assert.equal(await game({ms: 120, play: () => false}).wait(60_000), 0)
})
test('a slow one gets it in the next break', async () => {
  const g = game({ms: 70, play: t => t < 20_000}),
    t = await g.wait(60_000)
  assert.ok(t >= 20_000 && t < 20_600, 'after ' + t)
})
test('and after a while even without one', async () => {
  const g = game({ms: 70}),
    t = await g.wait(30_000)
  assert.ok(t >= 30_000 && t < 33_000, 'after ' + t)
})
test('one that only stutters while something loads goes on as soon as it has caught its breath', async () => {
  const g = game({ms: t => (t < 4000 ? 80 : 17)})
  const t = await g.wait(60_000)
  assert.ok(t > 4000 && t < 7000, 'after ' + t)
})
test('a single long pause is not a slow computer', () => {
  const b = createBreaks({playing: () => true, rest: async () => {}})
  for (let i = 0; i < 200; i++) b.frame(17)
  b.frame(1500)
  assert.equal(b.strained, false)
  for (let i = 0; i < 20; i++) b.frame(80)
  assert.equal(b.strained, true)
})
test('whoever stands in front of it does not wait', async () => {
  let near = false,
    n = 0
  const b = createBreaks({
    playing: () => true,
    rest: async () => {
      for (let i = 0; i < 4; i++) b.frame(80)
      if (++n === 40) near = true
    },
  })
  await b.before(1e9, () => near)
  assert.equal(n, 40)
})
test('nobody waits for a game that is closed', async () => {
  let over = false
  const b = createBreaks({
    playing: () => true,
    gone: () => over,
    rest: async () => {
      over = true
    },
  })
  await b.before(1e9)
})

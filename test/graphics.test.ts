import test from 'node:test'
import assert from 'node:assert/strict'
import {LONGEST, TRIES, createCatchUp, wakeGraphics} from '../src/graphics.ts'

function card(busy: number) {
  const said: string[] = []
  let frames = 0,
    lost = false
  return {
    said,
    frames: () => frames,
    lose: () => (lost = true),
    frame: async () => {
      frames++
    },
    gl: {
      SYNC_GPU_COMMANDS_COMPLETE: 1,
      SYNC_STATUS: 2,
      SIGNALED: 3,
      fenceSync() {
        said.push('mark')
        return {}
      },
      flush: () => void said.push('send'),
      getSyncParameter: () => (frames >= busy ? 3 : 0),
      deleteSync: () => void said.push('forget'),
      isContextLost: () => lost,
    } as const,
  }
}

test('a card that is done by the next frame costs one frame', async () => {
  const c = card(1)
  await createCatchUp(c.gl, c.frame)()
  assert.equal(c.frames(), 1)
  assert.deepEqual(c.said, ['mark', 'send', 'forget'])
})
test('a slow card gets the frames it needs, up to a limit', async () => {
  const slow = card(7),
    never = card(Infinity)
  await createCatchUp(slow.gl, slow.frame)()
  await createCatchUp(never.gl, never.frame)()
  assert.deepEqual([slow.frames(), never.frames()], [7, LONGEST])
})
test('nobody waits for a card that is gone', async () => {
  const c = card(Infinity)
  c.lose()
  await createCatchUp(c.gl, c.frame)()
  assert.equal(c.frames(), 1)
})
test('a card that says no is asked again after a rest, and not for ever', async () => {
  const ask = async (yes: number) => {
    let asked = 0,
      rests = 0
    await wakeGraphics(
      () => (++asked >= yes ? {} : null),
      async () => {
        rests++
      },
    )
    return [asked, rests]
  }
  assert.deepEqual(await ask(1), [1, 0])
  assert.deepEqual(await ask(3), [3, 2])
  assert.deepEqual(await ask(Infinity), [TRIES, TRIES - 1])
})

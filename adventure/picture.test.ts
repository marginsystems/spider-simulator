import test from 'node:test'
import assert from 'node:assert/strict'
import {Texture} from 'three'
import {lanes, send} from './picture.ts'
import {shrink} from './shrink.ts'
import type {TestContext} from 'node:test'

interface Bitmap {
  width: number
  height: number
  closed: boolean
}
function unpacker(t: TestContext, width: number, height: number) {
  const made: Bitmap[] = [],
    before = globalThis.createImageBitmap
  globalThis.createImageBitmap = (_from: ImageBitmapSource, how?: unknown) => {
    const {resizeWidth = width, resizeHeight = height} = (how ?? {}) as ImageBitmapOptions,
      bitmap = {width: resizeWidth, height: resizeHeight, closed: false, close: () => void (bitmap.closed = true)}
    made.push(bitmap)
    return Promise.resolve(bitmap)
  }
  t.after(() => void (globalThis.createImageBitmap = before))
  return made
}
const file = new Blob()

test('A phone keeps the small picture and closes the large one', async t => {
  for (const [side, most, small] of [
    [4096, 1024, 1024],
    [2048, 2048, 1024],
    [512, 1024, 256],
    [2048, Infinity, 2048],
  ]) {
    const made = unpacker(t, side, side)
    const image = await shrink({file, flip: false, most, size: null})
    assert.deepEqual([image.width, image.height], [small, small])
    assert.deepEqual(
      made.map(({closed}) => closed),
      most === Infinity ? [false] : [true, false],
    )
  }
})

test('A picture of the wrong size is refused and closed', async t => {
  const made = unpacker(t, 1024, 512)
  await assert.rejects(shrink({file, flip: false, most: 1024, size: [1024, 1024]}), /1024 by 1024/)
  assert.deepEqual(
    made.map(({closed}) => closed),
    [true],
  )
})

test('No more than two pictures unpack at the same time, and a broken one holds nobody up', async () => {
  const inTurn = lanes(2)
  let open = 0,
    most = 0
  const work = (n: number) => async () => {
    most = Math.max(most, ++open)
    await new Promise(done => setTimeout(done, 1))
    open--
    if (n === 1) throw new Error('broken')
    return n
  }
  const done = await Promise.allSettled([0, 1, 2, 3, 4, 5].map(n => inTurn(work(n))))
  assert.equal(most, 2)
  assert.deepEqual(
    done.map(({status}) => status === 'fulfilled'),
    [true, false, true, true, true, true],
  )
})

test('Textures that share a picture go to the card together', () => {
  const first = new Texture(),
    twin = first.clone(),
    other = new Texture(),
    sent: Texture[] = [],
    told: string[] = []
  first.userData.sent = () => void told.push('first')
  const loads = send({initTexture: (t: Texture) => void sent.push(t)}, [first, other, twin])
  assert.equal(loads.length, 2)
  loads[0]()
  assert.deepEqual(sent, [first, twin])
  loads[1]()
  assert.deepEqual(sent, [first, twin, other])
  assert(told.length)
})

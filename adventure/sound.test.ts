import test from 'node:test'
import assert from 'node:assert/strict'
import {acoustics, createStreetSound} from './sound.ts'
import type {Outlet} from './sound.ts'

type Address = ArrayBuffer & string

test('crowd enters through the grille and recedes on the way back', () => {
  const street = acoustics(0, -0.5, 0),
    vent = acoustics(0, 1, 0)
  const back = acoustics(0, 1, Math.PI),
    maze = acoustics(0.43, -2, 0)
  assert.ok(street.hz > 16000 && vent.hz < 1400 && back.hz < vent.hz)
  assert.ok(back.gain < street.gain * 0.3 && acoustics(0, 2, 0).gain === 0)
  assert.ok(acoustics(0, 1, Math.PI / 2).pan > 0.7 && acoustics(0, 1, -Math.PI / 2).pan < -0.7)
  assert.equal(vent.vent, 1)
  assert.equal(maze.maze, 1)
  assert.ok(maze.gain < street.gain * 0.5)
})

test('A failed download does not advance the pedestrians’ dialogue', async t => {
  const heard: string[] = [],
    saved: [key: string, value: string][] = []
  const param = {setTargetAtTime() {}}
  const node = () => ({
    connect: (n: Outlet) => n,
    disconnect() {},
    stop() {},
    start(this: {buffer: {id: string}}) {
      heard.push(this.buffer.id)
    },
    gain: param,
    Q: param,
    playbackRate: param,
    frequency: param,
    pan: param,
  })
  const ctx = {
    currentTime: 0,
    createGain: node,
    createBiquadFilter: node,
    createStereoPanner: node,
    createBufferSource: node,
    decodeAudioData: async (id: Address) => ({duration: 2, id}),
  }
  const env = {
    localStorage: {
      getItem() {
        return null
      },
      setItem(k: string, v: string) {
        saved.push([k, v])
      },
    },
    document: {baseURI: 'https://example.test/'},
  }
  let attempts = 0
  t.mock.method(globalThis, 'fetch', async (url: URL) => ({
    ok: !url.pathname.endsWith('/queue.mp3') || ++attempts > 1,
    arrayBuffer: async () => url.href,
  }))
  for (const [key, value] of Object.entries(env)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, {configurable: true, value})
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else delete (globalThis as Record<string, unknown>)[key]
    })
  }
  const sound = createStreetSound(
    ctx,
    node(),
    node(),
    1,
    () => {},
    () => {},
  )
  const step = async (time: number) => {
    ctx.currentTime = time
    sound.update({x: 0, y: 0.02, z: -0.5}, 0, true, time, 0)
    await new Promise(r => setImmediate(r))
  }
  await step(0)
  await step(2)
  assert.deepEqual(saved, [])
  assert.equal(attempts, 1)
  await step(3.25)
  await step(3.5)
  assert.ok(heard.some(url => url.endsWith('/queue.mp3')))
  assert.deepEqual(saved, [['spider-voice', '1']])
  sound.dispose()
})

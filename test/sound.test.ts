import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createAudio, heard, keepSound, soundWanted} from '../src/audio.ts'
import type {Buzzing, SoundName} from '../src/audio.ts'

type Kind =
  'Gain' | 'DynamicsCompressor' | 'Convolver' | 'Oscillator' | 'BiquadFilter' | 'StereoPanner' | 'BufferSource'
type Knob = 'gain' | 'frequency' | 'Q' | 'pan' | 'threshold' | 'ratio'
interface Dial {
  value: number
  setValueAtTime(v: number): void
  linearRampToValueAtTime(): void
  exponentialRampToValueAtTime(): void
  setTargetAtTime(v: number): void
}
interface Plug {
  kind: Kind
  to: Plug[]
  connect(m: Plug): Plug
  start(): void
  stop(): void
}
type Piece = Plug & Record<Knob, Dial>
type Cardboard = Record<`create${Kind}`, () => Piece>
type Clock = {setInterval(...a: Parameters<typeof setInterval>): NodeJS.Timeout}
type Page = EventTarget & {hidden: boolean}
type Browser = {document?: Page; window?: {AudioContext: new () => Pick<Card, 'state' | 'resume' | 'suspend'>}}

const made: Piece[] = [],
  param = (): Dial => ({
    value: 0,
    setValueAtTime(v) {
      this.value = v
    },
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime(v) {
      this.value = v
    },
  })
class Card {
  currentTime = 0
  sampleRate = 800
  state = 'suspended'
  destination = {}
  resume() {
    this.state = 'running'
  }
  suspend() {
    this.state = 'suspended'
  }
  createBuffer(c: number, n: number) {
    return {getChannelData: () => new Float32Array(n)}
  }
}
for (const kind of [
  'Gain',
  'DynamicsCompressor',
  'Convolver',
  'Oscillator',
  'BiquadFilter',
  'StereoPanner',
  'BufferSource',
] as const)
  (Card.prototype as Card & Cardboard)[('create' + kind) as keyof Cardboard] = function () {
    const n = {
      kind,
      to: [] as Plug[],
      connect(m: Plug) {
        this.to.push(m)
        return m
      },
      start() {},
      stop() {},
    } as Piece
    for (const k of ['gain', 'frequency', 'Q', 'pan', 'threshold', 'ratio'] as const) n[k] = param()
    made.push(n)
    return n
  }
const page = ((globalThis as Browser).document = Object.assign(new EventTarget(), {hidden: false})),
  leave = (hidden: boolean) => {
    page.hidden = hidden
    page.dispatchEvent(new Event('visibilitychange'))
  }
let card: Card
const keep = (made: Card) => {
  card = made
}
;(globalThis as Browser).window = {
  AudioContext: class extends Card {
    constructor() {
      super()
      keep(this)
    }
  },
}
const timers = globalThis.setInterval
;(globalThis as Clock).setInterval = (...a) => {
  const t = timers(...a)
  t.unref()
  return t
}

const audio = createAudio(),
  fly = (x: number, z: number, spread = 1) => ({pos: new T.Vector3(x, 0, z), spread, alive: true, phase: 1})
const sides = () =>
  made
    .filter(n => n.kind === 'StereoPanner')
    .map(side => ({pan: side.pan.value, loud: made.find(n => n.kind === 'Gain' && n.to.includes(side))!.gain.value}))
    .filter(v => v.loud > 1e-6)
function listen(flies: Buzzing[], near = 0.1) {
  heard.flies = flies
  audio.update({fly: near})
  return sides()
}
heard.ear.identity()
audio.toggle()

test('a fly that sits is silent', () => {
  assert.equal(listen([fly(0.1, -0.1, 0)]).length, 0)
})
test('a flying one is heard from its own side, and louder when near', () => {
  const [left] = listen([fly(-0.2, -0.05)])
  audio.update({})
  const [right] = listen([fly(0.2, -0.05)])
  audio.update({})
  const [far] = listen([fly(0.9, -0.2)])
  audio.update({})
  assert.ok(left.pan < -0.5 && right.pan > 0.5, `${left.pan} and ${right.pan}`)
  assert.ok(far.loud < right.loud * 0.4 && far.loud > 0, `${far.loud} against ${right.loud}`)
  heard.ear.makeRotationY(Math.PI)
  audio.update({})
  const [turned] = listen([fly(0.2, -0.05)])
  heard.ear.identity()
  assert.ok(turned.pan < -0.5, 'the listener turned round and the sound did not')
})
test('one that starts up next to you is heard over a crowd far away', () => {
  audio.update({})
  const crowd = Array.from({length: 7}, (_, i) => fly(0.8 + i * 0.02, -0.3))
  listen(crowd)
  const now = listen([...crowd, fly(-0.06, -0.05)])
  assert.equal(now.length, 4)
  assert.ok(
    now.some(v => v.pan < -0.5),
    'the near one is missing',
  )
})
test('no flies are heard in the menu, in a pause or after they are caught', () => {
  audio.update({})
  const f = fly(0.1, 0)
  assert.equal(listen([f]).length, 1)
  assert.equal(listen([f], 9).length, 0)
  listen([f])
  audio.update({})
  assert.equal(sides().length, 0)
  listen([f])
  f.alive = false
  assert.equal(listen([f]).length, 0)
})
test('leaving the page silences it, and coming back does not', () => {
  assert.equal(card.state, 'running')
  leave(true)
  assert.equal(card.state, 'suspended', 'it plays on in a hidden tab')
  leave(false)
  assert.equal(card.state, 'running')
  audio.toggle()
  leave(true)
  leave(false)
  assert.equal(card.state, 'suspended', 'it was switched off')
  audio.toggle()
  assert.equal(card.state, 'running')
})
test('switched off, the sound card goes to sleep after the fade', async () => {
  audio.toggle()
  assert.equal(card.state, 'running', 'cut off before the fade')
  await new Promise(r => setTimeout(r, 600))
  assert.equal(card.state, 'suspended')
  audio.toggle()
  assert.equal(card.state, 'running')
})

function sent(call: () => void) {
  const from = made.length
  call()
  const now = made.slice(from),
    side = now.find(n => n.kind === 'StereoPanner')
  return {
    now,
    side,
    loud: side && now.find(n => n.to.includes(side))!.gain.value,
    sources: now.filter(n => n.kind === 'Oscillator' || n.kind === 'BufferSource'),
  }
}
const names: SoundName[] = [
    'strike',
    'struck',
    'clash',
    'beaten',
    'bump',
    'rescue',
    'snap',
    'slam',
    'land',
    'alarm',
    'step',
    'jump',
    'thwip',
    'note',
    'tick',
    'go',
    'warn',
    'lock',
    'swing',
    'squash',
    'level',
    'star',
    'heal',
    'shell',
    'shield',
    'legs',
    'emote',
  ],
  master = made.find(n => n.kind === 'Gain')!
test('every sound can come from a place, and then nothing of it goes past that place', () => {
  for (const name of names) {
    const {now, side, sources} = sent(() => audio.at(name, new T.Vector3(0.2, 0, 0), 1))
    assert.ok(sources.length && side!.to.includes(master), name)
    assert.deepEqual(
      now.filter(n => n !== side && n.to.includes(master)),
      [],
      name + ' is also heard at full volume',
    )
    const plain = sent(() => audio.play(name, 1))
    assert.ok(!plain.side && plain.now.some(n => n.to.includes(master)), name + ' as it was')
  }
})
test('it is full at 5 cm, a quarter at 30 cm, gone at 1.2 m, and from the right side', () => {
  const from = (x: number, z = 0) => sent(() => audio.at('strike', new T.Vector3(x, 0, z))),
    near = (a: number | undefined, b: number) => assert.ok(Math.abs(a! - b) < 0.01, a + ' is not ' + b)
  near(from(0.05).loud, 1)
  near(from(0.3).loud, 0.25)
  near(from(0).loud, 1)
  assert.equal(from(1.21).now.length, 0)
  let last = 2
  for (const d of [0.05, 0.1, 0.3, 0.6, 0.9, 1.1]) {
    const {loud} = from(d)
    assert.ok(loud! < last && loud! > 0)
    last = loud!
  }
  assert.ok(from(0.2).side!.pan.value > 0.5 && from(-0.2).side!.pan.value < -0.5)
  near(from(0, -0.2).side!.pan.value, 0)
  near(from(0).side!.pan.value, 0)
  heard.ear.makeRotationY(Math.PI)
  assert.ok(from(0.2).side!.pan.value < -0.5)
  heard.ear.identity()
})
test('a hit I take sounds lower than one I land', () => {
  const pitch = (name: SoundName) => {
    const {sources, now} = sent(() => audio.play(name))
    return Math.max(
      ...sources.map(s =>
        s.kind === 'Oscillator' ? s.frequency.value : now.find(n => s.to.includes(n))!.frequency.value,
      ),
    )
  }
  assert.ok(pitch('struck') < pitch('strike') / 3 && pitch('strike') < pitch('clash'))
})
test('while sound is off a place makes none either', () => {
  audio.toggle()
  assert.equal(sent(() => audio.at('strike', new T.Vector3())).now.length, 0)
  audio.toggle()
  assert.equal(sent(() => createAudio().at('strike', new T.Vector3())).now.length, 0, 'before it was ever on')
})
test('all four emotes play distinct cues locally and from a rival position', () => {
  const sig = (n: number) => {
    const {sources, now} = sent(() => audio.play('emote', n))
    assert.ok(sources.length >= 2, 'emote ' + n)
    const spatial = sent(() => audio.at('emote', new T.Vector3(0.2, 0, 0), n))
    assert.ok(spatial.sources.length >= 2 && spatial.side!.to.includes(master), 'spatial emote ' + n)
    assert.deepEqual(
      spatial.now.filter(x => x !== spatial.side && x.to.includes(master)),
      [],
    )
    return sources
      .map(
        s =>
          s.kind +
          ':' +
          Math.round(s.kind === 'Oscillator' ? s.frequency.value : now.find(f => s.to.includes(f))!.frequency.value),
      )
      .join(',')
  }
  const shapes = [1, 2, 3, 4].map(sig)
  assert.equal(new Set(shapes).size, 4, shapes.join(' | '))
})
test('star chimes higher than level, shield rings higher than shell, and all stay silent when muted', () => {
  const peak = (name: SoundName) => {
    const {sources, now} = sent(() => audio.play(name))
    return Math.max(
      ...sources.map(s =>
        s.kind === 'Oscillator' ? s.frequency.value : now.find(f => s.to.includes(f))!.frequency.value,
      ),
    )
  }
  assert.ok(peak('star') > peak('level'))
  assert.ok(peak('shield') > peak('shell'))
  audio.toggle()
  for (const name of ['level', 'star', 'heal', 'shell', 'shield', 'legs', 'emote'] as const) {
    assert.equal(sent(() => audio.play(name, 2)).now.length, 0, name)
    assert.equal(sent(() => audio.at(name, new T.Vector3(0.1, 0, 0), 2)).now.length, 0, name)
  }
  audio.toggle()
})
test('the first press starts the sound, and the switch shows it before that', () => {
  const played = card,
    fresh = createAudio(true)
  assert.equal(fresh.on, true)
  assert.equal(card, played, 'it plays before the first press')
  fresh.hush(true)
  fresh.hush(false)
  assert.equal(card, played, 'the switch of the site counts as a press')
  fresh.wake()
  const mine = card
  assert.notEqual(mine, played)
  assert.equal(mine.state, 'running')
  mine.state = 'suspended'
  fresh.wake()
  assert.equal(mine.state, 'running', 'the next press does not bring it back')
  assert.equal(card, mine, 'every press makes another one')
  fresh.dispose()
  card = played
})
test('a player who turned the sound off loads none of it', () => {
  const played = card,
    fresh = createAudio(soundWanted(() => ({getItem: () => 'off'})))
  fresh.wake()
  assert.equal(fresh.on, false)
  assert.equal(card, played)
  assert.equal(fresh.toggle(), true)
  assert.notEqual(card, played)
  fresh.dispose()
  card = played
})
test('the sound is on until it is turned off, and the choice stays', () => {
  const kept = new Map<string, string>(),
    store = () => ({
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    }),
    none = () => {
      throw new Error('no storage in this frame')
    }
  assert.equal(soundWanted(store), true)
  keepSound(false, store)
  assert.deepEqual([...kept], [['spider-sound', 'off']])
  assert.equal(soundWanted(store), false)
  keepSound(true, store)
  assert.equal(soundWanted(store), true)
  assert.equal(soundWanted(none), true)
  keepSound(false, none)
})

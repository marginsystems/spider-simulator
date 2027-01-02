import {Matrix4, Vector3} from 'three'
import {REMIX} from './remix.config.ts'
import {createStreetSound} from '../adventure/sound.ts'
import type {StreetSound} from '../adventure/sound.ts'
import type {Fly} from './flies.ts'

export type Buzzing = Pick<Fly, 'pos' | 'spread' | 'alive' | 'phase'>
type Graded = 'step' | 'grip' | 'claw' | 'slide' | 'caught' | 'twang' | 'creak' | 'land' | 'snap' | 'bump'
type Plain =
  | 'jump'
  | 'thwip'
  | 'snapped'
  | 'warn'
  | 'lock'
  | 'swing'
  | 'thud'
  | 'slam'
  | 'squash'
  | 'alarm'
  | 'note'
  | 'shutter'
  | 'tick'
  | 'go'
  | 'strike'
  | 'struck'
  | 'clash'
  | 'beaten'
  | 'rescue'
  | 'level'
  | 'star'
  | 'heal'
  | 'shell'
  | 'shield'
  | 'legs'
export type SoundName = Graded | Plain | 'emote'
export type SoundArgs<N extends SoundName = SoundName> = N extends Graded
  ? [strength: number]
  : N extends 'emote'
    ? [emote?: number]
    : []
type Sounds = {[N in SoundName]: (...a: SoundArgs<N>) => void}
interface Cue {
  d: number
  v: number
  a?: number
  t?: number
  to?: AudioNode
}
export interface Hiss extends Cue {
  f0: number
  f1?: number
  q?: number
  type?: BiquadFilterType
}
export interface Tone extends Cue {
  f: number
  f1?: number
  type?: OscillatorType
}
interface Mixer extends GainNode {
  verb?: ConvolverNode
}
interface Voice {
  o: OscillatorNode
  o2: OscillatorNode
  f: BiquadFilterNode
  g: GainNode
  side: StereoPannerNode
  fly: Buzzing | null
  loud: number
}
type Timer = ReturnType<typeof setTimeout>

export const heard: {flies: Buzzing[]; ear: Matrix4} = {flies: [], ear: new Matrix4()}
const CHOICE = 'spider-sound'
export function soundWanted(storage: () => Pick<Storage, 'getItem'> = () => localStorage) {
  try {
    return storage().getItem(CHOICE) !== 'off'
  } catch {
    return true
  }
}
export function keepSound(yes: boolean, storage: () => Pick<Storage, 'setItem'> = () => localStorage) {
  try {
    storage().setItem(CHOICE, yes ? 'on' : 'off')
  } catch {}
}
export function createAudio(wanted = false) {
  let street: StreetSound | undefined,
    ctx: AudioContext | undefined,
    master: Mixer | undefined,
    out: Mixer | undefined,
    music: GainNode | undefined,
    noise: AudioBuffer | undefined,
    voices: Voice[] = [],
    fade: Timer | undefined,
    on = wanted,
    pressed = false,
    hushed = false,
    beat = 0,
    timer: Timer | undefined,
    disposed = false
  const now = () => ctx!.currentTime
  function boot() {
    if (disposed) return
    ctx = new (window.AudioContext || window.webkitAudioContext!)()
    out = master = ctx.createGain()
    master.gain.value = 0
    const lim = ctx.createDynamicsCompressor()
    lim.threshold.value = -14
    lim.ratio.value = 6
    master.connect(lim).connect(ctx.destination)
    const len = ctx.sampleRate * 2
    noise = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    const ir = ctx.createBuffer(2, ctx.sampleRate * 0.9, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const x = ir.getChannelData(c)
      for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3.4)
    }
    const verb = ctx.createConvolver()
    verb.buffer = ir
    const wet = ctx.createGain()
    wet.gain.value = 0.22
    verb.connect(wet).connect(master)
    music = ctx.createGain()
    music.gain.value = REMIX.sound.music
    music.connect(master)
    music.connect(verb)
    master.verb = verb
    voices = Array.from({length: 4}, voice)
    schedule()
    document.addEventListener('visibilitychange', rest)
  }
  function rest() {
    if (disposed || !ctx) return
    if (on && !document.hidden) void ctx.resume()
    else void ctx.suspend()
  }
  function voice(): Voice {
    const o = ctx!.createOscillator(),
      o2 = ctx!.createOscillator(),
      f = ctx!.createBiquadFilter(),
      g = ctx!.createGain(),
      side = ctx!.createStereoPanner()
    o.type = o2.type = 'sawtooth'
    f.type = 'bandpass'
    f.Q.value = 0.8
    g.gain.value = 0
    o.connect(f)
    o2.connect(f)
    f.connect(g).connect(side).connect(master!)
    side.connect(master!.verb!)
    o.start()
    o2.start()
    return {o, o2, f, g, side, fly: null, loud: 0}
  }
  const way = new Vector3(),
    right = new Vector3(),
    loudness = (f: Buzzing) =>
      f.alive ? (f.spread * f.spread) / (1 + (way.setFromMatrixPosition(heard.ear).distanceTo(f.pos) / 0.15) ** 1.5) : 0
  function hum(play: boolean) {
    for (const v of voices) if (!(v.loud = play && v.fly ? loudness(v.fly) : 0)) v.fly = null
    if (play)
      for (const f of heard.flies) {
        const loud = loudness(f)
        if (loud < 0.002 || voices.some(v => v.fly === f)) continue
        const v = voices.reduce((p, q) => (q.loud < p.loud ? q : p))
        if (v.loud < loud * 0.5) {
          v.fly = f
          v.loud = loud
        }
      }
    for (const {o, o2, f, g, side, fly, loud} of voices) {
      g.gain.setTargetAtTime(loud * 0.13, now(), 0.04)
      if (!fly) continue
      const d = way.setFromMatrixPosition(heard.ear).subVectors(fly.pos, way).length() || 1,
        pitch = REMIX.flies.buzz + 26 * Math.abs(Math.sin(fly.phase)) + 12 * fly.spread
      o.frequency.setTargetAtTime(pitch, now(), 0.06)
      o2.frequency.setTargetAtTime(pitch * 1.034, now(), 0.06)
      f.frequency.setTargetAtTime(560 + 640 / (1 + d / 0.15), now(), 0.06)
      side.pan.setTargetAtTime((way.dot(right.setFromMatrixColumn(heard.ear, 0)) / d) * 0.85, now(), 0.04)
    }
  }
  function env(g: GainNode, a: number, peak: number, d: number, t = now()) {
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
  }
  function hiss({f0, f1 = f0, d, v, q = 1, type = 'bandpass', a = 0.002, t = now(), to = out!}: Hiss) {
    const s = ctx!.createBufferSource(),
      f = ctx!.createBiquadFilter(),
      g = ctx!.createGain()
    s.buffer = noise!
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(f0, t)
    f.frequency.exponentialRampToValueAtTime(f1, t + d)
    env(g, a, v, d, t)
    s.connect(f).connect(g).connect(to)
    if (to === master) g.connect(master!.verb!)
    s.start(t, Math.random())
    s.stop(t + d + 0.1)
  }
  function tone({f, f1 = f, d, v, type = 'sine', a = 0.002, t = now(), to = out!}: Tone) {
    const o = ctx!.createOscillator(),
      g = ctx!.createGain()
    o.type = type
    o.frequency.setValueAtTime(f, t)
    o.frequency.exponentialRampToValueAtTime(f1, t + d)
    env(g, a, v, d, t)
    o.connect(g).connect(to)
    if (to === master) g.connect(master!.verb!)
    o.start(t)
    o.stop(t + d + 0.1)
  }
  const hz = (n: number) => 440 * Math.pow(2, (n - 69) / 12)
  function pluck(n: number, t: number, v: number) {
    tone({f: hz(n), d: 0.34, v, type: 'triangle', t, to: music})
    tone({f: hz(n) * 2, d: 0.12, v: v * 0.35, t, to: music})
  }
  const {bass, tune, beat: pulse, volume} = REMIX.sound
  let next = 0,
    energy = 0
  function schedule() {
    clearInterval(timer)
    next = now() + 0.1
    timer = setInterval(() => {
      if (!on) {
        next = now() + 0.1
        return
      }
      while (next < now() + 0.2) {
        const i = beat % 32
        if (i % 2 === 0) pluck(bass[i / 2], next, 0.16)
        const n = tune[i]
        if (n && (energy > 0.1 || i % 8 < 4)) pluck(n + (beat % 64 > 31 ? 12 : 0), next, 0.075 + energy * 0.05)
        if (energy > 0.5 && i % 2) hiss({f0: 7000, d: 0.03, v: 0.02, t: next})
        next += pulse - energy * 0.035
        beat++
      }
    }, 60)
  }
  const sounds: Sounds = {
    step: v => hiss({f0: 2600 + Math.random() * 2600, d: 0.014, v: 0.035 * v, q: 3}),
    jump: () => {
      hiss({f0: 500, f1: 1900, d: 0.13, v: 0.16, a: 0.01})
      tone({f: 210, f1: 480, d: 0.1, v: 0.1, type: 'triangle'})
    },
    thwip: () => {
      hiss({f0: 6500, f1: 1100, d: 0.13, v: 0.34, q: 2.2})
      tone({f: 1500, f1: 260, d: 0.11, v: 0.1, type: 'sawtooth'})
    },
    grip: v => {
      hiss({f0: 3600, f1: 1500, d: 0.05, v: 0.11 * v, q: 2})
      tone({f: 520, f1: 400, d: 0.11, v: 0.05 * v, type: 'triangle'})
    },
    claw: v => hiss({f0: 5200 + Math.random() * 1800, d: 0.011, v: 0.05 * v, q: 5}),
    slide: v => hiss({f0: 1900 + 1500 * v, f1: 2200 + 1700 * v, d: 0.16, v: 0.045 * v, q: 1.1, a: 0.05}),
    caught: v => {
      hiss({f0: 5200, f1: 900, d: 0.09, v: 0.2 + 0.12 * v, q: 1.6})
      tone({f: 196 + 60 * v, f1: 168, d: 0.42, v: 0.1 + 0.07 * v, type: 'triangle'})
      tone({f: 590 + 90 * v, f1: 520, d: 0.2, v: 0.045, t: now() + 0.012})
    },
    twang: v => {
      tone({f: 330, f1: 236, d: 0.34, v: 0.09 + 0.06 * v, type: 'triangle'})
      tone({f: 990, f1: 800, d: 0.1, v: 0.03, t: now() + 0.006})
    },
    creak: v => {
      tone({f: 260 + 160 * v, f1: 200 + 170 * v, d: 0.1, v: 0.05 + 0.05 * v, type: 'sawtooth'})
      hiss({f0: 2400, f1: 1700, d: 0.07, v: 0.08, q: 5})
    },
    snapped: () => {
      hiss({f0: 6800, f1: 1500, d: 0.07, v: 0.34, q: 1.8})
      tone({f: 700, f1: 190, d: 0.16, v: 0.13, type: 'triangle'})
    },
    land: v => {
      tone({f: 150, f1: 70, d: 0.09, v: 0.22 * v})
      hiss({f0: 900, d: 0.05, v: 0.1 * v})
    },
    snap: k => {
      hiss({f0: 3200, d: 0.04, v: 0.3, q: 1.4})
      hiss({f0: 1500, d: 0.05, v: 0.22, t: now() + 0.045})
      const scale = [0, 2, 4, 7, 9, 12, 14, 16]
      tone({f: hz(76 + scale[Math.min(7, k - 1)]), d: 0.5, v: 0.15})
      tone({f: hz(83 + scale[Math.min(7, k - 1)]), d: 0.4, v: 0.08, t: now() + 0.06})
    },
    warn: () => {
      hiss({f0: 260, f1: 620, d: 0.9, v: 0.2, a: 0.4})
    },
    lock: () => tone({f: 880, f1: 860, d: 0.16, v: 0.14, type: 'square'}),
    swing: () => hiss({f0: 500, f1: 3200, d: 0.09, v: 0.55, a: 0.02}),
    thud: () => {
      hiss({f0: 520, f1: 90, d: 0.3, v: 0.8, q: 0.5, type: 'lowpass'})
      tone({f: 84, f1: 30, d: 0.5, v: 1})
      tone({f: 215, f1: 95, d: 0.17, v: 0.4, type: 'triangle'})
      for (let i = 0; i < 5; i++)
        tone({
          f: 240 + Math.random() * 420,
          d: 0.09 + Math.random() * 0.12,
          v: 0.05,
          t: now() + 0.05 + Math.random() * 0.22,
        })
    },
    slam: () => {
      hiss({f0: 2400, f1: 300, d: 0.16, v: 0.95, q: 0.4})
      tone({f: 120, f1: 38, d: 0.32, v: 0.85})
      for (let i = 0; i < 7; i++)
        tone({
          f: 1700 + Math.random() * 3600,
          d: 0.2 + Math.random() * 0.35,
          v: 0.035,
          t: now() + 0.02 + Math.random() * 0.14,
        })
    },
    squash: () => {
      hiss({f0: 700, f1: 180, d: 0.2, v: 0.5, q: 0.7})
      tone({f: 260, f1: 55, d: 0.5, v: 0.24, type: 'sawtooth'})
    },
    alarm: () => {
      for (let i = 0; i < 34; i++) {
        const t = now() + i * 0.052
        tone({f: 2350, d: 0.06, v: 0.13, t})
        tone({f: 2910, d: 0.05, v: 0.1, t: t + 0.02})
      }
    },
    note: () => {
      ;[72, 76, 81].forEach((n, i) => tone({f: hz(n), d: 0.4, v: 0.1, type: 'triangle', t: now() + i * 0.07}))
    },
    shutter: () => {
      hiss({f0: 3400, f1: 2300, d: 0.022, v: 0.3, q: 1.6})
      hiss({f0: 2200, f1: 3600, d: 0.03, v: 0.22, q: 1.4, t: now() + 0.075})
      tone({f: 190, f1: 120, d: 0.04, v: 0.1, type: 'triangle', t: now() + 0.07})
    },
    tick: () => {
      hiss({f0: 4200, d: 0.012, v: 0.22, q: 6})
    },
    go: () => {
      tone({f: hz(76), d: 0.3, v: 0.13})
      tone({f: hz(81), d: 0.5, v: 0.13, t: now() + 0.09})
    },
    strike: () => {
      hiss({f0: 1700, f1: 900, d: 0.035, v: 0.5, q: 0.8})
      tone({f: 230, f1: 95, d: 0.08, v: 0.42, type: 'triangle'})
      hiss({f0: 4600, f1: 2600, d: 0.12, v: 0.11, q: 0.7, a: 0.02, t: now() + 0.025})
    },
    struck: () => {
      hiss({f0: 420, f1: 150, d: 0.17, v: 0.5, q: 0.5, type: 'lowpass'})
      tone({f: 125, f1: 46, d: 0.26, v: 0.5})
      tone({f: 260, f1: 120, d: 0.15, v: 0.2, type: 'triangle'})
    },
    clash: () => {
      hiss({f0: 5200, d: 0.02, v: 0.4, q: 2})
      tone({f: 2700, f1: 2450, d: 0.08, v: 0.12, type: 'triangle'})
      tone({f: 4050, f1: 3800, d: 0.05, v: 0.06})
    },
    beaten: () => {
      ;[76, 72, 67].forEach((n, i) =>
        tone({f: hz(n), f1: hz(n - 1), d: 0.11, v: 0.15, type: 'triangle', t: now() + i * 0.085}),
      )
      tone({f: hz(64), f1: hz(43), d: 0.34, v: 0.17, type: 'triangle', t: now() + 0.255})
      hiss({f0: 900, d: 0.04, v: 0.16, t: now() + 0.56})
    },
    bump: v => {
      tone({f: 190, f1: 115, d: 0.05, v: 0.08 * v, type: 'triangle'})
      hiss({f0: 800, d: 0.035, v: 0.05 * v, q: 0.7})
    },
    rescue: () => {
      ;[67, 74].forEach((n, i) => {
        tone({f: hz(n), d: 0.42, v: 0.13, type: 'triangle', a: 0.015, t: now() + i * 0.13})
        tone({f: hz(n) / 2, d: 0.36, v: 0.06, a: 0.02, t: now() + i * 0.13})
      })
    },
    level: () => {
      ;[76, 80, 83, 88].forEach((n, i) => tone({f: hz(n), d: 0.36, v: 0.12, type: 'triangle', t: now() + i * 0.065}))
    },
    star: () => {
      ;[83, 88, 92, 95].forEach((n, i) => {
        const t = now() + i * 0.07
        tone({f: hz(n), d: 0.48, v: 0.11, type: 'triangle', t})
        tone({f: hz(n + 12), d: 0.24, v: 0.045, t: t + 0.015})
      })
    },
    heal: () => {
      const t = now() + 0.08
      tone({f: hz(79), f1: hz(81), d: 0.26, v: 0.09, type: 'sine', a: 0.01, t})
      tone({f: hz(86), d: 0.34, v: 0.1, type: 'triangle', a: 0.01, t: t + 0.08})
    },
    shell: () => {
      hiss({f0: 3600, f1: 1800, d: 0.04, v: 0.22, q: 2.5})
      tone({f: 440, f1: 660, d: 0.12, v: 0.15, type: 'triangle'})
      tone({f: 990, f1: 1320, d: 0.22, v: 0.11, t: now() + 0.05})
    },
    shield: () => {
      hiss({f0: 5600, f1: 2200, d: 0.07, v: 0.42, q: 2})
      tone({f: 1180, f1: 780, d: 0.22, v: 0.2, type: 'triangle'})
      tone({f: 2360, f1: 1760, d: 0.18, v: 0.12, t: now() + 0.015})
    },
    legs: () => {
      hiss({f0: 1400, f1: 5200, d: 0.14, v: 0.24, q: 1.8, a: 0.01})
      tone({f: 330, f1: 990, d: 0.14, v: 0.14, type: 'sawtooth', a: 0.01})
      tone({f: 990, f1: 1480, d: 0.16, v: 0.11, type: 'triangle', t: now() + 0.08})
    },
    emote: (n = 1) => {
      const t = now()
      if (n === 2) {
        tone({f: hz(81), f1: hz(85), d: 0.16, v: 0.1, type: 'sine', a: 0.008, t})
        tone({f: hz(88), d: 0.24, v: 0.1, type: 'triangle', a: 0.01, t: t + 0.09})
      } else if (n === 3) {
        hiss({f0: 4200, f1: 2600, d: 0.03, v: 0.18, q: 2, t})
        tone({f: hz(78), f1: hz(85), d: 0.09, v: 0.13, type: 'triangle', t})
        tone({f: hz(85), f1: hz(90), d: 0.14, v: 0.13, type: 'triangle', t: t + 0.075})
      } else if (n === 4) {
        ;[76, 81, 88].forEach((m, i) => tone({f: hz(m), d: 0.16, v: 0.1, type: 'triangle', t: t + i * 0.06}))
      } else {
        tone({f: hz(83), f1: hz(88), d: 0.08, v: 0.1, type: 'sine', t})
        tone({f: hz(85), f1: hz(91), d: 0.11, v: 0.1, type: 'sine', t: t + 0.08})
      }
    },
  }
  const reach = (d: number) =>
    Math.min(1, (0.05 / Math.max(d, 0.001)) ** (Math.log(4) / Math.log(6))) * Math.min(1, Math.max(0, (1.2 - d) / 0.6))
  function turn(yes: boolean) {
    if (on === yes) return
    if (!yes) street?.silence()
    on = yes
    if (on && !ctx && pressed) boot()
    if (on && ctx) void ctx.resume()
    if (ctx) master!.gain.setTargetAtTime(on ? volume : 0, now(), 0.06)
    clearTimeout(fade)
    if (!on) fade = setTimeout(rest, 500)
  }
  return {
    route(p: Vector3 | null, yaw?: number, playing?: boolean, t?: number, speed?: number) {
      if (!on || !ctx || disposed) return
      if (p && !street) street = createStreetSound(ctx, master!, music!, REMIX.sound.music, tone, hiss)
      street?.update(p, yaw!, playing!, t!, speed!)
      hum(false)
    },
    streetEvent(...args: Parameters<StreetSound['event']>) {
      if (on && !disposed) street?.event(...args)
    },
    get on() {
      return on
    },
    get hushed() {
      return hushed
    },
    wake() {
      pressed = true
      if (disposed || !on || ctx?.state === 'running') return
      if (!ctx) {
        boot()
        master!.gain.setTargetAtTime(volume, now(), 0.06)
      }
      rest()
    },
    toggle() {
      pressed = true
      if (disposed || hushed) return on
      turn((wanted = !wanted))
      return on
    },
    hush(yes: boolean) {
      if (disposed) return
      hushed = yes
      turn(wanted && !hushed)
    },
    play<N extends SoundName>(name: N, ...a: SoundArgs<N>) {
      if (!disposed && on && ctx?.state === 'running') sounds[name](...a)
    },
    at<N extends SoundName>(name: N, pos: Vector3, ...a: SoundArgs<N>) {
      if (disposed || !on || ctx?.state !== 'running') return
      const d = way.setFromMatrixPosition(heard.ear).subVectors(pos, way).length(),
        loud = reach(d)
      if (!(loud > 0)) return
      const g = ctx.createGain(),
        side = ctx.createStereoPanner()
      g.gain.value = loud
      side.pan.value =
        d > 1e-6 ? (way.dot(right.setFromMatrixColumn(heard.ear, 0)) / d) * 0.85 * Math.min(1, d / 0.03) : 0
      g.connect(side).connect(master!)
      side.connect(master!.verb!)
      out = g
      try {
        sounds[name](...a)
      } finally {
        out = master
      }
    },
    update({fly = 9, level = 0}: {fly?: number; level?: number}) {
      if (disposed || !on || !ctx) return
      energy += (level - energy) * 0.02
      hum(fly < 2)
    },
    dispose() {
      if (disposed) return
      street?.dispose()
      street = undefined
      disposed = true
      on = false
      clearInterval(timer)
      timer = undefined
      clearTimeout(fade)
      fade = undefined
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', rest)
      for (const v of voices) {
        v.fly = null
        try {
          v.o.stop()
        } catch {}
        try {
          v.o2.stop()
        } catch {}
        try {
          v.o.disconnect?.()
        } catch {}
        try {
          v.o2.disconnect?.()
        } catch {}
        try {
          v.f.disconnect?.()
        } catch {}
        try {
          v.g.disconnect?.()
        } catch {}
        try {
          v.side.disconnect?.()
        } catch {}
      }
      voices = []
      if (ctx) {
        const current = ctx
        ctx = master = out = music = noise = undefined
        try {
          current.close?.()?.catch?.(() => {})
        } catch {}
      }
    },
  }
}

export type Audio = ReturnType<typeof createAudio>

import {MathUtils} from 'three'
import {leaks, footprint} from './leaks.ts'
import type {Pool} from './leaks.ts'
import {wet} from './street/road.ts'
import type {Vector3Like} from 'three'
import type {Hiss, Tone} from '../src/audio.ts'

type Clip = Pick<AudioBuffer, 'duration'>
interface Knob {
  value?: number
  setTargetAtTime(value: number, start: number, constant: number): void
}
export interface Outlet {
  connect(to: Outlet): Outlet
  disconnect(): void
}
export interface Volume extends Outlet {
  gain: Knob
}
interface Filter extends Outlet {
  type?: BiquadFilterType
  Q: Knob
  frequency: Knob
}
interface Panner extends Outlet {
  pan: Knob
}
interface Player extends Outlet {
  buffer?: Clip | null
  loop?: boolean
  playbackRate: Knob
  onended?: ((ended: Event) => void) | null
  start(): void
  stop(at?: number): void
}
interface Studio<V extends Volume> {
  currentTime: number
  createGain(): V
  createBiquadFilter(): Filter
  createStereoPanner(): Panner
  createBufferSource(): Player
  decodeAudioData(data: ArrayBuffer): Promise<Clip>
}
type Into<C, V> = Omit<C, 'to'> & {to: V}
type Reaction = 'shoe' | 'home'
export type Happening = 'step' | 'scuttle' | 'shell' | Reaction
declare function Error(status: number): Error

const {smoothstep, lerp, clamp} = MathUtils
const {min, max, sin, cos, hypot} = Math
export function acoustics(x: number, z: number, yaw: number) {
  const d = hypot(x, z - 0.49)
  const open = 1 - smoothstep(z, 0.25, 1.62)
  const outside = 1 - smoothstep(z, 0.1, 0.59)
  const maze = smoothstep(x, 0.23, 0.39) * smoothstep(-z, 1.68, 1.88)
  const direct = outside * (1 - 0.77 * maze),
    vent = smoothstep(z, 0.4, 0.63) * (1 - smoothstep(z, 1.56, 1.84))
  const dx = -x / max(0.002, d),
    dz = (0.49 - z) / max(0.002, d)
  const front = clamp(0.5 - 0.5 * (dx * sin(yaw) + dz * cos(yaw)), 0, 1)
  return {
    gain: lerp(0.31 * open, 0.99, outside) * (1 - 0.66 * maze),
    hz: lerp(315 + open * (220 + 840 * front), 17400, direct),
    pan: (dx * cos(yaw) - dz * sin(yaw)) * (1 - outside) * 0.78,
    music: 1 - 0.64 * open - 0.29 * vent + 0.36 * maze,
    vent,
    maze,
    open,
  }
}

const street = ['queue', 'tap', 'latte', 'maps', 'gary', 'umbrella', 'tuesday', 'rent']
const replies: Record<Reaction, string[]> = {shoe: ['oops', 'receipt', 'sole'], home: ['clap', 'legend']}
export function createStreetSound<V extends Volume>(
  ctx: Studio<V>,
  master: Outlet,
  music: Volume,
  level: number,
  tone: (cue: Into<Tone, V>) => void,
  hiss: (cue: Into<Hiss, V>) => void,
) {
  const all = ctx.createGain(),
    port = ctx.createBiquadFilter(),
    pan = ctx.createStereoPanner(),
    bus = ctx.createGain()
  port.type = 'lowpass'
  port.Q.value = -3
  bus.gain.value = all.gain.value = 0
  bus.connect(port).connect(pan).connect(all).connect(master)
  const buffers = new Map<string, Clip>(),
    loading = new Set<string>(),
    loops = new Map<string, Player>(),
    retry = new Map<string, number>()
  let off = false,
    playing = false,
    voice: Player | null | undefined,
    next = 0,
    reactAt = 0,
    lastFoot = 0,
    lastWater = 0,
    wetAt: Pool | boolean = false
  let pending: Reaction | '' = '',
    clock = 0,
    phrase = 0,
    beat = 0,
    deck: string[] = [],
    enabled = false
  const counter: Record<Reaction, number> = {shoe: 0, home: 0}
  const target = (param: Knob, value: number, time = 0.09) => param.setTargetAtTime(value, ctx.currentTime, time)
  async function load(id: string) {
    if (off || buffers.has(id) || loading.has(id) || ctx.currentTime < retry.get(id)!) return
    loading.add(id)
    try {
      const r = await fetch(new URL('sound/' + id + '.mp3', document.baseURI))
      if (!r.ok) throw Error(r.status)
      const buffer = await ctx.decodeAudioData(await r.arrayBuffer())
      if (!off) {
        buffers.set(id, buffer)
        retry.delete(id)
      }
    } catch {
      if (!off) retry.set(id, ctx.currentTime + 3)
    } finally {
      loading.delete(id)
    }
  }
  function start(id: string, gain: number, side = 0, loop = false, rate = 1) {
    const buffer = buffers.get(id)
    if (!buffer || off) return
    const s = ctx.createBufferSource(),
      volume = ctx.createGain(),
      ear = ctx.createStereoPanner()
    volume.gain.value = gain
    ear.pan.value = side
    s.buffer = buffer
    s.loop = loop
    s.playbackRate.value = rate
    s.connect(volume).connect(ear).connect(bus)
    s.onended = () => {
      s.disconnect()
      volume.disconnect()
      ear.disconnect()
      if (voice === s) voice = null
    }
    s.start()
    return s
  }
  function prepare() {
    if (deck.length === 0) {
      let first = 0
      try {
        first = Number(localStorage.getItem('spider-voice')) % street.length || 0
      } catch {}
      deck = street.slice(first).concat(street.slice(0, first))
    }
    void load(deck[0])
    for (const id in replies)
      void load(replies[id as Reaction][counter[id as Reaction] % replies[id as Reaction].length])
  }
  function silence() {
    if (!enabled) return
    enabled = playing = false
    target(all.gain, 0, 0.045)
    target(music.gain, level)
    voice?.stop(ctx.currentTime + 0.08)
    voice = null
    pending = ''
  }
  function event(kind: Happening, dx = 0, dz = 0, yaw = 0) {
    if (!playing) return
    const now = ctx.currentTime
    if (kind === 'step') {
      const d = hypot(dx, dz)
      if (now - lastFoot > 0.095 && d < 1.3) {
        start(
          'step',
          0.48 / (1 + 14 * d * d),
          (0.85 * (dx * cos(yaw) - dz * sin(yaw))) / max(0.05, d),
          false,
          0.88 + Math.random() * 0.21,
        )
        lastFoot = now
      }
    } else if (kind === 'scuttle') {
      const v = 0.115 * max(0, 1 - hypot(dx, dz) / 0.21)
      if (v > 0) {
        hiss({f0: 2950, f1: 980, d: 0.114, v: v * 0.68, to: all})
        for (const dt of [0, 0.022, 0.061, 0.077, 0.108, 0.15]) {
          hiss({f0: 4650 - 7500 * dt, f1: 1850, d: 0.022, v, t: now + dt, to: all})
        }
      }
    } else if (kind === 'shell') {
      hiss({f0: 3100, f1: 540, d: 0.081, v: 0.19, to: all})
      tone({f: 235, f1: 102, d: 0.068, v: 0.12, to: all})
    } else if (kind in replies && now >= reactAt) {
      pending = kind
      reactAt = now + 9
      next = now + 0.42
    }
  }
  function update(p: Vector3Like | null, yaw: number, run: boolean, t: number, speed: number) {
    if (!p || !run) {
      silence()
      return
    }
    const now = ctx.currentTime,
      {x, y, z} = p
    const a = acoustics(x, z, yaw)
    if (!enabled) {
      enabled = true
      for (const id of ['city', 'chatter', 'step', 'splash']) void load(id)
      prepare()
      target(all.gain, 1)
      next = now + 1.2
      phrase = now + 0.17
    }
    for (const [id, g] of [
      ['city', 0.38],
      ['chatter', 0.19],
    ] as [string, number][]) {
      if (!buffers.get(id)) void load(id)
      else if (!loops.has(id)) loops.set(id, start(id, g, 0, true)!)
    }
    target(bus.gain, a.gain)
    target(port.frequency, a.hz)
    target(pan.pan, a.pan)
    target(music.gain, level * a.music * (voice ? 0.56 : 1), 0.19)
    playing = z < 0.57
    if (playing && z < 0.15 && now >= next && !voice) {
      const key = pending,
        id = key ? replies[key][counter[key] % replies[key].length] : deck[0]
      if (!buffers.get(id)) {
        void load(id)
      } else {
        voice = start(id, 0.64, (Math.random() - 0.5) * 0.66)
        next = now + buffers.get(id)!.duration + 7 + Math.random() * 4
        if (key) {
          counter[key]++
          pending = ''
        } else {
          deck.shift()
          try {
            localStorage.setItem('spider-voice', String((street.indexOf(id) + 1) % street.length))
          } catch {}
        }
        prepare()
      }
    }
    for (const d of leaks) {
      const phase = (t + d.offset) % d.period
      if (phase >= t - clock || t - clock > 0.18 || clock <= 0) continue
      const v = 0.117 / (1 + 48 * ((x - d.x) ** 2 + (z - d.z) ** 2))
      if (v > 0.009) {
        tone({f: 640, f1: 1320, d: 0.069, v, to: all})
        tone({f: 1440, f1: 1050, d: 0.19, v: v * 0.32, t: now + 0.035, to: all})
      }
    }
    clock = t
    const w = footprint(x, y, z) || (z < 0.1 && y < 0.009 && wet(x, z))
    if (w && (!wetAt || (speed > 0.023 && now - lastWater > 0.19))) {
      hiss({f0: 1800, f1: 830, d: 0.07, v: wetAt ? 0.065 : 0.14, to: all})
      if (!wetAt && z < 0.1) start('splash', 0.14)
      lastWater = now
    }
    wetAt = w
    if (now >= phrase) {
      const n = beat++ % 8
      if (a.vent > 0.02) {
        hiss({f0: 207, f1: 194, d: 2.4, a: 0.65, v: 0.048 * a.vent, q: 3, to: all})
        if (n % 2 === 0) tone({f: [196, 293.66, 220, 246.94][n / 2], d: 1.44, a: 0.14, v: 0.024 * a.vent, to: all})
      }
      if (a.maze > 0.02) tone({f: [659, 988, 784, 587, 880, 784, 494, 659][n], d: 0.77, v: 0.036 * a.maze, to: all})
      phrase = now + (a.maze > 0.2 ? 0.38 : 0.81)
    }
  }
  return {
    event,
    update,
    silence,
    dispose() {
      off = true
      silence()
      for (const l of loops.values()) l.stop()
      all.disconnect()
      buffers.clear()
      loops.clear()
      retry.clear()
    },
  }
}

export type StreetSound = ReturnType<typeof createStreetSound>

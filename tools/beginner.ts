import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {pathToFileURL} from 'node:url'
import {createPlayer, START} from '../src/player.ts'
import {sighted} from '../src/hunt.ts'
import {shape} from './table.ts'
import type {Fly, Flies, Hunter, View} from '../src/flies.ts'
import type {FlyRecord} from '../src/net/table.ts'
import type {Player} from '../src/player.ts'

type Brush = Partial<CanvasRenderingContext2D>
type Bench = {createElement(name: 'canvas'): {getContext(kind: '2d'): Brush | null}}
type Beginner = {caught: number; yaw: number}
interface Hunt {
  struck?: number
  update(
    dt: number,
    t: number,
    pos: T.Vector3,
    how: Hunter,
    onCatch: () => void,
    onScare: () => void,
  ): {near: Fly | null; nearest: number}
}
export type FirstRoundOptions = {
  most?: number
  welcome?: (View & {shy: number}) | null
  open?: boolean
  reads?: number
  want?: number
  help?: boolean
}

;(globalThis as {document?: Bench}).document ??= {
  createElement: () => ({
    getContext: () =>
      new Proxy<Brush>(
        {},
        {get: (_, k) => (k === 'createLinearGradient' ? () => ({addColorStop() {}}) : () => {}), set: () => true},
      ),
  }),
}
import {createTable, spot, CAUGHT, FLY} from '../src/net/table.ts'
import {seats} from '../src/net/seats.ts'
import {LESSON} from '../src/round.ts'
const {createFlies} = await import('../src/flies.ts')

const V = T.Vector3,
  dt = 1 / 60,
  turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  {clamp} = T.MathUtils
export async function kitchen() {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(await shape(), 3))
  return new MeshBVH(g)
}
function shared(F: Flies, player: Player, learning: boolean, help: boolean, state: Beginner): Hunt {
  const seen: (FlyRecord | null)[] = [],
    me = {id: 1, life: 1, away: false, hunting: true}
  let at = 1e6,
    struck = 0,
    won: (() => void) | null = null
  const table = createTable({send() {}, ...seats(F), exposed: () => true, won: () => won!()})
  table.arrive(1, [], at)
  return {
    get struck() {
      return struck
    },
    update(dt, t, pos, how, onCatch, onScare) {
      won = onCatch
      at += dt * 1000
      const v = player.vel,
        speed = v.length()
      table.step(at, [
        {
          ...me,
          ...(help && {novice: state.caught < 3, caught: state.caught}),
          learning: learning && !state.caught && t < LESSON,
          at: pos.toArray(),
          way:
            help && state.caught ? [-Math.sin(state.yaw), 0, -Math.cos(state.yaw)] : speed > 0.06 ? v.toArray() : null,
          speed,
          air: player.mode !== 'ground',
          level: player.up.y,
        },
      ])
      const time = at - table.round.start,
        k = table.strike
      if (k?.who === 1 && time >= k.t) struck ||= t
      F.flies.forEach((f, i) => {
        const r = table.flies[i]
        f.stay = f.wait = 1e9
        if (table.biting(i) || !r || r.kind === CAUGHT) {
          f.alive = false
          seen[i] = r
          return
        }
        if (seen[i] !== r) {
          const back = !f.alive || r.kind !== FLY
          seen[i] = r
          f.from.fromArray(r.from)
          f.home.fromArray(r.home)
          f.up.fromArray(r.up)
          f.time = Math.max(0.001, r.dur / 1000)
          f.arch = r.arch || 0
          f.fled = r.fled!
          f.alive = true
          f.held = 0
          if (back) f.pos.fromArray(spot(r, time))
          if (r.kind === FLY && r.by === 1) onScare()
        }
        f.alarm = Math.min(f.alarm, 0.7)
        f.trip = r.kind === FLY ? Math.min(1, Math.max(0, (time - r.t) / r.dur - (dt * 1000) / r.dur)) : 1
      })
      return F.update(
        dt,
        t,
        pos,
        how,
        (p, f) => table.bite(f.index, at),
        () => {},
      )
    },
  }
}
export type FirstRound = ReturnType<typeof firstRound>
export function firstRound(
  bvh: MeshBVH,
  seed: number,
  {
    most = 60,
    welcome = {from: START.at, look: START.look, shy: 0.4},
    open = false,
    reads = 0,
    want = 1,
    help = true,
  }: FirstRoundOptions = {},
) {
  const was = Math.random
  let s = (seed * 7919) % 2147483647
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647
  try {
    const player = createPlayer(bvh, new Proxy({}, {get: () => () => {}})),
      F = createFlies(new T.Scene(), bvh),
      input = new T.Vector2(),
      quat = new T.Quaternion(),
      d = new V()
    player.reset()
    const state = {caught: 0, yaw: 0},
      times: number[] = [],
      world: Hunt = open ? shared(F, player, !!welcome, help, state) : F,
      ahead =
        F.reset(open ? START.at : null, open ? null : welcome)
          ?.pos.clone()
          .sub(START.at) || START.look
    let yaw = Math.atan2(-ahead.x, -ahead.z),
      near: Fly | null = null,
      nearest = 9,
      caught = 0,
      scared = 0,
      told = 0,
      down = 0,
      locked = 0,
      seen = 0,
      rest = 1 + reads + Math.random() * 1.5,
      sway = 0,
      off = 0,
      leaps = 0
    const careful = Math.random() < 0.6,
      react = 0.35 + Math.random() * 0.5
    const first = F.flies.map(f => f.pos.distanceTo(player.pos)).sort((a, b) => a - b)[0]
    for (let t = 0; t < most; t += dt) {
      state.yaw = yaw
      input.set(0, 0)
      rest -= dt
      sway += (Math.random() - 0.5) * dt * 6 - sway * dt * 0.7
      if (near && !player.leaping) {
        d.subVectors(near.pos, player.pos)
        off = turned(Math.atan2(-d.x, -d.z) + sway - yaw)
        yaw += clamp(off * 3, -2.5, 2.5) * dt
        const prey = down ? sighted(F.flies, player, yaw, bvh) : null
        if (player.mode === 'ground') player.plan(input, yaw, prey && d.copy(prey.pos))
        if (down) {
          down += dt
          locked = player.prey ? locked + dt : 0
          if (locked > react || down > 2.2) {
            player.release()
            down = locked = 0
            leaps++
            rest = 0.5 + Math.random() * 0.6
          }
        } else if (player.mode === 'ground' && rest < 0) {
          seen = nearest < 0.11 ? seen + dt : 0
          if (seen > react) {
            player.press()
            down = dt
            seen = 0
          } else if (Math.abs(off) < 1) input.set(0, told && careful && nearest < 0.16 ? 0.28 : 1)
        }
      }
      if (player.leaping || player.mode !== 'ground') {
        down = 0
      }
      player.update(dt, input, yaw)
      ;({near, nearest} = world.update(
        dt,
        t,
        player.pos,
        {airborne: player.mode === 'air', speed: player.vel.length(), mouth: player.pos, quat},
        () => {
          caught ||= t
          times.push(t)
          state.caught++
        },
        () => {
          scared++
          told = 1
        },
      ))
      if (times.length >= want) return {time: caught, times, scared, leaps, first, struck: world.struck}
    }
    return {time: caught || Infinity, times, scared, leaps, first, struck: world.struck}
  } finally {
    Math.random = was
  }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bvh = await kitchen(),
    n = Number(process.argv[2]) || 60,
    old: FirstRoundOptions = process.argv.includes('--old') ? {welcome: null} : {}
  for (const [name, how] of [
    ['timed hunt', {}],
    ['open kitchen', {open: true}],
    ['open kitchen, reads for 20 s first', {open: true, reads: 20}],
    ['three flies as it was', {open: true, want: 3, most: 180, help: false}],
    ['three flies with help', {open: true, want: 3, most: 180}],
  ] as [name: string, how: FirstRoundOptions][]) {
    const all = Array.from({length: n}, (_, i) => firstRound(bvh, i + 1, {...old, ...how})),
      by = [...all].sort((a, b) => a.time - b.time),
      at = (q: number) => by[Math.floor((n - 1) * q)].time.toFixed(1),
      part = (f: (r: FirstRound) => boolean | number | undefined) => Math.round((100 * all.filter(f).length) / n) + '%'
    if (how.want) {
      const third = all.map(r => r.times[2] - r.times[0] || Infinity).sort((a, b) => a - b),
        at3 = (q: number) => third[Math.floor((n - 1) * q)].toFixed(1)
      console.log(
        `${name}: from the first to the third half need ${at3(0.5)} s, 80% ${at3(0.8)} s, 90% ${at3(0.9)} s; leaps ${all.map(r => r.leaps).sort((a, b) => a - b)[n >> 1]}`,
      )
      continue
    }
    console.log(
      `${name}: half catch one within ${at(0.5)} s, 80% within ${at(0.8)} s, 90% within ${at(0.9)} s; nothing after 30 s ${part(r => r.time > 30 + (how.reads || 0))}; startled a fly before that ${part(r => r.scared)}; the swatter came first ${part(r => r.struck && r.struck < r.time)}`,
    )
  }
}

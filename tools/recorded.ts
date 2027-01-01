import * as T from 'three'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
import {createPlayer, START} from '../src/player.ts'
import {sighted} from '../src/hunt.ts'
import {createSwatter, blow} from '../src/swatter.ts'
import {blank, take, run} from '../src/round.ts'
import {createTape, encode, decode, createReel} from '../src/net/tape.ts'
import {createTable, CAUGHT} from '../src/net/table.ts'
import {seats} from '../src/net/seats.ts'
import {kitchen} from './beginner.ts'
import type {Fly} from '../src/flies.ts'
import type {FlyRecord, Hunter} from '../src/net/table.ts'
import type {Recording, Step} from '../src/net/tape.ts'
import type {MeshBVH} from 'three-mesh-bvh'

type Round = {seed: number; tape: Recording}
type Bot = Round & {name: string; text: string}
const {createFlies} = await import('../src/flies.ts')

const V = T.Vector3,
  dt = 1 / 60,
  turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  {clamp} = T.MathUtils
function seeded<Result>(seed: number, work: () => Result) {
  const was = Math.random
  let s = (seed * 7919) % 2147483647
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647
  try {
    return work()
  } finally {
    Math.random = was
  }
}

export const play = (bvh: MeshBVH, seed: number) =>
  seeded(seed, () => {
    const g = blank(),
      events = {
        jump: () => {
          g.film = 0.2
        },
        land() {},
        back() {},
        rescue() {
          g.combo = 0
        },
      },
      player = createPlayer(bvh, events),
      F = createFlies(new T.Scene(), bvh),
      tape = createTape(player),
      input = new T.Vector2(),
      quat = new T.Quaternion(),
      d = new V()
    player.reset()
    const first = F.reset(null, {from: START.at, look: START.look, shy: 1}),
      ahead = first ? first.pos.clone().sub(START.at) : START.look
    let yaw = Math.atan2(-ahead.x, -ahead.z),
      near: Fly | null = null,
      nearest = 9,
      down = 0,
      seen = 0,
      rest = 0.6,
      sway = 0
    const react = 0.2 + Math.random() * 0.3
    tape.start()
    for (let real = 0, clock = 0; real < 200; real += dt) {
      if (!player.leaping || player.airTime > player.flight * 1.25)
        g.film = Math.min(1, g.film + dt * 2.2 * (0.15 + g.film))
      const step = dt * Math.min(g.slow, g.film)
      clock += step
      input.set(0, 0)
      rest -= dt
      sway += (Math.random() - 0.5) * dt * 4 - sway * dt
      if (near && !player.leaping) {
        d.subVectors(near.pos, player.pos)
        const off = turned(Math.atan2(-d.x, -d.z) + sway - yaw)
        yaw += clamp(off * 4, -3, 3) * dt
        const prey = down ? sighted(F.flies, player, yaw, bvh) : null
        if (player.mode === 'ground') player.plan(input, yaw, prey && d.copy(prey.pos))
        if (down) {
          down += dt
          if ((player.prey && down > react) || down > 1.6) {
            player.release()
            down = 0
            rest = 0.4
          }
        } else if (player.mode === 'ground' && rest < 0) {
          seen = nearest < 0.1 ? seen + dt : 0
          if (seen > react) {
            player.press()
            down = dt
            seen = 0
          } else if (Math.abs(off) < 1) input.set(0, nearest < 0.15 ? 0.28 : 1)
        }
      }
      if (player.mode !== 'ground') down = 0
      player.update(step, input, yaw)
      if (run(g, step).out) break
      tape.step(dt)
      ;({near, nearest} = F.update(
        step,
        clock,
        player.pos,
        {airborne: player.mode === 'air', speed: player.vel.length(), mouth: player.pos, quat},
        (p, f) => {
          const bite = tape.bite(f),
            air = player.mode === 'air' && player.leaping
          tape.caught(bite, take(g, air, Math.hypot(p.x - player.launch.x, p.z - player.launch.z)).points)
        },
        () => {},
      ))
    }
    return tape.end()
  })
export const again = (bvh: MeshBVH, tape: Recording, seed: number) =>
  seeded(seed, () => {
    const own = createFlies(new T.Scene(), bvh),
      id = 900_000_001,
      a = new V()
    let t = 1e6
    const table = createTable({
        send() {},
        cast: () => ({catches: tape.catches.map(c => ({...c, by: id})), blows: []}),
        ...seats(own),
      }),
      me: Hunter = {
        id: 1,
        life: 1,
        away: false,
        hunting: true,
        at: [0.85, 0.004, -0.45],
        speed: 0,
        air: false,
        level: 0,
      },
      reel = createReel(tape.steps, () => table.round.start)
    let apart = 0
    const was: (FlyRecord | null)[] = []
    table.arrive(1, [], t)
    for (let n = 0; n < 78 * 60; n++) {
      t += 1000 * dt
      const p = reel.at(t)
      table.step(t, [
        me,
        {id, recorded: true, hunting: table.running(t), at: p.at, speed: p.speed, air: p.mode !== 'ground', level: 1},
      ])
      table.flies.forEach((r, i) => {
        const f = own.flies[i]
        f.alive = !!r && r.kind !== CAUGHT
        if (r?.kind === CAUGHT && r.by === id && was[i] !== r)
          apart = Math.max(apart, a.fromArray(r.home).distanceTo(new V(...reel.at(table.round.start + r.t).at)))
        was[i] = r
      })
    }
    return {...table.earned(id), of: tape.catches.length, apart}
  })
export function cut(bvh: MeshBVH, tape: Recording, from = 42_000, to = 58_000): Recording | null {
  const net = createSwatter(new T.Scene(), bvh),
    p = new V(),
    struck = (s: Step) =>
      [-0.45, -0.22, 0, 0.22, 0.45].every(yaw => {
        net.start(p.fromArray(s.at), 1)
        net.yaw = yaw
        net.update(0, p, new V(), true, {lock() {}, swing() {}, hit() {}})
        return blow(p, net.at, yaw, net.top).hit
      })
  const up = new T.Ray(new V(), new V(0, 1, 0)),
    open = (s: Step) => {
      up.origin.fromArray(s.at)
      const hit = bvh.raycastFirst(up, T.DoubleSide)
      return Math.abs(s.at[0]) < 0.86 && Math.abs(s.at[2]) < 0.48 && (!hit || hit.distance > 0.3)
    }
  const i = tape.steps.findIndex(
    (s, i) =>
      s.t > from &&
      s.t < to &&
      s.mode === 'ground' &&
      tape.steps[i - 1].mode === 'ground' &&
      Math.abs(s.at[1] - tape.steps[0].at[1]) < 0.002 &&
      open(s) &&
      !tape.catches.some(c => Math.abs(c.t - s.t) < 1500) &&
      struck(s),
  )
  if (i < 0) return null
  const steps = tape.steps.slice(0, i + 1),
    catches = tape.catches.filter(c => c.t < steps[i].t)
  return catches.length < 3 ? null : {...tape, swatted: true, steps, catches}
}
const NAMES = ['Fern', 'Dot', 'Fig', 'Moss', 'Bean', 'Juno'],
  WANTED = [3, 5, 7, 9, 12, 16],
  FLAT = [1, 3]
export function cast(bvh: MeshBVH, rounds = 40) {
  const all: Round[] = [],
    picked: Bot[] = []
  for (let i = 1; i <= rounds; i++) {
    const tape = play(bvh, i)
    if (tape) all.push({seed: i, tape})
  }
  console.log(
    all.length,
    'rounds, flies:',
    all
      .map(a => a.tape.catches.length)
      .sort((a, b) => a - b)
      .join(' '),
  )
  WANTED.forEach((wanted, n) => {
    const some = all
      .filter(a => !picked.some(p => p.seed === a.seed))
      .map(a => ({...a, tape: FLAT.includes(n) ? cut(bvh, a.tape) : a.tape}))
      .filter((a): a is Round => a.tape !== null)
      .sort((a, b) => Math.abs(a.tape.catches.length - wanted) - Math.abs(b.tape.catches.length - wanted))
    for (const a of some) {
      const text = encode(a.tape),
        r = again(bvh, decode(text)!, a.seed + 500)
      if (r.caught < r.of) continue
      picked.push({...a, name: NAMES[n], text})
      return
    }
    throw new Error(`nobody for ${NAMES[n]} among ${some.length}`)
  })
  return picked
}
if (process.argv.includes('--bots')) {
  const all = cast(await kitchen())
  for (const {name, seed, tape, text} of all)
    console.log(
      name,
      `round ${seed}, ${tape.catches.length} flies in ${Math.round(tape.steps.at(-1)!.t / 1000)} s${tape.swatted ? ', swatted' : ''}, ${(text.length / 1024).toFixed(1)} KB`,
    )
  writeFileSync(
    new URL('../src/net/bots.ts', import.meta.url),
    `export const BOTS = [\n${all.map(({name, text}) => `  [\n    '${name}',\n    '${text}',\n  ],\n`).join('')}]\n`,
  )
} else if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bvh = await kitchen(),
    n = Number(process.argv[2]) || 12,
    texts: string[] = []
  let got = 0,
    all = 0,
    apart = 0
  for (let i = 1; i <= n; i++) {
    const tape = play(bvh, i)
    if (!tape) {
      console.log(i, 'not kept')
      continue
    }
    const text = encode(tape),
      r = again(bvh, decode(text)!, i + 500)
    texts.push(text)
    got += r.caught
    all += r.of
    apart = Math.max(apart, r.apart)
    console.log(
      i,
      `${r.caught} of ${r.of} flies, ${tape.catches.filter(c => !c.sits).length} in flight, ${r.score} points, ${(text.length / 1024).toFixed(1)} KB, mouth and fly ${(r.apart * 100).toFixed(1)} cm apart at most`,
    )
  }
  console.log(`${got} of ${all} catches made again (${Math.round((100 * got) / all)}%)`)
  const to = process.argv.indexOf('--write')
  if (to > 0) writeFileSync(process.argv[to + 1], JSON.stringify(texts))
}

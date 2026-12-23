// Plays whole rounds with the pretend player of beginner.mjs, grown a little better, records them, and lets each hunt again
// at an empty table. node tools/recorded.mjs [rounds] says how many of its catches a recording still makes with live flies.
// --write FILE saves the recordings as text, for looking at them in the game.
import * as T from 'three'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
import {createPlayer, START} from '../src/player.js'
import {sighted} from '../src/hunt.js'
import {blank, take, run} from '../src/round.js'
import {createTape, encode, decode, createReel} from '../src/net/tape.js'
import {createTable, CAUGHT} from '../src/net/table.js'
import {kitchen} from './beginner.mjs'
const {createFlies} = await import('../src/flies.js')

const V = T.Vector3, dt = 1 / 60, turned = a => Math.atan2(Math.sin(a), Math.cos(a)), {clamp} = T.MathUtils, mute = new Proxy({}, {get: () => () => {}})
function seeded(seed, work) { const was = Math.random; let s = seed * 7919 % 2147483647; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; try { return work() } finally { Math.random = was } }

// One round alone, as the game runs it: a leap and a catch are seen in slow motion, and each catch adds time.
export const play = (bvh, seed) => seeded(seed, () => {
  const g = blank(), events = {jump: () => { g.film = .2 }, land() {}, back() {}, rescue() { g.combo = 0 }}, player = createPlayer(bvh, events), F = createFlies(new T.Scene(), bvh), tape = createTape(player), input = new T.Vector2(), quat = new T.Quaternion(), d = new V()
  player.reset(); const first = F.reset(null, {from: START.at, look: START.look, shy: 1}), ahead = first ? first.pos.clone().sub(START.at) : START.look; let yaw = Math.atan2(-ahead.x, -ahead.z), near = null, nearest = 9, down = 0, seen = 0, rest = .6, sway = 0; const react = .2 + Math.random() * .3
  tape.start()
  for (let real = 0, clock = 0; real < 200; real += dt) {
    if (!player.leaping || player.airTime > player.flight * 1.25) g.film = Math.min(1, g.film + dt * 2.2 * (.15 + g.film))
    const step = dt * Math.min(g.slow, g.film); clock += step; input.set(0, 0); rest -= dt; sway += (Math.random() - .5) * dt * 4 - sway * dt
    if (near && !player.leaping) {
      d.subVectors(near.pos, player.pos); const off = turned(Math.atan2(-d.x, -d.z) + sway - yaw); yaw += clamp(off * 4, -3, 3) * dt; const prey = down ? sighted(F.flies, player, yaw, bvh) : null
      if (player.mode === 'ground') player.plan(input, yaw, prey && d.copy(prey.pos))
      if (down) { down += dt; if (player.prey && down > react || down > 1.6) { player.release(); down = 0; rest = .4 } }
      else if (player.mode === 'ground' && rest < 0) { seen = nearest < .1 ? seen + dt : 0; if (seen > react) { player.press(); down = dt; seen = 0 } else if (Math.abs(off) < 1) input.set(0, nearest < .15 ? .28 : 1) }
    }
    if (player.mode !== 'ground') down = 0
    player.update(step, input, yaw); if (run(g, step).out) break; tape.step(dt)
    ;({near, nearest} = F.update(step, clock, player.pos, {airborne: player.mode === 'air', speed: player.vel.length(), mouth: player.pos, quat}, (p, f) => { const bite = tape.bite(f), air = player.mode === 'air' && player.leaping; tape.caught(bite, take(g, air, Math.hypot(p.x - player.launch.x, p.z - player.launch.z)).points) }, () => {}))
  }
  return tape.end()
})
// The same round again, at a table where the player only sits and watches from the far corner.
export const again = (bvh, tape, seed) => seeded(seed, () => {
  const own = createFlies(new T.Scene(), bvh), id = 900_000_001, a = new V(); let t = 1e6
  const table = createTable({send() {}, cast: () => ({catches: tape.catches.map(c => ({...c, by: id})), blows: []}), seat(i, how, away, was, goal) {
    const f = own.flies[i]; if (how === 'place') own.place(f, goal); else if (how === 'arrive') { own.arrive(f, goal); if (!f.alive) return null } else { f.pos.fromArray(was.home); own.leave(f, away && a.fromArray(away), how === 'flee', goal); if (f.trip) return null }
    return {home: f.home.toArray(), up: f.up.toArray(), from: f.from.toArray(), time: f.time, arch: f.arch}
  }}), me = {id: 1, away: false, waiting: true, hunting: true, at: [.85, .004, -.45], speed: 0, air: false, level: 0}, reel = createReel(tape.steps, () => table.round.start); let apart = 0; const was = []
  table.arrive(1, [], t); for (let n = 0; n < 78 * 60; n++) {
    t += 1000 * dt; const p = reel.at(t); table.step(t, [me, {id, recorded: true, hunting: table.running(t), at: p.at, speed: p.speed, air: p.mode !== 'ground', level: 1}]); me.waiting = false
    table.flies.forEach((r, i) => { const f = own.flies[i]; f.alive = !!r && r.kind !== CAUGHT; if (r?.kind === CAUGHT && r.by === id && was[i] !== r) apart = Math.max(apart, a.fromArray(r.home).distanceTo(new V(...reel.at(table.round.start + r.t).at))); was[i] = r })
  }
  return {...table.earned(id), of: tape.catches.length, apart}
})
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bvh = await kitchen(), n = Number(process.argv[2]) || 12, texts = []; let got = 0, all = 0, apart = 0
  for (let i = 1; i <= n; i++) { const tape = play(bvh, i); if (!tape) { console.log(i, 'not kept'); continue } const text = encode(tape), r = again(bvh, decode(text), i + 500); texts.push(text); got += r.caught; all += r.of; apart = Math.max(apart, r.apart); console.log(i, `${r.caught} of ${r.of} flies, ${tape.catches.filter(c => !c.sits).length} in flight, ${r.score} points, ${(text.length / 1024).toFixed(1)} KB, mouth and fly ${(r.apart * 100).toFixed(1)} cm apart at most`) }
  console.log(`${got} of ${all} catches made again (${Math.round(100 * got / all)}%)`); const to = process.argv.indexOf('--write'); if (to > 0) writeFileSync(process.argv[to + 1], JSON.stringify(texts))
}

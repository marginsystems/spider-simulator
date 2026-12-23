// Someone who has never played: slow to react, bad at steering, runs at every fly until told not to. Plays the first round by the
// real rules, without a picture. node tools/beginner.mjs [rounds] says how long the first catch takes; --old is without the first fly.
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {pathToFileURL} from 'node:url'
import {createPlayer, START} from '../src/player.js'
import {sighted} from '../src/hunt.js'
import {shape} from './table.mjs'
globalThis.document ??= {createElement: () => ({getContext: () => new Proxy({}, {get: (_, k) => k === 'createLinearGradient' ? () => ({addColorStop() {}}) : () => {}, set: () => true})})}
const {createFlies} = await import('../src/flies.js')

const V = T.Vector3, dt = 1 / 60, turned = a => Math.atan2(Math.sin(a), Math.cos(a)), {clamp} = T.MathUtils
export async function kitchen() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(await shape(), 3)); return new MeshBVH(g) }
export function firstRound(bvh, seed, {most = 60, welcome = {from: START.at, look: START.look, shy: .4}} = {}) {
  const was = Math.random; let s = seed * 7919 % 2147483647; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647
  try {
    const player = createPlayer(bvh, new Proxy({}, {get: () => () => {}})), F = createFlies(new T.Scene(), bvh), input = new T.Vector2(), quat = new T.Quaternion(), d = new V()
    player.reset(); const ahead = F.reset(null, welcome)?.pos.clone().sub(START.at) || START.look; let yaw = Math.atan2(-ahead.x, -ahead.z), near = null, nearest = 9, caught = 0, scared = 0, told = 0, down = 0, locked = 0, seen = 0, rest = 1 + Math.random() * 1.5, sway = 0, off = 0, leaps = 0
    const careful = Math.random() < .6, react = .35 + Math.random() * .5; const first = F.flies.map(f => f.pos.distanceTo(player.pos)).sort((a, b) => a - b)[0]
    for (let t = 0; t < most; t += dt) {
      input.set(0, 0); rest -= dt; sway += (Math.random() - .5) * dt * 6 - sway * dt * .7
      if (near && !player.leaping) {
        d.subVectors(near.pos, player.pos); off = turned(Math.atan2(-d.x, -d.z) + sway - yaw); yaw += clamp(off * 3, -2.5, 2.5) * dt
        const prey = down ? sighted(F.flies, player, yaw, bvh) : null
        if (player.mode === 'ground') player.plan(input, yaw, prey && d.copy(prey.pos))
        if (down) { down += dt; locked = player.prey ? locked + dt : 0; if (locked > react || down > 2.2) { player.release(); down = locked = 0; leaps++; rest = .5 + Math.random() * .6 } }
        else if (player.mode === 'ground' && rest < 0) {
          seen = nearest < .11 ? seen + dt : 0
          if (seen > react) { player.press(); down = dt; seen = 0 } else if (Math.abs(off) < 1) input.set(0, told && careful && nearest < .16 ? .28 : 1)
        }
      }
      if (player.leaping || player.mode !== 'ground') { down = 0 }
      player.update(dt, input, yaw)
      ;({near, nearest} = F.update(dt, t, player.pos, {airborne: player.mode === 'air', speed: player.vel.length(), mouth: player.pos, quat}, () => { caught ||= t }, () => { scared++; told = 1 }))
      if (caught) return {time: caught, scared, leaps, first}
    }
    return {time: Infinity, scared, leaps, first}
  } finally { Math.random = was }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bvh = await kitchen(), n = Number(process.argv[2]) || 60, all = Array.from({length: n}, (_, i) => firstRound(bvh, i + 1, process.argv.includes('--old') ? {welcome: null} : {})), by = [...all].sort((a, b) => a.time - b.time), at = q => by[Math.floor((n - 1) * q)].time.toFixed(1), part = f => Math.round(100 * all.filter(f).length / n) + '%'
  console.log(`first catch: half within ${at(.5)} s, 80% within ${at(.8)} s, 90% within ${at(.9)} s; nothing after 15 s ${part(r => r.time > 15)}, after 30 s ${part(r => r.time > 30)}; startled a fly before that ${part(r => r.scared)}; nearest fly at the start ${(all.reduce((s, r) => s + r.first, 0) / n * 100).toFixed(0)} cm`)
}

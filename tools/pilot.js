// Plays the game by itself. Used for balance runs and for filming. Dev only:
// open /?test, then (await import('/tools/pilot.js')).
const {game, player, cam, keys, flies, leap, tick, T} = window
export const seedRandom = n => { let s = n * 7919 % 2147483647 || 1; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647 }
const d = new T.Vector3(), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export function pilot({turn = 4.2} = {}) {
  let goal = null, held = false, ground = 0, chase = 0, flee = 0
  const hold = on => { if (on !== held) { held = on; leap(on) } }
  return dt => {
    if (game.over || game.screen !== 'play') { hold(false); keys.clear(); return }
    chase += dt
    if (!goal?.alive || chase > 4) {
      let best = 9; goal = null; chase = 0
      for (const f of flies.flies) if (f.alive) { d.subVectors(f.pos, player.pos); const off = Math.abs(wrap(Math.atan2(-d.x, -d.z) - cam.yaw)), k = d.length() + off * .1; if (k < best) { best = k; goal = f } }
    }
    if (!goal) return
    d.subVectors(goal.pos, player.pos); const flat = Math.hypot(d.x, d.z), off = wrap(Math.atan2(-d.x, -d.z) - cam.yaw)
    cam.yaw += off * (1 - Math.exp(-dt * turn)); cam.pitch += ((player.mode === 'ground' ? .24 : .12) - cam.pitch) * dt * 2; cam.free = 1
    keys.add('KeyW')
    if (player.mode === 'ground') { ground += dt; if (held && ground < .05) hold(false); if (ground > .16 && Math.abs(off) < .5 && (flat < .16 || flat > .22) || ground > 1.6) { hold(true); ground = 0 } }
    else if (player.mode === 'air') { ground = 0; if (held && player.airTime < .1 && flat < .15) hold(false); if (!held && player.airTime > .3 && d.length() > .1 && player.vel.y < .1) hold(true) }
    else if (player.mode === 'swing') { const rising = player.vel.y > .22 && player.swingTime > .3; if (rising && Math.abs(off) < 1 || player.swingTime > 1.5) hold(false) }
  }
}

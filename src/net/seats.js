// The host's own flies find the way, and everyone flies it: see createTable in table.js.
import {Vector3} from 'three'
import {START} from '../player.js'
const a = new Vector3(), look = new Vector3()
export const seats = own => ({
  seat(i, how, away, was, goal) {
    const f = own.flies[i]; if (how === 'place') own.place(f, goal)
    else if (how === 'arrive') { own.arrive(f, goal); if (!f.alive) return null }
    else { f.pos.fromArray(was.home); own.leave(f, away && a.fromArray(away), how === 'flee', goal); if (f.trip) return null }
    return {home: f.home.toArray(), up: f.up.toArray(), from: f.from.toArray(), time: f.time, arch: f.arch}
  },
  // In plain sight of somebody at `at`, the way they are walking. Whoever has not moved yet looks at the window.
  ahead: (at, way) => { const spot = own.ahead({from: a.fromArray(at), look: way ? look.fromArray(way) : START.look}, true); return spot && {home: spot.toArray(), up: [0, 1, 0]} }
})

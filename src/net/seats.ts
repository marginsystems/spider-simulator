import {Vector3} from 'three'
import {START} from '../player.ts'
import type {Flies, Perch} from '../flies.ts'
import type {Point} from './track.ts'

export type Errand = 'place' | 'arrive' | 'leave' | 'flee'
const a = new Vector3(),
  look = new Vector3()
export const seats = (own: Pick<Flies, 'flies' | 'place' | 'arrive' | 'leave' | 'ahead'>) => ({
  seat(i: number, how: Errand, away: Point | null, was: {home: Point} | null, goal?: Perch | null) {
    const f = own.flies[i]
    if (how === 'place') own.place(f, goal)
    else if (how === 'arrive') {
      own.arrive(f, goal)
      if (!f.alive) return null
    } else {
      f.pos.fromArray(was!.home)
      own.leave(f, away && a.fromArray(away), how === 'flee', goal)
      if (f.trip) return null
    }
    return {home: f.home.toArray(), up: f.up.toArray(), from: f.from.toArray(), time: f.time, arch: f.arch}
  },
  ahead: (at: Point, way?: Point | null) => {
    const spot = own.ahead({from: a.fromArray(at), look: way ? look.fromArray(way) : START.look}, true)
    return spot && {home: spot.toArray(), up: [0, 1, 0] as Point}
  },
})

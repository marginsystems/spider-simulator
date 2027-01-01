import {Vector3} from 'three'
import {sharedPath} from '../line-path.ts'
import {RIDE} from '../spider.ts'
import type {HitPointInfo, MeshBVH} from 'three-mesh-bvh'
import type {Fly} from '../flies.ts'
import type {Strand, Sway} from '../sway.ts'
import type {Point} from './track.ts'

export type Thread = Strand & {sway: Sway}
export interface Snare {
  home: Point
  up: Point
  at: number
  sway: Sway
  alerted?: boolean
  paid?: boolean
}
type Prey = Pick<Fly, 'home' | 'goal' | 'step' | 'alarm'> & Partial<Pick<Fly, 'sat'>>

const UP: Point = [0, 1, 0]

export function createSnares(bvh: MeshBVH, seat: number) {
  const known = new WeakMap<Thread, Snare | null>(),
    point = new Vector3(),
    hit = {point: new Vector3()} as HitPointInfo
  function get(line: Thread | null | undefined, local = false) {
    if (!line) return null
    if (known.has(line)) return known.get(line)!
    let web: Snare | null = null
    if (line.length >= 0.035 && (local || sharedPath(bvh, line, RIDE * 0.001))) {
      const at = line.length / 2
      line.sway.rest(at, point)
      if (point.y >= 0 && point.y < 0.32) {
        point.y += seat
        const clearance = seat * 0.9
        if (!bvh.closestPointToPoint(point, hit, 0, clearance) || hit.distance >= clearance)
          web = {home: point.toArray(), up: UP, at, sway: line.sway}
      }
    }
    known.set(line, web)
    return web
  }
  function follow(web: Snare, fly: Prey) {
    web.sway.at(web.at, fly.home)
    fly.home.y += seat
    fly.sat = -1
    fly.step.set(0, 0, 0)
    fly.goal.set(0, 0, 0)
    fly.alarm = 0
  }
  return {get, follow}
}

export function attached<Web extends {home: Point}>(
  web: Web | null | undefined | false,
  home: readonly number[],
): web is Web {
  return (web && web.home.every((v, i) => Math.abs(v - home[i]) < 0.001)) as boolean
}

export type Snares = ReturnType<typeof createSnares>

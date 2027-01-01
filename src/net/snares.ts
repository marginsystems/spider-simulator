// @ts-nocheck
import {Vector3} from 'three'
import {sharedPath} from '../line-path.ts'
import {RIDE} from '../spider.ts'

const UP = [0, 1, 0]

export function createSnares(bvh, seat) {
  const known = new WeakMap(),
    point = new Vector3(),
    hit = {point: new Vector3()}
  function get(line, local = false) {
    if (!line) return null
    if (known.has(line)) return known.get(line)
    let web = null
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
  function follow(web, fly) {
    web.sway.at(web.at, fly.home)
    fly.home.y += seat
    fly.sat = -1
    fly.step.set(0, 0, 0)
    fly.goal.set(0, 0, 0)
    fly.alarm = 0
  }
  return {get, follow}
}

export function attached(web, home) {
  return web && web.home.every((v, i) => Math.abs(v - home[i]) < 0.001)
}

// A spare fly is drawn to the middle of a new line. The host plans its real
// flight there, the usual race decides who takes it. Older kitchens see the
// same flight and bite. No peer sends a claim for a web bonus.
import {Vector3} from 'three'
import {sharedPath} from '../line-path.js'
import {RIDE} from '../spider.js'

const UP = [0, 1, 0]

export function createSnares(bvh, seat) {
  const known = new WeakMap(), point = new Vector3(), hit = {point: new Vector3()}
  // Each strand is checked at most once. Always use the kitchen BVH, even
  // when the host has followed Pip and is walking on another surface.
  function get(line, local = false) {
    if (!line) return null
    if (known.has(line)) return known.get(line)
    let web = null
    if (line.length >= .035 && (local || sharedPath(bvh, line, RIDE * .001))) {
      const at = line.length / 2
      line.sway.rest(at, point)
      // Too far below the table, or under a surface: no room for a fly.
      if (point.y >= 0 && point.y < .32) {
        point.y += seat
        // The BVH can return a more distant hit from the same leaf.
        const clearance = seat * .9
        if (!bvh.closestPointToPoint(point, hit, 0, clearance) || hit.distance >= clearance)
          web = {home: point.toArray(), up: UP, at, sway: line.sway}
      }
    }
    known.set(line, web)
    return web
  }
  // The flight on the wire ends on the resting line. A rider can pull it
  // several millimetres lower. Keep the fly under the rider's feet.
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

// Endpoints go over the wire in tenths of a millimetre. A new line, even in
// the same life, must not inherit prey from the opposite end of the kitchen.
export function attached(web, home) {
  return web && web.home.every((v, i) => Math.abs(v - home[i]) < .001)
}

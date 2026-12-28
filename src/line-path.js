// A strand and its hanging route share knots. Keep the actual flight as an
// upper bound on the bow needed to get over a raised lip (e.g. the clock).
import * as T from 'three'

const V = T.Vector3, Q = T.Quaternion, {lerp, smootherstep, smoothstep} = T.MathUtils
const turn = new Q(0, 1, 0, 0)
export const REACH = .025

// A centre ray alone can thread a gap the spider cannot. Sweep the sphere
// against the static kitchen once, before the line becomes available.
function clear(bvh, a, b, radius) {
  const segment = new T.Line3(a, b), box = new T.Box3().setFromPoints([a, b]).expandByScalar(radius)
  const ray = new T.Ray(a, segment.delta(new V()).normalize())
  return !bvh.raycastFirst(ray, T.DoubleSide, 0, segment.distance()) && !bvh.shapecast({
    intersectsBounds: bounds => box.intersectsBox(bounds),
    intersectsTriangle: tri => tri.closestPointToSegment(segment) < radius
  })
}

function pose(up, along) {
  const z = along.clone().projectOnPlane(up)
  if (z.lengthSq() < 1e-8) z.set(Math.abs(up.x) < .8 ? 1 : 0, 0, Math.abs(up.x) < .8 ? 0 : 1).projectOnPlane(up)
  z.normalize()
  return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(new V().crossVectors(up, z), up, z))
}

export function weavePath(bvh, flight, normals, radius) {
  const start = flight[0], end = flight.at(-1), span = start.distanceTo(end)
  if (span < .025 || span > .77) return null
  const side = new V(start.z - end.z, 0, end.x - start.x)
  if (side.lengthSq() < 1e-8) side.set(1, 0, 0)
  side.normalize()
  const sizes = [0]
  for (let i = 1; i < flight.length; i++) sizes.push(sizes[i - 1] + flight[i].distanceTo(flight[i - 1]))
  const last = Math.min(47, Math.max(22, Math.ceil(span / .005))), arc = [], fractions = []
  // More knots at the two ends for the roll from feet down to belly up.
  for (let i = 0, j = 1; i <= last; i++) {
    const t = (1 - Math.cos(Math.PI * i / last)) / 2, d = t * sizes.at(-1)
    while (j < sizes.length - 1 && sizes[j] < d) j++
    fractions.push(t)
    arc.push(new V().lerpVectors(flight[j - 1], flight[j], (d - sizes[j - 1]) / Math.max(1e-9, sizes[j] - sizes[j - 1])))
  }
  // Pull in as much slack as the scenery allows, retaining room to roll.
  for (const bow of [0, .25, .5, .75, 1]) {
    const way = fractions.map((t, i) => {
      const at = new V().lerpVectors(start, end, t).lerp(arc[i], bow)
      at.y += .008 * Math.sin(Math.PI * t) * (1 - bow)
      return at
    })
    const poses = [], points = [], blends = [], size = [0], transition = Math.min(.032, span * .27)
    const along = i => new V().subVectors(way[Math.min(last, i + 1)], way[Math.max(0, i - 1)]).normalize()
    const feet = [pose(normals[0], along(0)), pose(normals[1], along(last))]
    for (let i = 0; i <= last; i++) {
      const t = fractions[i], endIndex = t > .5 ? 1 : 0
      const blend = smootherstep(Math.min(t, 1 - t) * span, 0, transition)
      // A fixed lateral axis avoids flipping the body near a vertical drop.
      const z = along(i), down = new V().crossVectors(z, side).normalize()
      const grip = way[i].clone().addScaledVector(normals[endIndex], (.0004 - radius) * (1 - blend)).addScaledVector(down, -.009 * blend)
      points.push(grip); blends.push(blend)
      poses.push(pose(down, z))
      if (i) size.push(size[i - 1] + grip.distanceTo(points[i - 1]))
    }
    if (size[last] > .8) continue
    // Choose a single roll at each end. Otherwise tiny changes in pitch can
    // flip the shorter quaternion arc from one side of a half turn to the other.
    const full = blends.indexOf(1)
    for (let i = 0; i < full; i++) {
      poses[i].slerpQuaternions(feet[0], poses[full], blends[i])
      poses[last - i].slerpQuaternions(feet[1], poses[last - full], blends[last - i])
    }
    // Swing the body around the strand instead of rolling through it.
    for (let i = 0; i <= last; i++) if (blends[i] < 1) {
      const reach = lerp(radius - .0004, .009, blends[i])
      way[i].set(0, reach, 0).applyQuaternion(poses[i]).add(points[i])
    }
    if (way.some((p, i) => i && !clear(bvh, way[i - 1], p, radius - .0002))) continue
    if (points.some((p, i) => i && !clear(bvh, points[i - 1], p, .00008))) continue
    return {points, normals, way, poses, blends, size, length: size[last]}
  }
  return null
}

export function startRide(bvh, player, path, reverse, radius) {
  if (!path?.way) return null
  const {points, way, poses, blends} = path, last = way.length - 1, at = reverse ? last : 0
  const approach = player.pos.distanceTo(way[at])
  if (player.pos.distanceTo(points[at]) > REACH || approach > 1e-6 && !clear(bvh, player.pos, way[at], radius - .0002)) return null
  const facing = poses[at].clone()
  if (reverse) facing.multiply(turn)
  const mount = Math.max(approach / .14, player.orientation.angleTo(facing) / 7)
  // Integrate the travel time per segment. Let gravity help down steep
  // stretches, but allow the same time to turn over at either anchor.
  const times = [0]
  for (let i = 1; i <= last; i++) {
    const length = way[i].distanceTo(way[i - 1])
    const drop = (way[i - 1].y - way[i].y) * (reverse ? -1 : 1) / Math.max(length, 1e-8)
    const speed = lerp(.22, .4, smoothstep(drop, -.4, .65)) * lerp(.22, 1, (blends[i] + blends[i - 1]) / 2)
    times.push(times[i - 1] + Math.hypot(length / speed, poses[i].angleTo(poses[i - 1]) / 9))
  }
  return {path, reverse, times, mount, elapsed: 0, from: player.pos.clone(), initial: player.orientation.clone(), facing,
    grip: points[at].clone(), t: reverse ? 1 : 0, distance: 0, blend: 0}
}

export function advanceRide(player, dt) {
  const k = player.riding, {path, reverse, times} = k
  const {points, way, poses, blends, size, length} = path
  k.elapsed += dt
  if (k.elapsed < k.mount) {
    const t = smoothstep(k.elapsed, 0, k.mount)
    player.pos.lerpVectors(k.from, way[reverse ? way.length - 1 : 0], t)
    player.orientation.slerpQuaternions(k.initial, k.facing, t)
    return false
  }
  const total = times.at(-1), elapsed = Math.min(total, k.elapsed - k.mount), position = reverse ? total - elapsed : elapsed
  let j = 1
  while (j < times.length - 1 && times[j] < position) j++
  const i = j - 1, f = (position - times[i]) / (times[j] - times[i]), distance = lerp(size[i], size[j], f)
  k.distance = reverse ? length - distance : distance
  k.t = distance / length
  k.blend = lerp(blends[i], blends[j], f)
  k.grip.lerpVectors(points[i], points[j], f)
  player.pos.lerpVectors(way[i], way[j], f)
  player.orientation.slerpQuaternions(poses[i], poses[j], f)
  if (reverse) player.orientation.multiply(turn)
  return elapsed >= total
}

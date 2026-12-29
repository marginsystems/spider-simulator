import * as T from 'three'

// CK's Take 001 uses two alternating tripods. One unit is 16.5 mm.
// The solid head and wing tips span 2.184 units, excluding legs and cerci.
export const SCALE = .0165, CENTER = .704
const stride = 1.5
// Last leg joint, stance phase, nominal foot x/z, support vertices on
// the actual skinned tarsus. The end bone alone sits above the curved toe.
const feet = [
  [9, 0, .70, .50, [8018, 7677]],
  [13, .5, -.70, .50, [11134, 10796]],
  [17, .5, 1, -.56, [9056, 9057, 9164, 9163]],
  [29, 0, -1, -.56, [12173, 12174, 12282]],
  [21, .5, -.97, -1.89, [13212, 13583, 13312, 13320]],
  [25, 0, .97, -1.89, [10094, 10202, 10194, 10466]]
]
const V = T.Vector3, Q = T.Quaternion
const axis = new V(), bend = new V(), elbow = new V(), target = new V(), sample = new V()
const from = new V(), to = new V(), q = new Q(), inverse = new Q()
function point(bone, base, direction, origin, end) {
  q.setFromUnitVectors(from.copy(direction).normalize(), to.subVectors(end, origin).normalize()).multiply(base)
  bone.quaternion.copy(q).premultiply(inverse.setFromRotationMatrix(rotation.extractRotation(bone.parent.matrixWorld)).invert())
  bone.updateMatrixWorld(true)
}
const rotation = new T.Matrix4()

export function createGait(model, body, clip, index) {
  const mixer = new T.AnimationMixer(model)
  mixer.clipAction(clip).play()
  const legs = feet.map(([id, offset, x, z, pads]) => {
    const [hip, knee, ankle] = body.skeleton.bones.slice(id - 2, id + 1)
    const a = new V(), b = new V(), c = new V(), d = new V(), pad = new V()
    const ab = new V(), bc = new V(), cd = new V()
    const poses = [hip, knee, ankle].map(bone => ({bone, local: bone.quaternion.clone(), world: new Q()}))
    function reach(t, walk, floor) {
      for (const p of poses) {
        p.local.copy(p.bone.quaternion)
        p.world.setFromRotationMatrix(rotation.extractRotation(p.bone.matrixWorld))
      }
      const phase = (t + offset) % 1
      const lift = phase < .5 ? 0 : .14 * Math.sin(2 * Math.PI * phase) ** 2 * walk
      // In stance, travel backwards exactly as far as the insect went forward.
      target.set(x, lift, z + (Math.abs(phase - .5) - .25) * stride * walk).applyMatrix4(model.matrixWorld)
      a.setFromMatrixPosition(hip.matrixWorld)
      b.setFromMatrixPosition(knee.matrixWorld)
      c.setFromMatrixPosition(ankle.matrixWorld)
      body.getVertexPosition(pads[0], d).applyMatrix4(body.matrixWorld)
      ab.subVectors(b, a); bc.subVectors(c, b); cd.subVectors(d, c)
      // In the source clip a hind knee occasionally dips below all six toes.
      // Rotate only that hip up, preserving the segment length.
      if (b.y < floor + .085 * SCALE) {
        const h = floor + .085 * SCALE - a.y
        b.copy(ab).setY(0).setLength(Math.sqrt(Math.max(0, ab.lengthSq() - h * h))).setY(h).add(a)
        point(hip, poses[0].world, ab, a, b)
      }
      const upper = bc.length(), lower = cd.length()
      for (let pass = 0; pass < 3; pass++) {
        axis.subVectors(target, b)
        const span = T.MathUtils.clamp(axis.length(), Math.abs(upper - lower) + .00001, upper + lower - .00001)
        axis.normalize()
        const along = (upper * upper - lower * lower + span * span) / (2 * span)
        bend.copy(bc); bend.y += .48 * SCALE
        bend.addScaledVector(axis, -bend.dot(axis)).normalize()
        elbow.copy(b).addScaledVector(axis, along).addScaledVector(bend, Math.sqrt(Math.max(0, upper * upper - along * along)))
        point(knee, poses[1].world, bc, b, elbow)
        point(ankle, poses[2].world, cd, elbow, target)
        pad.y = Infinity
        for (const i of pads) {
          body.getVertexPosition(i, sample).applyMatrix4(body.matrixWorld)
          if (sample.y < pad.y) pad.copy(sample)
        }
        const diff = floor + lift * SCALE - pad.y
        if (Math.abs(diff) < .00001) break
        target.y += diff
      }
    }
    return {poses, pad, reach}
  })
  let t = index * .37, walk = 0
  function update(dt, speed, floor) {
    // Restore the authored pose before mixing, even when the mixer skips a
    // stationary track. This keeps IK corrections from accumulating.
    for (const {poses} of legs) for (const p of poses) p.bone.quaternion.copy(p.local)
    walk = T.MathUtils.damp(walk, Math.min(Math.abs(speed) / .025, 1), 35, dt)
    t = (t + dt * Math.abs(speed) / (stride * SCALE)) % 1
    mixer.setTime(t * clip.duration)
    model.parent.updateMatrixWorld(true)
    for (const leg of legs) leg.reach(t, walk, floor)
  }
  return {legs, update, dispose() { mixer.stopAllAction(); mixer.uncacheRoot(model) }}
}

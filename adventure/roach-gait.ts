import * as T from 'three'
import type {RoachActor} from './raiders.ts'

export const SCALE = 0.0165,
  CENTER = 0.704
const stride = 1.5,
  turnRadius = 1.6
type FootRow = [lastLegJoint: number, stancePhase: number, x: number, z: number, supportVertices: number[]]
export type Gaiting = Pick<RoachActor, 'yaw' | 'phase' | 'progress'> & {flash?: number}

const feet: FootRow[] = [
  [9, 0, 0.7, 0.5, [8018, 7677]],
  [13, 0.5, -0.7, 0.5, [11134, 10796]],
  [17, 0.5, 1, -0.56, [9056, 9057, 9164, 9163]],
  [29, 0, -1, -0.56, [12173, 12174, 12282]],
  [21, 0.5, -0.97, -1.89, [13212, 13583, 13312, 13320]],
  [25, 0, 0.97, -1.89, [10094, 10202, 10194, 10466]],
]
const V = T.Vector3,
  Q = T.Quaternion
const axis = new V(),
  bend = new V(),
  elbow = new V(),
  target = new V(),
  sample = new V()
const from = new V(),
  to = new V(),
  q = new Q(),
  inverse = new Q()
function point(bone: T.Bone, base: T.Quaternion, direction: T.Vector3, origin: T.Vector3, end: T.Vector3) {
  q.setFromUnitVectors(from.copy(direction).normalize(), to.subVectors(end, origin).normalize()).multiply(base)
  bone.quaternion
    .copy(q)
    .premultiply(inverse.setFromRotationMatrix(rotation.extractRotation(bone.parent!.matrixWorld)).invert())
  bone.updateMatrixWorld(true)
}
const rotation = new T.Matrix4()

export function createGait(model: T.Object3D, body: T.SkinnedMesh, clip: T.AnimationClip, index: number) {
  const mixer = new T.AnimationMixer(model)
  mixer.clipAction(clip).play()
  const [, hip, head] = body.skeleton.bones
  const rest = hip.quaternion.clone(),
    center = hip.position.clone(),
    aim = head.quaternion.clone()
  const turn = new T.Euler(),
    delta = new Q()
  let time = index * 1.7
  function react(dt: number, {phase, progress, flash = 0}: Gaiting) {
    time += dt
    const {smoothstep} = T.MathUtils
    const brace =
      phase === 'windup' ? smoothstep(progress, 0, 0.88) : phase === 'charge' ? 1 - smoothstep(progress, 0, 0.24) : 0
    const thrust = phase === 'charge' ? Math.sin(Math.PI * smoothstep(progress, 0, 0.54)) : 0
    const snap = flash * Math.cos((1 - flash) * 8) * (index ? -1 : 1)
    const shake = phase === 'dazed' ? Math.sin(21 * progress) * (1 - progress) : 0
    const scan = (0.09 * Math.sin(7 * time) + 0.045 * Math.sin(13 * time)) * (1 - brace) * (1 - walk)
    hip.position.y += 0.071 * thrust - 0.037 * brace - 0.03 * flash
    hip.position.z += 0.084 * thrust - 0.1 * brace - 0.068 * flash
    hip.quaternion.premultiply(delta.setFromEuler(turn.set(-0.04 * thrust, 0.1 * snap, 0.14 * snap)))
    head.quaternion.premultiply(
      delta.setFromEuler(
        turn.set(0, scan - 0.21 * snap + 0.14 * shake, -0.12 * brace - 0.056 * thrust - 0.095 * flash),
      ),
    )
  }
  const legs = feet.map(([id, offset, x, z, pads]) => {
    const [hip, knee, ankle] = body.skeleton.bones.slice(id - 2, id + 1)
    const a = new V(),
      b = new V(),
      c = new V(),
      d = new V(),
      pad = new V()
    const ab = new V(),
      bc = new V(),
      cd = new V()
    const poses = [hip, knee, ankle].map(bone => ({bone, local: bone.quaternion.clone(), world: new Q()}))
    function reach(t: number, walk: number, floor: number) {
      for (const p of poses) {
        p.local.copy(p.bone.quaternion)
        p.world.setFromRotationMatrix(rotation.extractRotation(p.bone.matrixWorld))
      }
      const phase = (t + offset) % 1
      const lift = phase < 0.5 ? 0 : 0.14 * Math.sin(2 * Math.PI * phase) ** 2 * walk
      const travel = (Math.abs(phase - 0.5) - 0.25) * stride * walk
      const arc = (travel * pivot) / turnRadius,
        cYaw = Math.cos(arc),
        sYaw = Math.sin(arc)
      target
        .set(cYaw * x + sYaw * (z + CENTER), lift, cYaw * (z + CENTER) - sYaw * x - CENTER + travel * forward)
        .applyMatrix4(model.matrixWorld)
      a.setFromMatrixPosition(hip.matrixWorld)
      b.setFromMatrixPosition(knee.matrixWorld)
      c.setFromMatrixPosition(ankle.matrixWorld)
      body.getVertexPosition(pads[0], d).applyMatrix4(body.matrixWorld)
      ab.subVectors(b, a)
      bc.subVectors(c, b)
      cd.subVectors(d, c)
      if (b.y < floor + 0.085 * SCALE) {
        const h = floor + 0.085 * SCALE - a.y
        b.copy(ab)
          .setY(0)
          .setLength(Math.sqrt(Math.max(0, ab.lengthSq() - h * h)))
          .setY(h)
          .add(a)
        point(hip, poses[0].world, ab, a, b)
      }
      const upper = bc.length(),
        lower = cd.length()
      for (let pass = 0; pass < 3; pass++) {
        axis.subVectors(target, b)
        const span = T.MathUtils.clamp(axis.length(), Math.abs(upper - lower) + 0.00001, upper + lower - 0.00001)
        axis.normalize()
        const along = (upper * upper - lower * lower + span * span) / (2 * span)
        bend.copy(bc)
        bend.y += 0.48 * SCALE
        bend.addScaledVector(axis, -bend.dot(axis)).normalize()
        elbow
          .copy(b)
          .addScaledVector(axis, along)
          .addScaledVector(bend, Math.sqrt(Math.max(0, upper * upper - along * along)))
        point(knee, poses[1].world, bc, b, elbow)
        point(ankle, poses[2].world, cd, elbow, target)
        pad.y = Infinity
        for (const i of pads) {
          body.getVertexPosition(i, sample).applyMatrix4(body.matrixWorld)
          if (sample.y < pad.y) pad.copy(sample)
        }
        const diff = floor + lift * SCALE - pad.y
        if (Math.abs(diff) < 0.00001) break
        target.y += diff
      }
    }
    return {poses, pad, reach}
  })
  let t = index * 0.37,
    walk = 0,
    pivot = 0,
    forward = 1,
    yaw: number | undefined
  function update(dt: number, speed: number, floor: number, actor?: Gaiting) {
    for (const {poses} of legs) for (const p of poses) p.bone.quaternion.copy(p.local)
    hip.position.copy(center)
    hip.quaternion.copy(rest)
    head.quaternion.copy(aim)
    const angle = yaw == null || !actor ? 0 : actor.yaw - yaw
    yaw = actor?.yaw
    const limit = actor?.phase === 'flee' ? 23 : actor?.phase === 'windup' ? 16 : 13
    const spin =
      dt > 0
        ? T.MathUtils.clamp(Math.atan2(Math.sin(angle), Math.cos(angle)) / dt, -limit, limit) * turnRadius * SCALE
        : 0
    const pace = Math.abs(speed) + Math.abs(spin)
    if (pace > 0) {
      pivot = T.MathUtils.damp(pivot, spin / pace, 55, dt)
      const reverse = actor?.phase === 'windup' || actor?.phase === 'dazed'
      forward = (reverse ? -1 : 1) * (1 - Math.abs(pivot))
    }
    walk = T.MathUtils.damp(walk, Math.min(pace / 0.025, 1), 35, dt)
    t = (t + (dt * pace) / (stride * SCALE)) % 1
    mixer.setTime(t * clip.duration)
    center.copy(hip.position)
    aim.copy(head.quaternion)
    if (actor) react(dt, actor)
    model.parent!.updateMatrixWorld(true)
    for (const leg of legs) leg.reach(t, walk, floor)
  }
  function reset() {
    yaw = undefined
    t = index * 0.37
    walk = pivot = 0
    forward = 1
  }
  return {
    legs,
    update,
    reset,
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(model)
    },
  }
}

export type Gait = ReturnType<typeof createGait>

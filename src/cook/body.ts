import * as T from 'three'
import {FLOOR, GRIP, ease} from './plan.ts'
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js'
import type {Foot, Place} from './plan.ts'

export type CookFile = Pick<GLTF, 'scene' | 'animations'>
export interface Placed {
  at: T.Vector3
  turn: T.Quaternion
}
interface Rest extends Placed {
  world: T.Quaternion
}
type Joint = T.Object3D & {isBone?: true}
interface Reel {
  evaluate(time: number): Float32Array
}
type Reeled = T.KeyframeTrack & {createInterpolant(result: Float32Array): Reel}
interface Track {
  bone: T.Object3D
  what: string
  play: Reel
}
interface Clip {
  length: number
  tracks: Track[]
  middle?: T.Vector3
}
type ClipName = 'hold' | 'sip' | 'fist'
type Limb = 'Clavicle' | 'UpperArm' | 'Forearm' | 'Hand' | 'Thigh' | 'Calf' | 'Foot' | 'Toe0'
type Half = Record<Limb, T.Object3D>
type Hinge = 'armL' | 'armR' | 'legL' | 'legR'
interface Breakfast {
  hold: number
  sip: number
  sipping: number
  body: Place
  carried: Placed
  rise: number
}
interface Reach {
  prop: Placed
  rise: number
  feet: Foot[]
  dip: number
  up: number
  watch: T.Vector3
  heed: number
  startle: number
  blink: number
  sipping: number
  smile?: number
  effort?: number
  doubt?: number
}
interface Say {
  miss: number
  left: number
  lean: number
  wrist: number
  twist: number
  foot: [left: number, right: number]
  gap?: number
  flex?: number
  off?: number
  turn?: number
  strain?: number
}

const V = T.Vector3,
  Q = T.Quaternion,
  {clamp} = T.MathUtils,
  UP = new V(0, 1, 0)
const UPPER = 0.286,
  FORE = 0.271,
  THIGH = 0.399,
  CALF = 0.397,
  EASY = 0.475,
  LONG = 0.545,
  LEAN = 1.02,
  TWIST = 0.55
const a = new V(),
  b = new V(),
  c = new V(),
  d = new V(),
  e = new V(),
  x = new V(),
  y = new V(),
  z = new V(),
  q = new Q(),
  r = new Q(),
  m = new T.Matrix4(),
  one = new V(1, 1, 1)

export function createBody(gltf: CookFile, {roll = -0.55}: {roll?: number} = {}) {
  const root = gltf.scene.getObjectByName('cook')!,
    bones: Record<string, T.Object3D> = {},
    clips = {} as Record<ClipName, Clip>
  root.traverse((o: Joint) => {
    if (o.isBone || /^grip/.test(o.name)) bones[o.name] = o
  })
  const order: T.Object3D[] = []
  root.traverse((o: Joint) => {
    if (o.isBone) order.push(o)
  })
  root.position.set(0, 0, 0)
  root.quaternion.identity()
  root.updateMatrixWorld(true)
  const rest = new Map<string, Rest>(
    order.map(o => [
      o.name,
      {at: o.position.clone(), turn: o.quaternion.clone(), world: o.getWorldQuaternion(new Q())},
    ]),
  )
  for (const clip of gltf.animations) {
    const tracks = (clip.tracks as Reeled[])
      .map(t => {
        const [name, what] = t.name.split('.'),
          bone = bones[name]
        return {bone, what, play: t.createInterpolant(new Float32Array(t.getValueSize()))}
      })
      .filter(t => t.bone)
    clips[clip.name as ClipName] = {length: clip.duration, tracks}
  }
  for (const n of ['hold', 'sip'] as const) {
    const s = clips[n],
      hips = s.tracks.find(t => t.what === 'position')!,
      sum = new V()
    for (let i = 0; i < 40; i++) sum.add(a.fromArray(hips.play.evaluate((s.length * i) / 40)))
    s.middle = sum.divideScalar(40)
  }
  const L = {} as Half,
    R = {} as Half
  for (const [side, o] of [
    ['L', L],
    ['R', R],
  ] as const)
    for (const n of ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0'] as const)
      o[n] = bones[side + '_' + n]
  const {Pelvis, Spine, Spine1, Spine2, Neck, Head} = bones
  const at = (o: T.Object3D, v: T.Vector3) => v.setFromMatrixPosition(o.matrixWorld),
    turned = (o: T.Object3D, w: T.Quaternion) => w.setFromRotationMatrix(o.matrixWorld)
  const fresh = (...list: T.Object3D[]) => {
    for (const o of list) {
      o.updateMatrix()
      o.matrixWorld.multiplyMatrices(o.parent!.matrixWorld, o.matrix)
    }
  }
  const stand = (o: T.Object3D, w: T.Quaternion) => {
    o.quaternion.copy(turned(o.parent!, r).invert().multiply(w))
    fresh(o)
  }

  const grip = new T.Matrix4()
  {
    fresh(bones.grip, bones.gripAhead, bones.gripBack)
    const p = at(bones.grip, new V()),
      ahead = at(bones.gripAhead, new V()).sub(p).normalize(),
      back = at(bones.gripBack, new V()).sub(p)
    back.addScaledVector(ahead, -back.dot(ahead)).normalize()
    grip.makeBasis(back, y.crossVectors(ahead, back).negate(), z.copy(ahead).negate()).setPosition(p)
    grip.premultiply(m.copy(R.Hand.matrixWorld).invert())
  }
  const ungrip = grip.clone().invert()
  for (const t of clips.fist.tracks) t.bone.quaternion.fromArray(t.play.evaluate(0))
  const fist = new Set(clips.fist.tracks.map(t => t.bone))
  for (const n of ['hold', 'sip'] as const) clips[n].tracks = clips[n].tracks.filter(t => !fist.has(t.bone))

  const hinge = {} as Record<Hinge, number>
  function limb(
    A: T.Object3D,
    B: T.Object3D,
    C: T.Object3D,
    l1: number,
    l2: number,
    goal: T.Vector3,
    pole: T.Vector3,
    sign: number,
  ) {
    at(A, a)
    d.subVectors(goal, a)
    const far = d.length(),
      n = clamp(far, Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.0005)
    d.divideScalar(far || 1)
    e.copy(pole).addScaledVector(d, -pole.dot(d)).normalize()
    const k = (l1 * l1 + n * n - l2 * l2) / (2 * l1 * n),
      s = Math.sqrt(Math.max(0, 1 - k * k))
    b.copy(d).multiplyScalar(k).addScaledVector(e, s)
    z.crossVectors(b, d).normalize().multiplyScalar(sign)
    stand(A, q.setFromRotationMatrix(m.makeBasis(b, y.crossVectors(z, b), z)))
    fresh(B)
    at(B, c)
    c.subVectors(x.copy(a).addScaledVector(d, n), c).normalize()
    stand(B, q.setFromRotationMatrix(m.makeBasis(c, y.crossVectors(z, c), z)))
    fresh(C)
    return Math.max(0, far - n)
  }
  play('hold', 0, 1)
  fresh(...order)
  for (const [n, A, B, C] of [
    ['armL', L.UpperArm, L.Forearm, L.Hand],
    ['armR', R.UpperArm, R.Forearm, R.Hand],
    ['legL', L.Thigh, L.Calf, L.Foot],
    ['legR', R.Thigh, R.Calf, R.Foot],
  ] as const) {
    at(A, a)
    at(B, b)
    at(C, c)
    d.subVectors(c, a)
    e.subVectors(b, a)
    z.crossVectors(e, d).normalize()
    hinge[n] = Math.sign(z.dot(x.set(0, 0, 1).applyQuaternion(turned(A, q)))) || 1
  }
  function play(name: ClipName, t: number, weight: number) {
    const s = clips[name]
    for (const k of s.tracks) {
      const v = k.play.evaluate(clamp(t, 0, s.length))
      if (k.what === 'quaternion') {
        q.fromArray(v)
        if (weight >= 1) k.bone.quaternion.copy(q)
        else k.bone.quaternion.slerp(q, weight)
      } else {
        a.fromArray(v)
          .sub(s.middle!)
          .add(b.set(0, s.middle!.y, 0))
        if (weight >= 1) k.bone.position.copy(a)
        else k.bone.position.lerp(a, weight)
      }
    }
  }
  const faceAxis = new V(0, 0, 1).applyQuaternion(rest.get('Head')!.world.clone().invert()),
    crown = new V(0, 1, 0).applyQuaternion(rest.get('Head')!.world.clone().invert())
  const eyeAxis = {
    L: new V(0, 0, 1).applyQuaternion(rest.get('LEye')!.world.clone().invert()),
    R: new V(0, 0, 1).applyQuaternion(rest.get('REye')!.world.clone().invert()),
  }
  const mug = new V(),
    mugTurn = new Q(),
    shoulderL = new V(),
    lean = new Q(),
    part = new Q(),
    whole = new Q(),
    hand = new V(),
    handTurn = new Q(),
    pelvis = new V(),
    hips = new Q(),
    backs = [Spine, Spine1, Spine2],
    was = backs.map(() => new Q()),
    pole = new V(),
    look = new V(),
    neutral = new Q(),
    wrist = new V(),
    rod = new T.Matrix4(),
    idleRod = new T.Matrix4(),
    size = new V()
  const nudge = (n: string, right: number, up: number, forward: number) => {
    const o = bones[n]
    if (!o) return
    const k = rest.get(n)!
    undo.copy(rest.get(o.parent!.name)?.world ?? neutral.identity()).invert()
    o.position.copy(k.at).add(b.set(-right, up, forward).applyQuaternion(undo))
  }
  const keepL = new T.Matrix4(),
    keepR = new T.Matrix4()
  let heading = 0
  const say: Say = {miss: 0, left: 0, lean: 0, wrist: 0, twist: 0, foot: [0, 0]}

  const ROLL = new T.Matrix4().makeRotationZ(roll)
  const carriedAt = new V(-0.285, 1.13, 0.215),
    carriedTurn = new Q()
      .setFromEuler(new T.Euler(1.16, 0, 0.14, 'YXZ'))
      .multiply(q.setFromAxisAngle(z.set(0, 0, 1), -roll))

  function pose({hold, sip, sipping, body, carried, rise}: Breakfast) {
    heading = body.yaw
    root.position.set(body.x, FLOOR, body.z)
    root.quaternion.setFromAxisAngle(UP, Math.PI + body.yaw)
    root.updateMatrix()
    root.matrixWorld.copy(root.matrix)
    for (const [n, k] of rest) if (!fist.has(bones[n])) bones[n].quaternion.copy(k.turn)
    L.Clavicle.position.copy(rest.get('L_Clavicle')!.at)
    R.Clavicle.position.copy(rest.get('R_Clavicle')!.at)
    play('hold', hold, 1)
    if (sipping > 0) play('sip', sip, sipping)
    fresh(...order)
    at(L.Hand, mug)
    turned(L.Hand, mugTurn)
    at(L.UpperArm, shoulderL)
    at(Pelvis, pelvis)
    turned(Pelvis, hips)
    backs.forEach((o, i) => was[i].copy(o.quaternion))
    at(Spine2, a)
    root.worldToLocal(a)
    carried.at
      .copy(carriedAt)
      .add(b.set(a.x, 0, a.z).multiplyScalar(0.8))
      .applyMatrix4(root.matrixWorld)
    carried.turn.copy(root.quaternion).multiply(FACING).multiply(carriedTurn)
    carried.at.sub(b.set(0, 0.002 + rise, GRIP).applyQuaternion(carried.turn))
  }
  const FACING = new Q().setFromAxisAngle(UP, Math.PI)
  function bow(turn: T.Quaternion, dip: number) {
    const angle = 2 * Math.acos(Math.min(1, Math.abs(turn.w)))
    part.identity().slerp(turn, 0.46)
    Pelvis.position.copy(root.worldToLocal(a.copy(pelvis).add(b.set(0, -dip - 0.05 * ease(angle, 0.3, 1), 0))))
    fresh(Pelvis)
    stand(Pelvis, q.copy(part).multiply(hips))
    part.identity().slerp(turn, 0.18)
    backs.forEach((o, i) => {
      o.quaternion.copy(was[i])
      fresh(o)
      turned(o, whole).premultiply(part)
      stand(o, whole)
    })
    fresh(Neck, R.Clavicle, R.UpperArm)
  }
  function solve({
    prop,
    rise,
    feet,
    dip,
    up,
    watch,
    heed,
    startle,
    blink,
    sipping,
    smile = 0,
    effort = 0,
    doubt = 0,
  }: Reach) {
    rod.compose(prop.at, prop.turn, one)
    m.makeTranslation(0, 0.002 + rise, GRIP)
    rod.multiply(m).multiply(ROLL).multiply(ungrip)
    rod.decompose(hand, handTurn, size)
    lean.identity()
    for (let i = 0; i < 7; i++) {
      bow(lean, dip)
      at(R.UpperArm, a)
      d.subVectors(hand, a)
      const far = d.length(),
        more = far - EASY
      if (more <= 0.002 || i === 6) break
      at(Spine, b)
      e.subVectors(a, b)
      x.crossVectors(e, d)
      const lever = x.length() / far
      if (lever < 0.06) break
      q.setFromAxisAngle(x.normalize(), Math.min(0.5, more / lever))
      lean.premultiply(q)
      const angle = 2 * Math.acos(Math.min(1, Math.abs(lean.w)))
      if (angle > LEAN) lean.slerp(neutral.identity(), 1 - LEAN / angle)
    }
    say.lean = 2 * Math.acos(Math.min(1, Math.abs(lean.w)))
    at(R.UpperArm, a)
    d.subVectors(hand, a)
    const want = ease(d.length(), EASY - 0.06, LONG)
    if (want > 0) {
      at(R.Clavicle, b)
      e.subVectors(a, b).normalize()
      q.setFromUnitVectors(e, d.normalize())
      part.identity().slerp(q, 0.3 * want)
      stand(R.Clavicle, whole.copy(part).multiply(turned(R.Clavicle, q)))
      fresh(R.UpperArm)
    }
    const s = Math.sin(heading),
      k = Math.cos(heading)
    elbow(s, k)
    say.miss = limb(R.UpperArm, R.Forearm, R.Hand, UPPER, FORE, hand, pole, hinge.armR)
    share(R.Forearm, R.Hand, handTurn)
    say.gap = at(R.Hand, a).distanceTo(hand)
    fresh(L.Clavicle, L.UpperArm)
    at(L.UpperArm, a)
    b.subVectors(a, shoulderL)
    mug.add(b.multiplyScalar(1 - sipping))
    mug.y += up * 0.03
    pole.set(-0.75 * k + 0.4 * s, -0.7, 0.75 * s + 0.4 * k)
    say.left = limb(L.UpperArm, L.Forearm, L.Hand, UPPER, FORE, mug, pole, hinge.armL)
    share(L.Forearm, L.Hand, mugTurn)
    for (const o of order) if (fingers.has(o)) fresh(o)
    face(watch, heed, startle, blink, smile * (1 - sipping), effort, doubt)
    feet.forEach((f, i) => leg(i ? R : L, i ? 'legR' : 'legL', f, i))
    return say.gap
  }
  const side = new V(),
    over = new V(),
    way = new V(),
    knee = new V(),
    undo = new Q(),
    DEG = Math.PI / 180,
    own = 2 * Math.atan2(rest.get('R_Hand')!.turn.x, rest.get('R_Hand')!.turn.w)
  let swing: number | null = null
  function strain(angle: number, l: number, h: number, s: number, k: number, tell?: boolean) {
    knee
      .copy(way)
      .multiplyScalar(l)
      .addScaledVector(over, Math.cos(angle) * h)
      .addScaledVector(side, Math.sin(angle) * h)
      .add(a)
    x.subVectors(hand, knee).normalize()
    z.crossVectors(c.subVectors(knee, a).normalize(), way).normalize().multiplyScalar(hinge.armR)
    part
      .setFromRotationMatrix(m.makeBasis(x, y.crossVectors(z, x), z))
      .invert()
      .multiply(handTurn)
    let t = 2 * Math.atan2(part.x, part.w) - own
    t = (t - Math.round(t / (2 * Math.PI)) * 2 * Math.PI) / DEG
    b.copy(x).applyQuaternion(undo)
    const flex = Math.atan2(-b.y, b.x) / DEG,
      off = Math.asin(clamp(b.z, -1, 1)) / DEG - 8,
      out = (knee.x - a.x) * k - (knee.z - a.z) * s
    if (tell) {
      say.flex = flex
      say.off = off + 8
      say.turn = t
    }
    const low = Math.max(0, 0.07 - knee.y) * (knee.z < 0.52 ? 1 : 0)
    return (
      Math.min(9, (flex / 62) ** 2) +
      (off / (off > 0 ? 30 : 20)) ** 2 +
      (Math.max(0, knee.y - a.y - 0.02) / 0.22) ** 2 +
      (Math.max(0, -0.05 - out) / 0.08) ** 2 +
      (Math.max(0, out - 0.2) / 0.16) ** 2 +
      (low / 0.02) ** 2 +
      (Math.max(0, Math.abs(t) - 60) / 35) ** 2
    )
  }
  function elbow(s: number, k: number) {
    at(R.UpperArm, a)
    way.subVectors(hand, a)
    const n = clamp(way.length(), 0.1, UPPER + FORE - 0.001)
    way.normalize()
    const l = (UPPER * UPPER + n * n - FORE * FORE) / (2 * n),
      h = Math.sqrt(Math.max(0, UPPER * UPPER - l * l))
    over.copy(UP).addScaledVector(way, -way.y)
    if (over.lengthSq() < 1e-3) over.set(s, 0, k)
    over.normalize()
    side.crossVectors(way, over)
    undo.copy(handTurn).invert()
    let best = swing!,
      least = Infinity
    const from = swing === null ? 0 : swing - 0.36,
      count = swing === null ? 48 : 12,
      by = swing === null ? Math.PI / 24 : 0.06
    for (let i = 0; i <= count; i++) {
      const v = strain(from + i * by, l, h, s, k)
      if (v < least) {
        least = v
        best = from + i * by
      }
    }
    for (let w = by / 2; w > 0.002; w /= 2)
      for (const g of [-w, w]) {
        const v = strain(best + g, l, h, s, k)
        if (v < least) {
          least = v
          best += g
        }
      }
    swing = best
    strain(best, l, h, s, k, true)
    pole.copy(over).multiplyScalar(Math.cos(best)).addScaledVector(side, Math.sin(best))
    say.strain = least
  }
  const fingers = new Set(order.filter(o => /Finger/.test(o.name)))
  function share(F: T.Object3D, H: T.Object3D, want: T.Quaternion) {
    turned(F, q)
    part.copy(q).invert().multiply(want)
    const k = Math.sign(part.w) || 1,
      twist = 2 * Math.atan2(part.x * k, part.w * k),
      base = rest.get(H.name)!.turn,
      own = 2 * Math.atan2(base.x, base.w)
    let t = twist - own
    t -= Math.round(t / (2 * Math.PI)) * 2 * Math.PI
    stand(F, whole.copy(q).multiply(part.setFromAxisAngle(x.set(1, 0, 0), t * TWIST)))
    fresh(H)
    stand(H, want)
    if (H === R.Hand) {
      say.twist = t
      say.wrist = x
        .set(1, 0, 0)
        .applyQuaternion(want)
        .angleTo(y.set(1, 0, 0).applyQuaternion(turned(F, q)))
    }
  }
  function face(
    watch: T.Vector3,
    heed: number,
    startle: number,
    blink: number,
    smile: number,
    effort: number,
    doubt: number,
  ) {
    fresh(Neck, Head)
    at(Head, a)
    turned(Head, whole)
    look.subVectors(watch, a).normalize()
    turned(Spine2, q).multiply(part.copy(rest.get('Spine2')!.world).invert())
    b.set(0, 0, 1).applyQuaternion(q)
    const off = look.angleTo(b)
    if (off > 1.25) look.lerp(b, 1 - 1.25 / off).normalize()
    c.copy(UP).addScaledVector(look, -look.y).normalize()
    x.crossVectors(c, look)
    q.setFromRotationMatrix(m.makeBasis(x, c, look)).multiply(FROMFACE)
    const goal = part.copy(whole).slerp(q, heed * 0.86)
    q.copy(goal)
    turned(Neck, neutral)
    whole.invert()
    const n = goal.multiply(whole)
    keepL.copy(L.Clavicle.matrixWorld)
    keepR.copy(R.Clavicle.matrixWorld)
    stand(Neck, lean.identity().slerp(n, 0.42).multiply(neutral))
    fresh(Head)
    stand(Head, q)
    for (const [o, kept] of [
      [L.Clavicle, keepL],
      [R.Clavicle, keepR],
    ] as const) {
      m.copy(Neck.matrixWorld).invert().multiply(kept).decompose(o.position, o.quaternion, size)
      fresh(o)
    }
    for (const s of ['L', 'R'] as const) {
      const o = bones[s + 'Eye']
      if (!o) continue
      o.quaternion.copy(rest.get(o.name)!.turn)
      fresh(o)
      at(o, a)
      turned(o, whole)
      b.copy(eyeAxis[s]).applyQuaternion(whole)
      c.subVectors(watch, a).normalize()
      const w = b.angleTo(c)
      q.setFromUnitVectors(b, c)
      stand(
        o,
        neutral
          .identity()
          .slerp(q, heed * Math.min(1, 0.5 / Math.max(w, 0.01)))
          .multiply(whole),
      )
      const lid = bones[s + 'EyeBlinkTop'],
        low = bones[s + 'EyeBlinkBottom'],
        r0 = rest.get(lid.name)!.at
      lid.position.copy(r0).x += -0.0095 * blink + 0.0018 * startle
      low.position.copy(rest.get(low.name)!.at).x += 0.0015 * blink
      for (const n of ['InnerEyebrow', 'OuterEyebrow']) {
        const w = bones[s + n]
        w.position.copy(rest.get(w.name)!.at).x +=
          0.0065 * startle + (s === 'R' ? 0.0055 : n === 'InnerEyebrow' ? -0.0012 : 0) * doubt
      }
    }
    bones.MMiddleEyebrow.position.copy(rest.get('MMiddleEyebrow')!.at).x += 0.005 * startle
    bones.MJaw.quaternion
      .copy(rest.get('MJaw')!.turn)
      .multiply(q.setFromAxisAngle(z.set(0, 0, 1), -0.05 * startle * (1 - effort)))
    for (const [n, side] of [
      ['RMouthCorner', 1],
      ['LMouthCorner', -1],
    ] as const)
      nudge(
        n,
        side * (0.0032 * smile - 0.0026 * startle + 0.0022 * effort),
        0.003 * smile - 0.0004 * effort,
        -0.001 * smile + 0.0012 * startle,
      )
    for (const [n, side] of [
      ['RCheek', 1],
      ['LCheek', -1],
    ] as const)
      nudge(n, side * 0.0008 * smile, 0.0022 * smile + 0.001 * effort, 0.0008 * smile)
    nudge('MUpperLip', 0, 0.0008 * startle - 0.001 * effort, 0.0008 * startle)
  }
  const FROMFACE = new Q().setFromRotationMatrix(m.makeBasis(x.crossVectors(crown, faceAxis), crown, faceAxis)).invert()
  function leg(S: Half, name: Hinge, f: Foot, i: number) {
    fresh(S.Thigh, S.Calf, S.Foot)
    const base = rest.get(S.Foot.name)!.world
    whole.setFromAxisAngle(UP, Math.PI + f.yaw)
    let pitch = f.k < 1 ? Math.sin(Math.PI * Math.min(1, f.k * 1.6)) * 0.28 * Math.min(1, f.long * 3) : 0
    at(S.Thigh, a)
    wrist.set(f.x, FLOOR + 0.102 + f.lift, f.z)
    for (let k = 0; k < 4; k++) {
      const more = a.distanceTo(toe(wrist, f, pitch)) - (THIGH + CALF - 0.004)
      if (more <= 0 || pitch > 0.75) break
      pitch = Math.min(0.75, pitch + more * 5 + 0.01)
    }
    toe(wrist, f, pitch)
    x.set(1, 0, 0).applyQuaternion(whole)
    part.setFromAxisAngle(x, pitch)
    pole
      .set(0, 0, 1)
      .applyQuaternion(whole)
      .addScaledVector(b.set(1, 0, 0).applyQuaternion(whole), i ? -0.12 : 0.12)
    say.foot[i] = limb(S.Thigh, S.Calf, S.Foot, THIGH, CALF, wrist, pole, hinge[name])
    stand(S.Foot, q.copy(part).multiply(whole).multiply(base))
    S.Toe0.quaternion.copy(rest.get(S.Toe0.name)!.turn)
    fresh(S.Toe0)
    if (pitch > 0) stand(S.Toe0, q.copy(whole).multiply(rest.get(S.Toe0.name)!.world))
  }
  const BALL = 0.135
  function toe(out: T.Vector3, f: Foot, pitch: number) {
    const s = Math.sin(pitch),
      k = Math.cos(pitch),
      back = BALL - BALL * k,
      fx = -Math.sin(f.yaw),
      fz = -Math.cos(f.yaw),
      high = 0.102
    return out.set(f.x + fx * (back + high * s), FLOOR + f.lift + high * k + BALL * s, f.z + fz * (back + high * s))
  }
  function held(out: Placed, rise: number) {
    fresh(R.Hand)
    rod
      .multiplyMatrices(R.Hand.matrixWorld, grip)
      .multiply(m.copy(ROLL).invert())
      .multiply(m.makeTranslation(0, -0.002 - rise, -GRIP))
      .decompose(out.at, out.turn, size)
  }
  return {
    root,
    bones,
    clips,
    pose,
    solve,
    held,
    say,
    grip,
    jump() {
      swing = null
    },
    at: (n: string, v: T.Vector3) => at(bones[n], v),
  }
}

export type Body = ReturnType<typeof createBody>

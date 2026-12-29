// The cook's skeleton. A recorded performance comes first; then the back leans until the hand can reach, the arm and the legs are
// solved for where hand and feet have to be, and the head turns to whatever has their attention.
import * as T from 'three'
import {FLOOR, GRIP, ease} from './plan.js'
const V = T.Vector3, Q = T.Quaternion, {clamp} = T.MathUtils, UP = new V(0, 1, 0)
const UPPER = .286, FORE = .271, THIGH = .399, CALF = .397, EASY = .475, LONG = .545, LEAN = 1.02, TWIST = .55
const a = new V(), b = new V(), c = new V(), d = new V(), e = new V(), x = new V(), y = new V(), z = new V(), q = new Q(), r = new Q(), m = new T.Matrix4(), one = new V(1, 1, 1)

export function createBody(gltf, {roll = -.55} = {}) {
  const root = gltf.scene.getObjectByName('cook'), bones = {}, clips = {}
  root.traverse(o => { if (o.isBone || /^grip/.test(o.name)) bones[o.name] = o })
  const order = []; root.traverse(o => { if (o.isBone) order.push(o) })
  root.position.set(0, 0, 0); root.quaternion.identity(); root.updateMatrixWorld(true)
  const rest = new Map(order.map(o => [o.name, {at: o.position.clone(), turn: o.quaternion.clone(), world: o.getWorldQuaternion(new Q())}]))
  for (const clip of gltf.animations) {
    const tracks = clip.tracks.map(t => { const [name, what] = t.name.split('.'), bone = bones[name]; return {bone, what, play: t.createInterpolant(new Float32Array(t.getValueSize()))} }).filter(t => t.bone)
    clips[clip.name] = {length: clip.duration, tracks}
  }
  // The recordings wander. Only the sway round their middle is kept, the feet decide where the cook stands.
  for (const n of ['hold', 'sip']) { const s = clips[n], hips = s.tracks.find(t => t.what === 'position'), sum = new V(); for (let i = 0; i < 40; i++) sum.add(a.fromArray(hips.play.evaluate(s.length * i / 40))); s.middle = sum.divideScalar(40) }
  const L = {}, R = {}; for (const [side, o] of [['L', L], ['R', R]]) for (const n of ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0']) o[n] = bones[side + '_' + n]
  const {Pelvis, Spine, Spine1, Spine2, Neck, Head} = bones
  const at = (o, v) => v.setFromMatrixPosition(o.matrixWorld), turned = (o, w) => w.setFromRotationMatrix(o.matrixWorld)
  const fresh = (...list) => { for (const o of list) { o.updateMatrix(); o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix) } }
  // Sets how a bone stands in the room. Its parent has to be fresh.
  const stand = (o, w) => { o.quaternion.copy(turned(o.parent, r).invert().multiply(w)); fresh(o) }

  // ---- the shape of the grip, measured once: where the rod runs through the closed hand
  const grip = new T.Matrix4(); { fresh(bones.grip, bones.gripAhead, bones.gripBack); const p = at(bones.grip, new V()), ahead = at(bones.gripAhead, new V()).sub(p).normalize(), back = at(bones.gripBack, new V()).sub(p); back.addScaledVector(ahead, -back.dot(ahead)).normalize(); grip.makeBasis(back, y.crossVectors(ahead, back).negate(), z.copy(ahead).negate()).setPosition(p); grip.premultiply(m.copy(R.Hand.matrixWorld).invert()) }
  const ungrip = grip.clone().invert()
  for (const t of clips.fist.tracks) t.bone.quaternion.fromArray(t.play.evaluate(0))
  const fist = new Set(clips.fist.tracks.map(t => t.bone)); for (const n of ['hold', 'sip']) clips[n].tracks = clips[n].tracks.filter(t => !fist.has(t.bone))

  // ---- a limb of two bones, whose x runs along the bone and whose z is the hinge
  const hinge = {}
  function limb(A, B, C, l1, l2, goal, pole, sign) {
    at(A, a); d.subVectors(goal, a); const far = d.length(), n = clamp(far, Math.abs(l1 - l2) + .02, l1 + l2 - .0005); d.divideScalar(far || 1)
    e.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); const k = (l1 * l1 + n * n - l2 * l2) / (2 * l1 * n), s = Math.sqrt(Math.max(0, 1 - k * k))
    b.copy(d).multiplyScalar(k).addScaledVector(e, s); z.crossVectors(b, d).normalize().multiplyScalar(sign) // the joint lies towards the pole
    stand(A, q.setFromRotationMatrix(m.makeBasis(b, y.crossVectors(z, b), z)))
    fresh(B); at(B, c); c.subVectors(x.copy(a).addScaledVector(d, n), c).normalize(); stand(B, q.setFromRotationMatrix(m.makeBasis(c, y.crossVectors(z, c), z)))
    fresh(C); return Math.max(0, far - n)
  }
  // Which way the hinges turn, read off a pose in which elbows and knees are bent.
  play('hold', 0, 1); fresh(...order)
  for (const [n, A, B, C] of [['armL', L.UpperArm, L.Forearm, L.Hand], ['armR', R.UpperArm, R.Forearm, R.Hand], ['legL', L.Thigh, L.Calf, L.Foot], ['legR', R.Thigh, R.Calf, R.Foot]]) {
    at(A, a); at(B, b); at(C, c); d.subVectors(c, a); e.subVectors(b, a); z.crossVectors(e, d).normalize(); hinge[n] = Math.sign(z.dot(x.set(0, 0, 1).applyQuaternion(turned(A, q)))) || 1
  }
  function play(name, t, weight) {
    const s = clips[name]
    for (const k of s.tracks) {
      const v = k.play.evaluate(clamp(t, 0, s.length))
      if (k.what === 'quaternion') { q.fromArray(v); weight >= 1 ? k.bone.quaternion.copy(q) : k.bone.quaternion.slerp(q, weight) }
      else { a.fromArray(v).sub(s.middle).add(b.set(0, s.middle.y, 0)); weight >= 1 ? k.bone.position.copy(a) : k.bone.position.lerp(a, weight) }
    }
  }
  const faceAxis = new V(0, 0, 1).applyQuaternion(rest.get('Head').world.clone().invert()), crown = new V(0, 1, 0).applyQuaternion(rest.get('Head').world.clone().invert())
  const eyeAxis = {L: new V(0, 0, 1).applyQuaternion(rest.get('LEye').world.clone().invert()), R: new V(0, 0, 1).applyQuaternion(rest.get('REye').world.clone().invert())}
  const mug = new V(), mugTurn = new Q(), shoulderL = new V(), lean = new Q(), part = new Q(), whole = new Q(), hand = new V(), handTurn = new Q(), pelvis = new V(), hips = new Q(), backs = [Spine, Spine1, Spine2], was = backs.map(() => new Q()), pole = new V(), look = new V(), neutral = new Q(), wrist = new V(), rod = new T.Matrix4(), idleRod = new T.Matrix4(), size = new V()
  // Parts of the face move by millimetres: right, up and forward as seen by the cook, whichever way their bones happen to point.
  const nudge = (n, right, up, forward) => { const o = bones[n]; if (!o) return; const k = rest.get(n); undo.copy(rest.get(o.parent.name)?.world ?? neutral.identity()).invert(); o.position.copy(k.at).add(b.set(-right, up, forward).applyQuaternion(undo)) }
  const keepL = new T.Matrix4(), keepR = new T.Matrix4(); let heading = 0
  const say = {miss: 0, left: 0, lean: 0, wrist: 0, twist: 0, foot: [0, 0]}

  // How the hand lies on the handle, as a turn round the rod: 0 has the back of the hand to the right, a quarter turn has it up.
  const ROLL = new T.Matrix4().makeRotationZ(roll)
  // The swatter as it is carried: upright beside the shoulder, its back towards the cook.
  const carriedAt = new V(-.285, 1.13, .215), carriedTurn = new Q().setFromEuler(new T.Euler(1.16, 0, .14, 'YXZ')).multiply(q.setFromAxisAngle(z.set(0, 0, 1), -roll))

  // Performance and stance. Afterwards `carried` is where the swatter would be if it were only carried.
  function pose({hold, sip, sipping, body, carried, rise}) {
    heading = body.yaw; root.position.set(body.x, FLOOR, body.z); root.quaternion.setFromAxisAngle(UP, Math.PI + body.yaw); root.updateMatrix(); root.matrixWorld.copy(root.matrix)
    for (const [n, k] of rest) if (!fist.has(bones[n])) bones[n].quaternion.copy(k.turn)
    L.Clavicle.position.copy(rest.get('L_Clavicle').at); R.Clavicle.position.copy(rest.get('R_Clavicle').at)
    play('hold', hold, 1); if (sipping > 0) play('sip', sip, sipping)
    fresh(...order); at(L.Hand, mug); turned(L.Hand, mugTurn); at(L.UpperArm, shoulderL); at(Pelvis, pelvis); turned(Pelvis, hips); backs.forEach((o, i) => was[i].copy(o.quaternion))
    // It sways with the chest.
    at(Spine2, a); root.worldToLocal(a); carried.at.copy(carriedAt).add(b.set(a.x, 0, a.z).multiplyScalar(.8)).applyMatrix4(root.matrixWorld); carried.turn.copy(root.quaternion).multiply(FACING).multiply(carriedTurn); carried.at.sub(b.set(0, .002 + rise, GRIP).applyQuaternion(carried.turn))
  }
  const FACING = new Q().setFromAxisAngle(UP, Math.PI)
  function bow(turn, dip) {
    // Half of it from the hips, the rest shared by the back. Whoever bends far lets their knees go a little.
    const angle = 2 * Math.acos(Math.min(1, Math.abs(turn.w))); part.identity().slerp(turn, .46); Pelvis.position.copy(root.worldToLocal(a.copy(pelvis).add(b.set(0, -dip - .05 * ease(angle, .3, 1), 0)))); fresh(Pelvis); stand(Pelvis, q.copy(part).multiply(hips))
    part.identity().slerp(turn, .18); backs.forEach((o, i) => { o.quaternion.copy(was[i]); fresh(o); turned(o, whole).premultiply(part); stand(o, whole) }); fresh(Neck, R.Clavicle, R.UpperArm) // the shoulders hang from the neck bone
  }
  // `prop`: where the swatter is and how it is turned; the hand goes where its handle is. Says by how much the arm fell short.
  function solve({prop, rise, feet, dip, up, watch, heed, startle, blink, sipping, smile = 0, effort = 0, doubt = 0}) {
    rod.compose(prop.at, prop.turn, one); m.makeTranslation(0, .002 + rise, GRIP); rod.multiply(m).multiply(ROLL).multiply(ungrip); rod.decompose(hand, handTurn, size)
    // The back leans, a little more each time, until the shoulder is near enough.
    lean.identity()
    for (let i = 0; i < 7; i++) {
      bow(lean, dip); at(R.UpperArm, a); d.subVectors(hand, a); const far = d.length(), more = far - EASY; if (more <= .002 || i === 6) break // the last bow is the one that is measured and kept
      at(Spine, b); e.subVectors(a, b); x.crossVectors(e, d); const lever = x.length() / far; if (lever < .06) break
      q.setFromAxisAngle(x.normalize(), Math.min(.5, more / lever)); lean.premultiply(q); const angle = 2 * Math.acos(Math.min(1, Math.abs(lean.w))); if (angle > LEAN) lean.slerp(neutral.identity(), 1 - LEAN / angle)
    }
    say.lean = 2 * Math.acos(Math.min(1, Math.abs(lean.w)))
    // The shoulder itself comes forward for the last of it.
    at(R.UpperArm, a); d.subVectors(hand, a); const want = ease(d.length(), EASY - .06, LONG); if (want > 0) { at(R.Clavicle, b); e.subVectors(a, b).normalize(); q.setFromUnitVectors(e, d.normalize()); part.identity().slerp(q, .30 * want); stand(R.Clavicle, whole.copy(part).multiply(turned(R.Clavicle, q))); fresh(R.UpperArm) }
    // The elbow hangs out and down, and swings behind the hand so that the wrist stays straight.
    const s = Math.sin(heading), k = Math.cos(heading) // the cook's right is (k, 0, -s), their back (s, 0, k)
    elbow(s, k)
    say.miss = limb(R.UpperArm, R.Forearm, R.Hand, UPPER, FORE, hand, pole, hinge.armR); share(R.Forearm, R.Hand, handTurn); say.gap = at(R.Hand, a).distanceTo(hand)
    // The cup stays upright whatever the back does.
    fresh(L.Clavicle, L.UpperArm); at(L.UpperArm, a); b.subVectors(a, shoulderL); mug.add(b.multiplyScalar(1 - sipping)); mug.y += up * .03; pole.set(-.75 * k + .4 * s, -.7, .75 * s + .4 * k)
    say.left = limb(L.UpperArm, L.Forearm, L.Hand, UPPER, FORE, mug, pole, hinge.armL); share(L.Forearm, L.Hand, mugTurn)
    for (const o of order) if (fingers.has(o)) fresh(o)
    face(watch, heed, startle, blink, smile * (1 - sipping), effort, doubt)
    feet.forEach((f, i) => leg(i ? R : L, i ? 'legR' : 'legL', f, i))
    return say.gap
  }
  // The elbow can be anywhere on a circle. It goes where the wrist bends least the ways wrists hate to bend, below the shoulder,
  // outside the ribs and over the table. From one frame to the next it only slides along; after a jump it is looked for all round.
  const side = new V(), over = new V(), way = new V(), knee = new V(), undo = new Q(), DEG = Math.PI / 180, own = 2 * Math.atan2(rest.get('R_Hand').turn.x, rest.get('R_Hand').turn.w); let swing = null
  function strain(angle, l, h, s, k, tell) {
    knee.copy(way).multiplyScalar(l).addScaledVector(over, Math.cos(angle) * h).addScaledVector(side, Math.sin(angle) * h).add(a)
    // How far the hand is turned round the forearm, whose own turn follows from the hinge of the elbow.
    x.subVectors(hand, knee).normalize(); z.crossVectors(c.subVectors(knee, a).normalize(), way).normalize().multiplyScalar(hinge.armR); part.setFromRotationMatrix(m.makeBasis(x, y.crossVectors(z, x), z)).invert().multiply(handTurn); let t = 2 * Math.atan2(part.x, part.w) - own; t = (t - Math.round(t / (2 * Math.PI)) * 2 * Math.PI) / DEG
    b.copy(x).applyQuaternion(undo); const flex = Math.atan2(-b.y, b.x) / DEG, off = Math.asin(clamp(b.z, -1, 1)) / DEG - 8, out = (knee.x - a.x) * k - (knee.z - a.z) * s
    if (tell) { say.flex = flex; say.off = off + 8; say.turn = t }
    const low = Math.max(0, .07 - knee.y) * (knee.z < .52 ? 1 : 0)
    return Math.min(9, (flex / 62) ** 2) + (off / (off > 0 ? 30 : 20)) ** 2 + (Math.max(0, knee.y - a.y - .02) / .22) ** 2 + (Math.max(0, -.05 - out) / .08) ** 2 + (Math.max(0, out - .2) / .16) ** 2 + (low / .02) ** 2 + (Math.max(0, Math.abs(t) - 60) / 35) ** 2
  }
  function elbow(s, k) {
    at(R.UpperArm, a); way.subVectors(hand, a); const n = clamp(way.length(), .1, UPPER + FORE - .001); way.normalize(); const l = (UPPER * UPPER + n * n - FORE * FORE) / (2 * n), h = Math.sqrt(Math.max(0, UPPER * UPPER - l * l))
    over.copy(UP).addScaledVector(way, -way.y); if (over.lengthSq() < 1e-3) over.set(s, 0, k); over.normalize(); side.crossVectors(way, over); undo.copy(handTurn).invert()
    let best = swing, least = Infinity; const from = swing === null ? 0 : swing - .36, count = swing === null ? 48 : 12, by = swing === null ? Math.PI / 24 : .06
    for (let i = 0; i <= count; i++) { const v = strain(from + i * by, l, h, s, k); if (v < least) { least = v; best = from + i * by } }
    for (let w = by / 2; w > .002; w /= 2) for (const g of [-w, w]) { const v = strain(best + g, l, h, s, k); if (v < least) { least = v; best += g } }
    swing = best; strain(best, l, h, s, k, true); pole.copy(over).multiplyScalar(Math.cos(best)).addScaledVector(side, Math.sin(best)); say.strain = least
  }
  const fingers = new Set(order.filter(o => /Finger/.test(o.name)))
  // Skin at the wrist cannot take a whole turn, so the forearm takes its part, as it does in life.
  function share(F, H, want) {
    turned(F, q); part.copy(q).invert().multiply(want); const k = Math.sign(part.w) || 1, twist = 2 * Math.atan2(part.x * k, part.w * k), base = rest.get(H.name).turn, own = 2 * Math.atan2(base.x, base.w); let t = twist - own; t -= Math.round(t / (2 * Math.PI)) * 2 * Math.PI
    stand(F, whole.copy(q).multiply(part.setFromAxisAngle(x.set(1, 0, 0), t * TWIST))); fresh(H); stand(H, want); if (H === R.Hand) { say.twist = t; say.wrist = x.set(1, 0, 0).applyQuaternion(want).angleTo(y.set(1, 0, 0).applyQuaternion(turned(F, q))) }
  }
  function face(watch, heed, startle, blink, smile, effort, doubt) {
    fresh(Neck, Head); at(Head, a); turned(Head, whole); look.subVectors(watch, a).normalize()
    // Up to what a neck can do, seen from the chest.
    turned(Spine2, q).multiply(part.copy(rest.get('Spine2').world).invert()); b.set(0, 0, 1).applyQuaternion(q); const off = look.angleTo(b); if (off > 1.25) look.lerp(b, 1 - 1.25 / off).normalize()
    c.copy(UP).addScaledVector(look, -look.y).normalize(); x.crossVectors(c, look); q.setFromRotationMatrix(m.makeBasis(x, c, look)).multiply(FROMFACE)
    const goal = part.copy(whole).slerp(q, heed * .86); q.copy(goal); turned(Neck, neutral); whole.invert(); const n = goal.multiply(whole); keepL.copy(L.Clavicle.matrixWorld); keepR.copy(R.Clavicle.matrixWorld); stand(Neck, lean.identity().slerp(n, .42).multiply(neutral)); fresh(Head); stand(Head, q)
    for (const [o, kept] of [[L.Clavicle, keepL], [R.Clavicle, keepR]]) { m.copy(Neck.matrixWorld).invert().multiply(kept).decompose(o.position, o.quaternion, size); fresh(o) } // turning the neck leaves the shoulders alone
    for (const s of ['L', 'R']) { const o = bones[s + 'Eye']; if (!o) continue; o.quaternion.copy(rest.get(o.name).turn); fresh(o); at(o, a); turned(o, whole); b.copy(eyeAxis[s]).applyQuaternion(whole); c.subVectors(watch, a).normalize(); const w = b.angleTo(c); q.setFromUnitVectors(b, c); stand(o, neutral.identity().slerp(q, heed * Math.min(1, .5 / Math.max(w, .01))).multiply(whole))
      const lid = bones[s + 'EyeBlinkTop'], low = bones[s + 'EyeBlinkBottom'], r0 = rest.get(lid.name).at; lid.position.copy(r0).x += -.0095 * blink + .0018 * startle; low.position.copy(rest.get(low.name).at).x += .0015 * blink
      for (const n of ['InnerEyebrow', 'OuterEyebrow']) { const w = bones[s + n]; w.position.copy(rest.get(w.name).at).x += .0065 * startle + (s === 'R' ? .0055 : n === 'InnerEyebrow' ? -.0012 : 0) * doubt } }
    bones.MMiddleEyebrow.position.copy(rest.get('MMiddleEyebrow').at).x += .005 * startle; bones.MJaw.quaternion.copy(rest.get('MJaw').turn).multiply(q.setFromAxisAngle(z.set(0, 0, 1), -.05 * startle * (1 - effort)))
    // A contented look over breakfast, a round mouth at the sight of eight legs, and lips pressed together for the blow.
    for (const [n, side] of [['RMouthCorner', 1], ['LMouthCorner', -1]]) nudge(n, side * (.0032 * smile - .0026 * startle + .0022 * effort), .0030 * smile - .0004 * effort, -.0010 * smile + .0012 * startle)
    for (const [n, side] of [['RCheek', 1], ['LCheek', -1]]) nudge(n, side * .0008 * smile, .0022 * smile + .0010 * effort, .0008 * smile)
    nudge('MUpperLip', 0, .0008 * startle - .0010 * effort, .0008 * startle)
  }
  const FROMFACE = new Q().setFromRotationMatrix(m.makeBasis(x.crossVectors(crown, faceAxis), crown, faceAxis)).invert()
  function leg(S, name, f, i) {
    fresh(S.Thigh, S.Calf, S.Foot); const base = rest.get(S.Foot.name).world; whole.setFromAxisAngle(UP, Math.PI + f.yaw); let pitch = f.k < 1 ? Math.sin(Math.PI * Math.min(1, f.k * 1.6)) * .28 * Math.min(1, f.long * 3) : 0
    at(S.Thigh, a); wrist.set(f.x, FLOOR + .102 + f.lift, f.z)
    // On tiptoe rather than off the floor.
    for (let k = 0; k < 4; k++) { const more = a.distanceTo(toe(wrist, f, pitch)) - (THIGH + CALF - .004); if (more <= 0 || pitch > .75) break; pitch = Math.min(.75, pitch + more * 5 + .01) }
    toe(wrist, f, pitch); x.set(1, 0, 0).applyQuaternion(whole); part.setFromAxisAngle(x, pitch); pole.set(0, 0, 1).applyQuaternion(whole).addScaledVector(b.set(1, 0, 0).applyQuaternion(whole), i ? -.12 : .12)
    say.foot[i] = limb(S.Thigh, S.Calf, S.Foot, THIGH, CALF, wrist, pole, hinge[name]); stand(S.Foot, q.copy(part).multiply(whole).multiply(base)); S.Toe0.quaternion.copy(rest.get(S.Toe0.name).turn); fresh(S.Toe0); if (pitch > 0) stand(S.Toe0, q.copy(whole).multiply(rest.get(S.Toe0.name).world))
  }
  // Where the ankle is when the foot rolls up over its ball, 13 cm in front of it.
  const BALL = .135; function toe(out, f, pitch) { const s = Math.sin(pitch), k = Math.cos(pitch), back = BALL - BALL * k, fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw), high = .102; return out.set(f.x + fx * (back + high * s), FLOOR + f.lift + high * k + BALL * s, f.z + fz * (back + high * s)) }
  // Where the swatter is if the hand, as it stands now, holds it.
  function held(out, rise) { fresh(R.Hand); rod.multiplyMatrices(R.Hand.matrixWorld, grip).multiply(m.copy(ROLL).invert()).multiply(m.makeTranslation(0, -.002 - rise, -GRIP)).decompose(out.at, out.turn, size) }
  return {root, bones, clips, pose, solve, held, say, grip, jump() { swing = null }, at: (n, v) => at(bones[n], v)}
}

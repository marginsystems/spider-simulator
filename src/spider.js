// The whole animal is made here: no model file, no animation clips.
// Units inside this file are millimetres. +Z is forward, +Y is up.
import * as T from 'three'
import {grow, furMesh, wind, puff, raise} from './hair.js'
import {lit} from './light.js'

const V = T.Vector3, {clamp, lerp, smoothstep} = T.MathUtils
export const RIDE = 5.2 // body centre above the surface, mm
const seeded = seed => () => ((seed = Math.imul(seed ^ seed >>> 15, 1 | seed)), (seed ^= seed + Math.imul(seed ^ seed >>> 7, 61 | seed)), ((seed ^ seed >>> 14) >>> 0) / 4294967296)

// Foot positions in the air for each leg pair, front to back, mm.
const PUSH = [[4.8, 2.6, 13], [7.8, 1.4, 9], [10, -4.4, -6.5], [8.8, -4.8, -12]], REACH = [[5.4, .8, 17.5], [9, -.6, 12.5], [10.4, -2.6, -6.4], [8.6, -2.4, -12.8]], TOUCH = [[5.6, -5.4, 14.5], [9.4, -6, 9.5], [10.6, -6, -1], [8.6, -5.6, -8.5]]
const INK = new T.Color(.018, .014, .013), SMOKE = new T.Color(.075, .058, .05)
const RUST = new T.Color(.42, .125, .03), CREAM = new T.Color(.82, .71, .56), WHITE = new T.Color(.92, .88, .82)

// ---------- shapes ----------
// Body volumes are deformed spheres, so skin, fur roots and colour agree.
function headShape(d, out) {
  // Jumping spiders have a tall, square face and a rounded back.
  const e = 2.7, k = Math.pow(Math.abs(d.x) ** e + Math.abs(d.y) ** e + Math.abs(d.z) ** e, -1 / e)
  out.copy(d).multiplyScalar(k)
  const back = smoothstep(-out.z, -.1, 1)
  out.set(out.x * 4.15 * (1 - .24 * back), out.y * 3.25 * (1 - .32 * back) + .35 * (1 - back), out.z * 4.9 + 3.6)
  return out
}
function tailShape(d, out) {
  const back = smoothstep(-d.z, -.3, 1), front = smoothstep(d.z, .2, 1)
  return out.set(d.x * 4.35 * (1 - .3 * back * back - .1 * front), d.y * 3.7 * (1 - .28 * back) + .5, d.z * 6.1 - 6.6)
}
function shapeNormal(shape, d, out) {
  const a = new V(), b = new V(), p0 = new V(), p1 = new V(), p2 = new V(), q = new V(), h = .012
  a.set(-d.y, d.x, 0); if (a.lengthSq() < .01) a.set(0, -d.z, d.y)
  a.normalize(); b.crossVectors(d, a)
  shape(q.copy(d), p0); shape(q.copy(d).addScaledVector(a, h).normalize(), p1); shape(q.copy(d).addScaledVector(b, h).normalize(), p2)
  out.crossVectors(p1.sub(p0), p2.sub(p0)).normalize()
  return out.dot(d) < 0 ? out.negate() : out
}
function skin(shape, material) {
  const g = new T.SphereGeometry(1, 56, 40), p = g.attributes.position, d = new V(), o = new V()
  for (let i = 0; i < p.count; i++) { shape(d.fromBufferAttribute(p, i).normalize(), o); p.setXYZ(i, o.x, o.y, o.z) }
  g.computeVertexNormals()
  const m = new T.Mesh(g, material); m.castShadow = m.receiveShadow = true
  return m
}

// ---------- markings ----------
const near = (x, z, cx, cz, rx, rz) => 1 - smoothstep(Math.hypot((x - cx) / rx, (z - cz) / rz), .72, 1.12)
function tailTint(p, n, out, r) {
  out.copy(INK).lerp(SMOKE, r * .7)
  out.lerp(RUST, .75 * smoothstep(Math.abs(p.x), 2.5, 4) * smoothstep(n.y, -.5, .2))
  const x = Math.abs(p.x), top = smoothstep(n.y, -.05, .3)
  let w = near(x, p.z, 0, -6.2, 1.25, 1.05)              // the big heart spot
  w = Math.max(w, near(x, p.z, 1.75, -8.6, .8, .55), near(x, p.z, 1.35, -10.3, .62, .42), near(x, p.z, 2.35, -4.4, .75, .5))
  w = Math.max(w * top, smoothstep(p.z, -2.35, -1.35))    // pale collar at the waist
  return out.lerp(WHITE, clamp(w, 0, 1))
}
function headTint(p, n, out, r) {
  out.copy(INK).lerp(SMOKE, r * .6)
  const face = smoothstep(p.z, 5.2, 7.4)
  out.lerp(RUST, .9 * face * smoothstep(p.y, .4, 2.4))
  out.lerp(CREAM, face * (1 - smoothstep(p.y, -1.6, -.5)))
  const cheek = smoothstep(Math.abs(p.x), 2.9, 3.9) * smoothstep(p.y, -2.6, -1.4) * (1 - smoothstep(p.y, -.6, .4))
  out.lerp(CREAM, .85 * cheek)
  return out.lerp(WHITE, .9 * near(p.x, p.z, 0, .8, .55, 1.5) * smoothstep(n.y, .3, .7))
}

const EYES = [ // x, y, z, radius
  [1.68, 1.05, 7.5, 1.66], [3.55, 1.65, 6.35, .95], [3.5, 2.75, 3, .74], [3.55, 2.45, 4.75, .3]
]
function eyeClear(p) {
  for (const [x, y, z, r] of EYES) if (Math.hypot(Math.abs(p.x) - x, p.y - y, p.z - z) < r * 1.17) return false
  return true
}
function bodyFur(shape, tint, count, length, random, isHead) {
  const d = new V(), n = new V()
  return grow(count, (i, o) => {
    const y = 1 - 2 * (i + .5) / count, a = i * 2.399963 + random() * .8, r = Math.sqrt(1 - y * y)
    d.set(Math.cos(a) * r, y, Math.sin(a) * r)
    shape(d, o.root); shapeNormal(shape, d, n)
    if (isHead && !eyeClear(o.root)) return false
    o.normal.copy(n)
    o.lean.set((random() - .5) * .55, (random() - .5) * .4 - .12, -1)
    if (isHead && o.root.z > 6.6) o.lean.set(o.root.x * .16 + (random() - .5) * .5, o.root.y > .8 ? .75 : -.75, .1)
    o.lean.addScaledVector(n, -o.lean.dot(n)).normalize().multiplyScalar(.9)
    tint(o.root, n, o.tint, random())
    // Three coats: short cover, longer hairs between, and a few fine guard hairs. The lie of the
    // coat wanders over half a millimetre and again over a millimetre and a half.
    const p = o.root, sway = Math.sin(p.x * 4.2 + 1.7 * Math.sin(p.z * 2.6)) * .5 + Math.sin(p.z * 15 + p.x * 11 + p.y * 7) * .3
    o.lean.applyAxisAngle(n, sway * .42)
    const coat = random(), short = isHead && o.root.z > 7 ? .62 : 1
    if (coat < .7) { o.length = length * lerp(.42, .72, random()); o.width = lerp(.04, .056, random()) }
    else if (coat < .96) { o.length = length * lerp(.75, 1.12, random()); o.width = lerp(.03, .044, random()) }
    else { o.length = length * lerp(1.25, 1.85, random()); o.width = lerp(.018, .026, random()); o.tint.lerp(CREAM, .25) }
    o.length *= short
  }, random)
}

// ---------- limbs ----------
// A segment runs along +Y from its joint.
function limb(length, r0, r1, material) {
  const pts = []
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, cap = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 7)))
    pts.push(new T.Vector2(Math.max(.001, lerp(r0, r1, t) * (1 + .16 * Math.sin(t * Math.PI)) * cap), t * length))
  }
  const m = new T.Mesh(new T.LatheGeometry(pts, 14), material)
  m.castShadow = m.receiveShadow = true
  return m
}
function limbFur(length, r0, r1, count, hair, colour, random, fringe = 0) {
  return grow(count, (i, o) => {
    const t = (i + random()) / count, a = random() * Math.PI * 2, r = lerp(r0, r1, t) * (1 + .16 * Math.sin(t * Math.PI)) * .92
    o.normal.set(Math.cos(a), 0, Math.sin(a)); o.root.copy(o.normal).multiplyScalar(r).setY(t * length)
    o.lean.set((random() - .5) * .5, .9, (random() - .5) * .5)
    colour(t, o.tint, random())
    const under = Math.max(0, -o.normal.z) * fringe
    const guard = random() < .05
    o.length = hair * (.45 + random() * .75) * (1 + under) * (guard ? 1.9 : 1)
    o.width = guard ? .022 : lerp(.032, .05, random())
  }, random)
}
const banded = (from, to, tone = CREAM) => (t, out, r) => {
  out.copy(INK).lerp(SMOKE, r * .8).lerp(RUST, r > .72 ? .55 : 0)
  return out.lerp(tone, smoothstep(t, from - .06, from + .03) * (1 - smoothstep(t, to - .03, to + .06)))
}

const LEGS = [ // hip x, z; resting foot x, z; femur, tibia, foot; thickness
  {hip: [2.7, 6.1], foot: [6.4, 14.2], bone: [5.2, 5.3, 4.1], fat: 1.42},
  {hip: [3.2, 4.4], foot: [10.4, 8.3], bone: [4.5, 4.5, 3.7], fat: 1.02},
  {hip: [3.2, 2.6], foot: [10.6, -.6], bone: [4.5, 4.4, 3.8], fat: .96},
  {hip: [2.7, .9], foot: [8.4, -8.6], bone: [5, 5.1, 4.4], fat: 1}
]

export function createSpider({density = 1, seed = 7} = {}) {
  const random = seeded(seed), root = new T.Group(), body = new T.Group(), head = new T.Group(), tail = new T.Group()
  root.scale.setScalar(.001)
  root.add(body); body.add(head, tail)
  const hide = lit(new T.MeshStandardMaterial({color: 0x0b0807, roughness: .62}), {bounceScale: 1.3})
  const n = k => Math.round(k * density)

  head.add(skin(headShape, hide), furMesh(bodyFur(headShape, headTint, n(30000), .8, random, true)))
  tail.add(skin(tailShape, hide), furMesh(bodyFur(tailShape, tailTint, n(46000), 1.12, random, false)))
  // Turn the abdomen about the waist.
  tail.position.set(0, 0, -1); tail.children.forEach(m => m.position.z = 1)

  const eyeMat = lit(new T.MeshPhysicalMaterial({color: 0x050304, roughness: .05, ior: 1.4, envMapIntensity: 2.2}), {bounceScale: .4})
  eyeMat.onBeforeCompile = (prev => function (s, r) {
    prev.call(this, s, r)
    // A faint amber retina that slides with the view, as in the real animal. The window in
    // each eye is a true reflection of the kitchen.
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float into = max(0., dot(normalize(vNormal), normalize(vViewPosition)));
      diffuseColor.rgb += vec3(.014, .0045, .0012) * smoothstep(.72, .97, into) * (1. - .75 * smoothstep(.955, .985, into));`)
  })(eyeMat.onBeforeCompile)
  for (const [x, y, z, r] of EYES) for (const s of [-1, 1]) {
    const e = new T.Mesh(new T.SphereGeometry(r, 36, 26), eyeMat)
    e.position.set(x * s, y, z); e.castShadow = true; head.add(e)
  }

  // Metallic green jaws.
  const jawMat = lit(new T.MeshPhysicalMaterial({color: 0x0f8f78, metalness: .85, roughness: .27, iridescence: .3, iridescenceIOR: 1.5}))
  for (const s of [-1, 1]) {
    const jaw = new T.Mesh(new T.SphereGeometry(1, 28, 20), jawMat)
    jaw.scale.set(1.12, 2.05, 1.05); jaw.position.set(1.08 * s, -1.75, 7.35); jaw.rotation.set(-.22, 0, .09 * s)
    jaw.castShadow = jaw.receiveShadow = true; head.add(jaw)
  }

  // Segment meshes share one geometry per leg pair.
  const up = new V(0, 1, 0), basis = new T.Matrix4(), X = new V(), Y = new V(), Z = new V()
  const legs = []
  LEGS.forEach((spec, row) => {
    const [a, b, c] = spec.bone, f = spec.fat
    const parts = [
      [a, .8 * f, .6 * f, n(2300), .62, banded(.72, 1.1), row === 0 ? .5 : .2],
      [b, .6 * f, .36 * f, n(2100), .58, banded(-.2, .16), row === 0 ? .9 : .3],
      [c, .34 * f, .15 * f, n(1500), .36, banded(.4, .66), .2]
    ].map(([len, r0, r1, count, hair, tint, fringe]) => ({
      len, r0, r1, fur: limbFur(len, r0, r1, count, hair, tint, random, fringe)
    }))
    for (const side of [1, -1]) {
      const bones = parts.map(p => {
        const g = new T.Group(); g.matrixAutoUpdate = false
        g.add(limb(p.len, p.r0, p.r1, hide), furMesh(p.fur)); body.add(g)
        return g
      })
      legs.push({
        side, row, bones, bone: spec.bone, hip: new V(spec.hip[0] * side, -1.1, spec.hip[1]),
        rest: new V(spec.foot[0] * side, -RIDE, spec.foot[1]), foot: new V(), planted: new V(),
        from: new V(), to: new V(), step: 1, straight: 0, time: .06, group: (row + (side > 0 ? 0 : 1)) % 2
      })
    }
  })

  const palps = [1, -1].map(side => {
    const bones = [[2.1, .52, .5], [2, .55, .62]].map(([len, r0, r1]) => {
      const g = new T.Group(); g.matrixAutoUpdate = false
      g.add(limb(len, r0, r1, hide), furMesh(limbFur(len, r0, r1, n(1100), .85, (t, o, r) => o.copy(CREAM).lerp(RUST, r * .35), random, 0)))
      head.add(g)
      return g
    })
    return {side, bones}
  })

  function aim(group, from, to, across) {
    Y.subVectors(to, from).normalize(); X.copy(across).addScaledVector(Y, -across.dot(Y)).normalize(); Z.crossVectors(X, Y)
    group.matrix.copy(basis.makeBasis(X, Y, Z).setPosition(from)); group.matrixWorldNeedsUpdate = true
  }
  const out = new V(), ankle = new V(), knee = new V(), across = new V(), mid = new V(), q = new V()
  function solve(leg, foot, straight = 0) {
    const [a, b, c] = leg.bone
    out.set(foot.x - leg.hip.x, 0, foot.z - leg.hip.z)
    if (out.lengthSq() < .5) out.set(leg.side, 0, 0)
    out.normalize()
    ankle.copy(foot).addScaledVector(up, c * .9).addScaledVector(out, -c * .43)
    if (straight > 0) ankle.lerp(mid.subVectors(leg.hip, foot).setLength(c).add(foot).addScaledVector(up, c * .12), straight)
    mid.subVectors(ankle, leg.hip)
    const reach = clamp(mid.length(), .8, a + b - .02)
    mid.normalize(); ankle.copy(leg.hip).addScaledVector(mid, reach)
    const along = (a * a - b * b + reach * reach) / (2 * reach), high = Math.sqrt(Math.max(0, a * a - along * along))
    q.copy(up).addScaledVector(mid, -mid.y).normalize()
    knee.copy(leg.hip).addScaledVector(mid, along).addScaledVector(q, high)
    across.crossVectors(q, mid).normalize()
    aim(leg.bones[0], leg.hip, knee, across)
    aim(leg.bones[1], knee, ankle, across)
    aim(leg.bones[2], ankle, foot, across)
  }

  const inverse = new T.Matrix4(), pace = new V(), want = new V(), hit = new V(), sway = new V(), swayV = new V(), pose = new V()
  const state = {squash: 0, air: 0, clock: 0, wave: 0, tailLift: 0}
  // surface(point, out) returns the closest walkable point in world space.
  function update(dt, {grounded, velocity, surface, wave = 0, near = 0, flight = 0, push = 0, squash = 0, crouch = 0, ready = 0, hold = 0, lookYaw = 0, lookPitch = 0}) {
    state.clock += dt
    const time = state.clock
    // Flattening keeps the feet where they are and presses everything else onto the table.
    if (squash > .001) root.translateY(-RIDE * .001 * .87 * squash); root.scale.set(1 + squash * .3, 1 - squash * .87, 1 + squash * .3).multiplyScalar(.001)
    raise.value.set(0, 1, 0).applyQuaternion(root.quaternion).multiplyScalar(squash * .0003)
    root.updateMatrixWorld(true)
    inverse.copy(root.matrixWorld).invert()
    const v = pace.copy(velocity).transformDirection(inverse).multiplyScalar(velocity.length() * 1000) // mm/s, local
    const speed = v.length()
    // Body lags behind its own acceleration.
    pose.set(clamp(-v.x * .0016, -.5, .5), 0, clamp(-v.z * .0016, -.6, .6))
    swayV.addScaledVector(pose.sub(sway), dt * 260).multiplyScalar(Math.exp(-dt * 15)); sway.addScaledVector(swayV, dt)
    const bob = grounded ? Math.sin(time * 46) * .1 * Math.min(1, speed / 90) : 0
    body.position.set(sway.x, bob + Math.sin(time * 2.1) * .06 - crouch * 1.5, sway.z - crouch * .9)
    head.rotation.set(lookPitch, lookYaw, 0)
    state.tailLift += ((grounded ? .02 - ready * .3 + (1 - ready) * crouch * .2 : .06) - state.tailLift) * (1 - Math.exp(-dt * (grounded ? 14 : 60)))
    tail.rotation.set(state.tailLift + Math.sin(time * 1.7) * .018 + sway.z * .22 + bob * .2, -sway.x * .35, 0)
    const breathe = 1 + Math.sin(time * 2.1) * .008; tail.scale.set(breathe, breathe, 1)
    wind.value.set(-v.x, -v.y, -v.z).multiplyScalar(.0011).clampLength(0, .9)
    puff.value += ((wave > .5 ? .12 : 0) - puff.value) * Math.min(1, dt * 6)

    const lead = clamp(speed / 170, 0, 1)
    if (grounded) {
      const busy = [false, false]
      for (const l of legs) if (l.step < 1) busy[l.group] = true
      for (const l of legs) {
        // Where this foot would like to be, a little ahead of the motion.
        want.copy(l.rest); if (l.row > 1) want.z *= 1 - ready * .25; want.add(q.set(v.x, 0, v.z).multiplyScalar(.027).clampLength(0, 5.4)).applyMatrix4(root.matrixWorld)
        if (state.air > .5) { surface(want, l.planted); l.step = 1 }
        const far = want.distanceTo(l.planted) * 1000
        if (!push && l.step >= 1 && far > lerp(1.7, 3.9, lead) && (!busy[1 - l.group] || far > 8.5)) {
          surface(want, hit)
          l.from.copy(l.planted); l.to.copy(hit); l.step = 0; busy[l.group] = true
          l.time = lerp(.1, .036, lead)
        }
        if (l.step < 1) {
          l.step = Math.min(1, l.step + dt / l.time)
          const t = l.step * l.step * (3 - 2 * l.step)
          l.planted.lerpVectors(l.from, l.to, t)
          l.lift = Math.sin(l.step * Math.PI) * lerp(1.5, 2.6, lead)
        } else l.lift = 0
        l.foot.copy(l.planted).applyMatrix4(inverse); l.foot.y += l.lift; l.straight = push && l.row > 1 ? Math.min(.85, l.straight + dt * 60) : l.straight * Math.exp(-dt * 24)
      }
    }
    state.air += ((grounded ? 0 : 1) - state.air) * (grounded ? 1 : 1 - Math.exp(-dt * 18))
    if (!grounded) for (const l of legs) {
      // Legs I and II reach forward, III and IV trail straight back from the push. Before contact
      // they all swing forward into a "catching basket" (Hill 2006, figs. 7 and 10).
      want.fromArray(PUSH[l.row]).lerp(q.fromArray(REACH[l.row]), smoothstep(flight, .05, .4)).lerp(q.fromArray(TOUCH[l.row]), near); want.x *= l.side
      l.straight += ((l.row > 1 ? .95 : .7) * (1 - near * .8) - l.straight) * (1 - Math.exp(-dt * 110))
      l.foot.lerp(want, 1 - Math.exp(-dt * 150)); l.planted.copy(l.foot).applyMatrix4(root.matrixWorld); l.step = 1
    }
    state.wave += (wave - state.wave) * (1 - Math.exp(-dt * 7))
    for (const l of legs) {
      hit.copy(l.foot)
      if (l.row === 0 && state.wave > .01) {
        // Hello.
        q.set(l.side * (7.4 + Math.sin(time * 7 + l.side) * 1.9), 7.6 + Math.sin(time * 7 + l.side * .6) * 1.5, 11.5)
        hit.lerp(q, state.wave)
      }
      if (l.row === 0 && ready > .01) hit.lerp(q.set(l.side * 5.4, -1.2, 14.5), ready * .75) // front legs up, measuring the gap
      hit.sub(body.position); solve(l, hit, l.straight)
    }
    palps.forEach(({side, bones}) => {
      const tap = Math.sin(time * (wave > .5 ? 11 : 5.4) + side * 1.3) * (wave > .5 ? .75 : .32 + lead * .2)
      ankle.set(1.95 * side, -1.9, 6.6); knee.set(2.35 * side, -1.6 + tap * .5, 8.7); mid.set((1.75 - hold * .5) * side, -3.1 + tap * (1 - hold * .7), 9.7 + hold * .9)
      across.set(side, 0, 0); aim(bones[0], ankle, knee, across); aim(bones[1], knee, mid, across)
    })
  }
  function plant(surface) { root.updateMatrixWorld(true); for (const l of legs) { want.copy(l.rest).applyMatrix4(root.matrixWorld); surface(want, l.planted); l.step = 1; l.foot.copy(l.rest) } }
  return {root, body, head, eyes: eyeMat, legs, update, plant, hide, spinneret: new V(0, .3, -13)}
}

// What a flyswatter leaves. The abdomen is a soft bag: it bursts, sinks and keeps the print of the net.
// The head is a hard shell, so it only sags and tips over. Spiders have no muscle to straighten their legs,
// they pump them out with blood; when the pressure is gone the legs fold up on their own.
// Lengths in this file are millimetres in the frame of the body, +Y up, floor at -RIDE.
import * as T from 'three'
import {lit} from './light.js'
const V = T.Vector3, {clamp, lerp, smoothstep} = T.MathUtils

// ---------- the abdomen ----------
const wave = (x, z) => Math.sin(x * 1.9 + 1.3 * Math.sin(z * 1.1)) * .5 + Math.sin(z * 2.3 + x * .8 + 2) * .35 + Math.sin(x * 4.1 - z * 3.3) * .15
export function sunk(p, out) {
  const y = p.y - .5, top = smoothstep(y, -.6, 1.6), side = 1 - Math.abs(y) / 3.7, ox = p.x * (1.2 + .3 * side) + .4 * wave(p.z * .7, 1), oz = -6.6 + (p.z + 6.6) * (1.05 + .16 * side)
  // One bar of the net crossed it at a slant.
  const bar = Math.exp(-(((ox * .82 + oz * .57 + 4.6) / 1.05) ** 2))
  return out.set(ox, .5 + (y > 0 ? y * .4 : y * .3) - top * (.3 * (wave(ox, oz) + .5) + .85 * bar), oz)
}
// Rebuild a mesh, or the coat on it, in the crushed shape. Both shapes are kept, so a new round starts whole.
export function crushable(mesh) {
  const g = mesh.geometry, hair = !!g.attributes.root, at = hair ? g.attributes.root : g.attributes.position, up = hair ? g.attributes.normalDir : g.attributes.normal
  let whole, crushed, now = false
  function make() {
    const p = new V(), n = new V(), a = new V(), b = new V(), o = new V(), q = new V(), u = new V(), w = new V(), h = .05, pos = at.array.slice(), nor = up.array.slice()
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i); n.fromBufferAttribute(up, i).normalize()
      a.set(n.z, 0, -n.x); if (a.lengthSq() < .01) a.set(1, 0, 0); a.normalize(); b.crossVectors(n, a)
      sunk(p, o); sunk(q.copy(p).addScaledVector(a, h), u).sub(o); sunk(q.copy(p).addScaledVector(b, h), w).sub(o); u.cross(w).normalize(); if (u.lengthSq() < .5) u.copy(n)
      o.toArray(pos, i * 3); u.toArray(nor, i * 3)
    }
    whole = [at.array.slice(), up.array.slice()]; crushed = [pos, nor]
  }
  return on => { if (on === now) return; now = on; if (on && !crushed) make(); const [p, n] = on ? crushed : whole; at.array.set(p); up.array.set(n); at.needsUpdate = up.needsUpdate = true }
}

// ---------- the legs ----------
// For each leg: the way its three parts point as it is hit (degrees forward of straight out), how high the
// knee ends up, how far it folds afterwards, and when it twitches. One came off, as spiders' legs do.
const FATE = {
  '0 1': [[40, 74, 18], .04, .78, .75], '0 -1': [[60, 112, 150], -.04, .3, 0], '1 1': [[14, -24, 12], .06, .95, 0], '1 -1': [[26, 58, 14], .3, .6, 1.25],
  '2 1': [[-34, 6, -62], 0, .1, .4], '2 -1': [[-22, -58, -18], .34, 1, .5], '3 1': [[-62, -28, -80], .02, .85, 0], '3 -1': [[-38, -96, -140], 0, .25, 1.6]
}
export const LOST = {row: 2, side: 1, at: [8.6, .95, -5.4]}
const dir = (side, yaw, pitch, out) => out.set(side * Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch))
const step = new V()
export function lie(leg, hip, time, floor, knee, ankle, foot) {
  const [turn, high, fold, jerk] = FATE[`${leg.row} ${leg.side}`], ease = smoothstep(time, .35 + leg.row * .12, 1.9 + leg.row * .22), k = fold * ease
  const twitch = jerk && time > jerk ? Math.exp(-(time - jerk) * 7) * Math.sin((time - jerk) * 30) * .3 : 0, yaw = turn.map(d => d * Math.PI / 180)
  // Folding turns every part in the plane of the leg: thigh up, shin down and in, foot under the body.
  const pitch = [high + k * .75 + twitch * .4, -.12 - k * 1.66 + twitch, -.04 - k * 2.3 + twitch * 1.6], sweep = [yaw[0], lerp(yaw[1], yaw[0], k), lerp(yaw[2], yaw[0], k)]
  ;[[hip, knee], [knee, ankle], [ankle, foot]].forEach(([from, to], i) => {
    const long = leg.bone[i], low = floor + [leg.parts[1].r0, leg.parts[2].r0, .12][i] * 1.1; dir(leg.side, sweep[i], pitch[i], step); to.copy(from).addScaledVector(step, long)
    if (to.y < low) { // it lies on the table
      const y = clamp((low - from.y) / long, -1, 1), flat = Math.hypot(step.x, step.z) || 1, s = Math.sqrt(1 - y * y) / flat; to.set(from.x + step.x * s * long, from.y + y * long, from.z + step.z * s * long)
    }
  })
}

// ---------- the mark on the table ----------
const N = 30, HAIRS = 90
export function createRemains(scene) {
  const g = new T.PlaneGeometry(2, 2, N, N), count = g.attributes.position.count, tint = new Float32Array(count * 4), reach = new Float32Array(count)
  g.setAttribute('color', new T.BufferAttribute(tint, 4))
  const wet = new T.Mesh(g, lit(new T.MeshPhysicalMaterial({color: 0xffffff, vertexColors: true, roughness: .16, specularIntensity: .55, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3})))
  wet.receiveShadow = true; wet.frustumCulled = false; wet.visible = false; scene.add(wet)
  const strand = new T.PlaneGeometry(1, 1, 5, 1), p = strand.attributes.position
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + .5; p.setXYZ(i, x - .5, p.getY(i) * (1 - x * .85) + .16 * x * x, .1 * Math.sin(x * 3.14)) } // a curved, tapering hair
  strand.computeVertexNormals()
  const loose = new T.InstancedMesh(strand, lit(new T.MeshStandardMaterial({color: 0xffffff, roughness: .6, side: T.DoubleSide})), HAIRS); loose.castShadow = false; loose.receiveShadow = true; loose.frustumCulled = false; loose.visible = false; scene.add(loose)
  const at = new V(), a = new V(), b = new V(), n = new V(), m = new T.Matrix4(), X = new V(), Y = new V(), c = new T.Color(); let time = 9
  const colours = [0x070504, 0x140d09, 0x6b2408, 0xb89c78, 0xcfc0a6]
  // `where` is the matrix of the body, `surface(point, out)` the nearest place on whatever it lies on.
  function leave(where, surface, floor) {
    const put = (x, z, lift, out) => { at.set(x, floor + 1, z).applyMatrix4(where); surface(at, out); n.subVectors(at, out).normalize(); return out.addScaledVector(n, lift) }
    const pos = g.attributes.position, uv = g.attributes.uv
    for (let i = 0; i < count; i++) {
      const u = uv.getX(i) * 2 - 1, v = uv.getY(i) * 2 - 1, r = Math.hypot(u, v), t = Math.atan2(v, u); put(u * 14 + 1.5, -v * 13 - 7, .00012, a); pos.setXYZ(i, a.x, a.y, a.z)
      reach[i] = r / (.62 + .13 * Math.sin(t * 2 + .6) + .09 * Math.sin(t * 5 + 2) + .05 * Math.sin(t * 9 + 1)) // 1 at its uneven edge
    }
    pos.needsUpdate = true; g.computeVertexNormals()
    for (let i = 0; i < HAIRS; i++) {
      const t = Math.random() * 6.283, r = 5 + 13 * Math.pow(Math.random(), 1.6), x = Math.cos(t) * r, z = Math.sin(t) * r - 3, s = .5 + Math.random() * 1.1, w = Math.random() * 6.283; put(x, z, .00006, a)
      X.set(Math.cos(w), 0, Math.sin(w)).transformDirection(where).addScaledVector(n, 0); X.addScaledVector(n, -X.dot(n)).normalize(); Y.crossVectors(n, X)
      m.makeBasis(b.copy(X).multiplyScalar(s * .001), Y.clone().multiplyScalar(.00007), n.clone().multiplyScalar(s * .001)).setPosition(a); loose.setMatrixAt(i, m); loose.setColorAt(i, c.set(colours[Math.floor(Math.random() * colours.length)]))
    }
    loose.instanceMatrix.needsUpdate = loose.instanceColor.needsUpdate = true; wet.visible = loose.visible = true; time = 0; update(0)
  }
  function update(dt) {
    if (time > 3) return
    // It seeps out from under the body, then stops.
    time += dt; const far = lerp(.35, 1, 1 - Math.exp(-time * 1.7)), col = g.attributes.color
    for (let i = 0; i < count; i++) { const k = 1 - smoothstep(reach[i], far * .8, far); col.setXYZW(i, .016, .006, .0025, k * .9) }
    col.needsUpdate = true
  }
  return {leave, update, show(on) { wet.visible = loose.visible = on }}
}

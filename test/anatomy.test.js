// The clash check: the legs, feelers, jaws, eyes and head against each other, on a flat floor,
// while standing, looking, waving, crouching, aiming, holding a fly, walking and pouncing.
// Distances are in millimetres, from skin to skin. The coat on a leg stands about .3 mm off the skin.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSpider, headShape, headDistance, RIDE} from '../src/spider.js'

const V = T.Vector3, s = createSpider({density: .01}), flat = (p, out) => out.copy(p).setY(0)
const rad = (p, t) => (p.r0 + (p.r1 - p.r0) * t) * (1 + .16 * Math.sin(t * Math.PI))
// Each limb becomes a row of balls along its axis.
function beads(owner, bones, parts, frame, n = 9) {
  const all = []
  bones.forEach((g, k) => { for (let i = 0; i <= n; i++) { const t = i / n; all.push({p: new V(0, t * parts[k].len, 0).applyMatrix4(g.matrix).applyMatrix4(frame), r: rad(parts[k], t), k, t}) } })
  return {owner, all}
}
const inv = new T.Matrix4(), q = new V()
// Both jaws and their fangs, point by point as drawn.
const jawSkin = s.jaws.flatMap(jaw => { jaw.updateMatrix(); return [jaw, jaw.children[0]].flatMap(m => { const p = m.geometry.attributes.position; return Array.from({length: p.count}, (_, i) => { const v = new V().fromBufferAttribute(p, i); return v.applyMatrix4(jaw.matrix) }) }) })
const jawBall = new T.Sphere().setFromPoints(jawSkin)
const worst = {}
const by = {} // the clashes pose by pose, printed with SHOW=1
function note(name, gap, tell) { if (gap >= worst[name]?.gap && !(process.env.SHOW && gap < 0)) return; const where = typeof tell === 'function' ? tell() : tell, w = where.split(' leg')[0].split(' feeler')[0]; if (process.env.SHOW && gap < 0 && !(by[w]?.[name]?.[0] < gap)) (by[w] ??= {})[name] = [+gap.toFixed(2), where.slice(w.length)]; if (!(name in worst) || gap < worst[name].gap) worst[name] = {gap: +gap.toFixed(3), where} }
function measure(where) {
  s.body.updateMatrix(); s.head.updateMatrix(); inv.copy(s.head.matrix).invert()
  const one = new T.Matrix4()
  const legs = s.legs.map(l => beads(`leg ${l.row + 1}${l.side > 0 ? 'L' : 'R'}`, l.bones, l.parts, inv)), palps = s.palps.map(p => beads('feeler ' + p.side, p.bones, p.parts, one))
  const eyes = s.eyeballs.flatMap(([x, y, z, r], i) => [1, -1].map(k => ({i, k, p: new V(x * k, y, z), r})))
  for (let i = 0; i < eyes.length; i++) for (let j = i + 1; j < eyes.length; j++) note('eye to eye', eyes[i].p.distanceTo(eyes[j].p) - eyes[i].r - eyes[j].r, where)
  for (const l of [...legs, ...palps]) for (const b of l.all) for (const e of eyes) note((l.owner[0] === 'l' ? l.owner.slice(0, 5) : 'feeler') + ' to eye', b.p.distanceTo(e.p) - b.r - e.r, () => `${where} ${l.owner} part ${b.k} at ${b.t.toFixed(2)}, eye ${e.i}`)
  // Past the joint with the body, a leg stays out of the head, the feelers, the jaws and the other legs.
  const loose = b => b.k || b.t > .42, free = b => b.k || b.t > .5
  for (const l of legs) for (const b of l.all) if (loose(b)) {
    if (free(b)) note('leg to head', headDistance(b.p) - b.r, () => `${where} ${l.owner} part ${b.k} at ${b.t.toFixed(2)}`)
    for (const p of palps) for (const c of p.all) note('leg to feeler', b.p.distanceTo(c.p) - b.r - c.r, () => `${where} ${l.owner} part ${b.k} at ${b.t.toFixed(2)}, feeler part ${c.k} at ${c.t.toFixed(2)}`)
  }
  for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) for (const a of legs[i].all) if (loose(a)) for (const b of legs[j].all) if (loose(b)) note('leg to leg', a.p.distanceTo(b.p) - a.r - b.r, () => `${where} ${legs[i].owner} part ${a.k} at ${a.t.toFixed(2)}, ${legs[j].owner} part ${b.k} at ${b.t.toFixed(2)}`)
  for (const p of palps) for (const b of p.all) if (b.k || b.t > .3) { const away = jawBall.distanceToPoint(b.p) - b.r; if (away > 1) { note('feeler to jaw', away, where); continue } let far = 1e9; for (const v of jawSkin) far = Math.min(far, v.distanceToSquared(b.p)); note('feeler to jaw', Math.sqrt(far) - b.r, () => `${where} ${p.owner} part ${b.k} at ${b.t.toFixed(2)}`) }
}
function run(name, frames, pose, move = 0, turn = 0) {
  s.root.position.set(0, RIDE * .001, 0); s.root.quaternion.identity(); s.plant(flat); const v = new V()
  for (let i = 0; i < frames; i++) {
    const p = typeof pose === 'function' ? pose(i / frames) : pose
    v.set(Math.sin(turn), 0, Math.cos(turn)).multiplyScalar(move); s.root.position.addScaledVector(v, 1 / 60)
    s.update(1 / 60, {grounded: true, velocity: v, surface: flat, ...p}); if (i > 3 && i % 3 === 0) measure(name)
  }
}
const LOOKS = [[0, 0], [.24, 0], [-.24, 0], [0, -.14], [0, .12], [.24, -.14]]
for (const [lookYaw, lookPitch] of LOOKS) {
  run('standing', 60, {lookYaw, lookPitch}); run('waving', 150, {lookYaw, lookPitch, wave: 1})
}
run('starting to wave', 160, t => ({wave: t % .5 < .25 ? 1 : 0}))
run('crouching', 40, {crouch: 1}); run('aiming', 40, {crouch: 1, ready: 1}); run('holding a fly', 90, {hold: 1})
for (const speed of [.05, .19]) for (let a = 0; a < 6.2; a += Math.PI / 4) run(`walking ${speed} at ${Math.round(a * 57.3)}`, 60, {}, speed, a)
run('pouncing', 30, t => ({grounded: false, flight: t * 1.1, near: T.MathUtils.smoothstep(t, .7, 1)}), .6)
// Swatted: checked on its own, since crushed limbs may touch each other.
const struck = {low: 9, long: 0, eye: 9, wide: 0}
{
  const v = new V(), p = new V(), tail = s.tail.children[0].geometry.attributes.position, whole = tail.array.slice(); s.root.position.set(0, RIDE * .001, 0); s.root.quaternion.identity(); s.plant(flat)
  for (let i = 0; i < 260; i++) {
    s.update(1 / 60, {grounded: true, velocity: v, surface: flat, squash: 1}); s.body.updateMatrix(); s.head.updateMatrix(); s.tail.updateMatrix()
    for (const l of s.legs) {
      ;[[l.root, l.knee], [l.knee, l.ankle], [l.ankle, l.foot]].forEach(([a, b], k) => { struck.long = Math.max(struck.long, Math.abs(a.distanceTo(b) - l.bone[k])); struck.low = Math.min(struck.low, b.y + RIDE) })
      for (const [x, y, z, r] of s.eyeballs) for (const side of [-1, 1]) { const e = p.set(x * side, y, z).applyMatrix4(s.head.matrix), at = beads('', l.bones, l.parts, new T.Matrix4()); for (const b of at.all) struck.eye = Math.min(struck.eye, b.p.distanceTo(e) - b.r - r) }
    }
  }
  let top = -9; for (let i = 0; i < tail.count; i++) { p.fromBufferAttribute(tail, i).add(v.set(0, 0, 1)).applyMatrix4(s.tail.matrix); top = Math.max(top, p.y + RIDE); struck.wide = Math.max(struck.wide, Math.abs(p.x)) } v.set(0, 0, 0)
  struck.top = top; s.update(1 / 60, {grounded: true, velocity: v, surface: flat}); struck.back = whole.every((x, i) => x === tail.array[i]) && s.head.scale.y === 1 && s.tail.position.z === -1
}
if (process.env.SHOW) { console.log(struck); console.table(worst); for (const w in by) console.log(w, JSON.stringify(by[w])) }

test('the distance to the head agrees with the head that is drawn', () => {
  const d = new V(), skin = new V(), next = new V(), out = new V()
  for (let i = 0; i < 400; i++) {
    const y = 1 - 2 * (i + .5) / 400, k = Math.sqrt(1 - y * y), at = (a, b, to) => headShape(d.set(Math.cos(i * 2.4 + a) * k, y + b, Math.sin(i * 2.4 + a) * k).normalize(), to)
    at(0, 0, skin); assert.ok(Math.abs(headDistance(skin)) < .001, 'skin is at ' + headDistance(skin))
    out.crossVectors(at(.01, 0, next).sub(skin).clone(), at(0, .01, q).sub(skin)).normalize(); if (out.dot(d.copy(skin).setZ(skin.z - 3.6)) < 0) out.negate()
    const far = headDistance(d.copy(skin).addScaledVector(out, .5)); assert.ok(far > .4 && far < .6, 'half a millimetre out reads ' + far)
  }
})
test('no leg, feeler or jaw ever touches an eye', () => { for (const k in worst) if (k.endsWith('to eye')) assert.ok(worst[k].gap > (k === 'eye to eye' ? .02 : .3), `${k}: ${worst[k].gap} mm, ${worst[k].where}`) })
test('limbs do not pass through each other or the head', () => { for (const k in worst) if (!k.endsWith('to eye')) assert.ok(worst[k].gap > 0, `${k}: ${worst[k].gap} mm, ${worst[k].where}`) })

test('a hair left out of the shadow map leaves as a whole', () => {
  // Deciding it at each corner once stretched single hairs into shadows across the table.
  let cast; s.root.traverse(o => { cast ??= o.customDepthMaterial })
  const line = cast.vertexShader.match(/kept = ([^;]*);/)[1]
  assert.doesNotMatch(line, /\b(w|t|position)\b/, 'the choice depends on where along the hair it is made')
  assert.doesNotMatch(cast.vertexShader, /-9\./)
})

test('a swatted spider lies on the table with its limbs whole, and the next round starts unharmed', () => {
  assert.ok(struck.low > 0, 'a joint is ' + struck.low + ' mm above the table'); assert.ok(struck.long < .01, 'a limb changed length by ' + struck.long)
  assert.ok(struck.eye > 0, 'a leg enters an eye by ' + struck.eye); assert.ok(struck.top < 3.6, 'the abdomen still stands ' + struck.top + ' mm tall'); assert.ok(struck.wide > 5, 'the abdomen did not spread'); assert.ok(struck.back, 'the shape was not restored')
})

// The other spiders: the real body and gait, with a thinner coat of thicker hairs, each dressed as another kind of jumping spider.
import * as T from 'three'
import {createSpider, RIDE} from '../spider.js'
import {createPlayer, CATCH} from '../player.js'
import {wind, puff, alike} from '../hair.js'
import {createTrack} from './track.js'
import {RISE} from './tower.js'
import {riderLine} from './lines.js'
import {createSeat} from './seat.js'
import {fuse} from './fused.js'
import {COATS, coat, dye} from '../coats.js'
import {lift} from '../../adventure/towel.js'

const V = T.Vector3, {smoothstep, clamp} = T.MathUtils, still = new Proxy({}, {get: () => () => {}})
export const COLOURS = COATS.map(c => c.ring), shade = n => coat(n).ring // 12 species followed by earned special coats; 0 has not picked one yet
export const LAYER = 4 // the camera sees it, the small camera that films what the eyes reflect does not
const UP = new V(0, 1, 0), R = RIDE * .001
const NEAR = .16, WIDE = .62 // m: closer than this a rival wears its whole coat and is worked out every frame; further than this a fifth of it, every third

function coats(root) { const all = new Set(); root.traverse(o => { if (o.geometry?.isInstancedBufferGeometry) all.add(o.geometry) }); return [...all] }
// Hairs come in the order they were grown, from head to toe. Shuffled, any first part of them is a whole coat, only thinner.
function shuffle(g, random) {
  const list = Object.values(g.attributes).filter(a => a.isInstancedBufferAttribute), swap = new Float32Array(3)
  for (let i = g.instanceCount - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); for (const {array} of list) { swap.set(array.subarray(i * 3, i * 3 + 3)); array.copyWithin(i * 3, j * 3, j * 3 + 3); array.set(swap, j * 3) } }
}

// How much of one that is `far` away is drawn: the share of its coat, how much thicker its hairs are for that, and whether its
// shapes may be simpler, which nobody can see once a millimetre takes less than nine of the `dots` that a metre takes from a metre away.
// Every coat costs the graphics card a hundred thousand triangles. In a full kitchen all of them have to make do with the
// `space` there is. Those in the back, small and out of focus, give most of their hair for it, and those that are close hardly any.
export function detail(far, dots, space = 1) {
  const afar = 1 - .8 * smoothstep(far, NEAR, WIDE), share = Math.max(.12, afar * space ** (.2 + smoothstep(far, .1, .25)))
  return {share, thick: afar ** -.3 * (share / afar) ** -.55, simple: dots / far < 9000} // measured: so it comes closest to a whole coat
}
// Told how many hairs were in the picture, it says how much space there is for them in the next one. It makes space quickly and
// takes its time to fill it again, or coats would come and go with every look around.
export function createSpace(most) {
  let space = 1
  return hairs => space = clamp(space * (hairs > most ? Math.max(.96, most / hairs) : hairs < most * .85 ? 1.01 : 1), .02, 1)
}
export const HAIRS = {full: 130_000, thrift: 60_000} // six whole coats, on a phone five

const moulds = new Map() // what all with the same coat share: its hairs, and their natural tint

// `thrift` is for phones: a thinner coat, and never worked out more than every second frame.
// A live one follows its `track`. A recorded one is given the reel of its round instead.
export function createRival({scene, bvh, id, name, colour = 0, thrift = false}) {
  const density = thrift ? .09 : .16, close = NEAR * (thrift ? .7 : 1.6)
  const known = moulds.get(density), mould = known || {hairs: [], tints: []}, spider = alike(mould.hairs, () => createSpider({density, seed: 7 + id})), ghost = createPlayer(bvh, still), hairs = coats(spider.root), first = mould.tints
  let s = id * 7919 + 1; const random = () => (s = s * 16807 % 2147483647) / 2147483647
  if (!known) {
    moulds.set(density, mould)
    hairs.forEach((g, i) => { shuffle(g, random); first[i] = g.attributes.tint.array.slice(); const {array} = g.attributes.shape, k = Math.min(2.4, .72 / Math.sqrt(density)); for (let n = 1; n < array.length; n += 3) array[n] *= k })
  }
  // What is drawn is `drawn`. The spider itself stays out of the scene and only moves.
  const drawn = fuse(spider, mould, hairs); drawn.group.traverse(o => { o.layers.set(LAYER) }); scene.add(drawn.group)
  const start = new V(), end = new V(), offset = new V()
  const open = (a, b) => ghost.open(start.fromArray(a), end.fromArray(b))
  const me = {id, name, colour: -1, spider, drawn: drawn.group, hairs, track: createTrack(open), pose: null, pos: ghost.pos, mouth: new V(), facing: new T.Quaternion(), shown: false, worn: 0, eating: false, climb: 0, hung: 0, size: 1}, whole = spider.root.scale.x
  function paint(n) {
    if (n === me.colour) return; me.colour = n; const kind = me.kind = coat(n), [skin, rough, metal] = kind.skin
    hairs.forEach((g, i) => { const {tint} = g.attributes; if (!dye(kind, g, tint.array)) tint.array.set(first[i]); tint.needsUpdate = true })
    spider.hide.color.set(skin); spider.hide.roughness = rough; spider.hide.metalness = metal; spider.pale.color.set(skin).multiplyScalar(1.6); spider.jaw.color.set(kind.jaws); drawn.dye()
  }
  paint(colour)
  const velocity = new V(), seat = createSeat(), sphere = new T.Sphere(new V(), .02); let owed = 0, turn = id, fresh = true, was = false
  // The displayed center is updated even on a skipped animation frame.
  // Keep me.pos in relay coordinates for combat and silk.
  const adjusted = me.display = new V()
  const lean = new T.Quaternion(); let footing = null, height = 0, laid = 0
  // `frustum` and `eye` say what can be seen; what cannot is not worked out. For `dots` and `space` see detail().
  function update(dt, now, frustum, eye, dots = 1100, space = 1, lines = [], carrying = false, local = null, sample = me.track.at(now), member = null) {
    const p = me.pose = sample, {root} = spider
    if (!p?.here) return hide()
    ghost.pos.fromArray(p.at)
    adjusted.copy(ghost.pos)
    // Its own kitchen may have no towel on the table. Here it walks on it all the same.
    offset.copy(UP).applyQuaternion(lean.fromArray(p.q))
    const more = p.mode === 'ground' ? lift(p.at[0] - offset.x * R, p.at[1] - offset.y * R, p.at[2] - offset.z * R) : 0
    laid = fresh ? more : laid + (more - laid) * (1 - Math.exp(-dt * 18)); adjusted.y += laid
    if (member?.slot && member.tower) {
      const base = member.tower[0]
      // Follow turns at once, but let the upper spiders settle down into a
      // departing rider's place at the same speed as on their own screens.
      const goal = RISE * member.slot
      height = footing === base ? height + clamp(goal - height, -.19 * dt, .25 * dt) : goal
      footing = base
      offset.copy(base.pos).addScaledVector(base.up, height)
      adjusted.lerp(offset, smoothstep(p.flight, .04, .94))
      if (!ghost.open(ghost.pos, adjusted) || !ghost.open(base.pos, adjusted)) adjusted.copy(ghost.pos)
    } else if (p.mode === 'ground' && p.support && !p.cut && local?.mode === 'ground' && !local.backStep && !local.down) {
      offset.fromArray(p.support).sub(local.pos)
      if (offset.lengthSq() < .16 ** 2) {
        adjusted.addScaledVector(offset, -smoothstep(p.flight, .04, .9))
        if (!ghost.open(ghost.pos, adjusted)) adjusted.copy(ghost.pos)
      }
    }
    if (!member?.slot) footing = null
    const far = eye.distanceTo(adjusted); sphere.center.copy(adjusted); me.shown = true; root.visible = drawn.group.visible = me.size > .02 && (far < NEAR || frustum.intersectsSphere(sphere))
    owed += dt; const every = carrying || p.mode === 'ground' && p.flight > 0 ? 1 : p.riding ? 1 + (far > NEAR) : 1 + thrift + (far > NEAR) + (far > WIDE), back = root.visible && !was; was = root.visible
    // Keep a spider outside the camera attached to visible silk. Always
    // release its load when the spider leaps or loses its strand.
    if (!fresh && !p.cut && !back && (!root.visible || ++turn % every)) {
      if (me.riding || p.riding) {
        ghost.up.set(0, 1, 0).applyQuaternion(root.quaternion.fromArray(p.q))
        me.riding = seat.ride(dt, p, riderLine(lines, p, ghost, me.riding?.line), ghost)
      }
      return
    }
    root.scale.setScalar(whole * Math.max(.02, me.size)); root.position.copy(adjusted); root.quaternion.fromArray(p.q); ghost.up.set(0, 1, 0).applyQuaternion(root.quaternion); ghost.forward.set(0, 0, 1).applyQuaternion(root.quaternion)
    me.worn = drawn.show(detail(far, dots, space), far < close) // feelers, fangs and the small eyes are not drawn from afar
    if (me.flat && !p.flat) { spider.whole(); fresh = true } drawn.squash(me.flat = !!p.flat) // back for another life
    if (me.beaten && !p.beaten) { spider.calm(); fresh = true } me.beaten = !!p.beaten
    if (fresh || p.cut || owed > .3 || me.size < 1) { root.updateMatrixWorld(true); if (!p.beaten) spider.plant(ghost.surface); fresh = false } // one that lies on its back has no use for the ground
    // The wind in the fur and how far it stands up are shared by every coat. They belong to the player's own spider.
    const air = wind.value.clone(), up = puff.value, ground = p.mode === 'ground' || p.mode === 'push'
    me.hung = p.mode === 'reel' ? me.hung + owed : 0; const climbs = me.hung > CATCH; // it hangs for a moment first
    me.climb += ((climbs ? 1 : 0) - me.climb) * (1 - Math.exp(-owed * (climbs ? 14 : 20)))
    // Never move the collision target to the strand: the strand bends to the body.
    const sway = riderLine(lines, p, ghost, me.riding?.line); me.riding = seat.ride(dt, p, sway, ghost); const feel = me.riding ? null : seat.feel(owed, p, sway, ghost)
    spider.update(Math.min(.1, owed), {backStep: p.mode === 'ground' ? Math.min(1, p.flight || 0) : 0, riding: me.riding, feel, grounded: ground, push: p.mode === 'push', flight: p.flight, near: ground ? 0 : smoothstep(p.flight, .58, .95), velocity: velocity.fromArray(p.vel), surface: ghost.foothold, open: far < close && !p.beaten ? ghost.open : null, climb: me.climb, crouch: p.crouch, ready: p.ready, squash: p.flat ? 1 : 0, hold: me.eating ? 1 : 0, wave: p.wave ? 1 : 0, threat: p.threat ? 1 : 0, hurt: p.hurt ? 1 : 0, beaten: p.beaten ? 1 : 0, sparing: true})
    wind.value.copy(air); puff.value = up; owed = 0; root.updateMatrixWorld(true); drawn.pose(); hold()
  }
  // Ready for somebody else, who comes in by growing.
  function rest() { hide(); if (me.flat) spider.whole(); drawn.squash(false); spider.calm(); Object.assign(me, {track: createTrack(open), pose: null, flat: false, beaten: false, eating: false, climb: 0, hung: 0, size: 0}) }
  function hide() { footing = null; seat.clear(); me.riding = null; me.shown = spider.root.visible = drawn.group.visible = false; fresh = true }
  function hold() { me.mouth.set(0, -3.3, 9.9).applyMatrix4(spider.head.matrixWorld); spider.head.getWorldQuaternion(me.facing) }
  hide(); return Object.assign(me, {paint, update, hide, rest})
}

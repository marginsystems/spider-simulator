// The other spiders: the real body and gait, with a thinner coat of thicker hairs, each dressed as another kind of jumping spider.
import * as T from 'three'
import {createSpider} from '../spider.js'
import {createPlayer, CATCH} from '../player.js'
import {wind, puff, alike} from '../hair.js'
import {createTrack} from './track.js'
import {COATS, coat, dye} from '../coats.js'

const V = T.Vector3, {smoothstep, clamp} = T.MathUtils, still = new Proxy({}, {get: () => () => {}})
export const COLOURS = COATS.map(c => c.ring), shade = n => coat(n).ring // 1 to 12, the easiest to tell apart first; 0 has not picked one yet
export const LAYER = 4 // the camera sees it, the small camera that films what the eyes reflect does not
const NEAR = .16, WIDE = .62 // m: closer than this a rival is drawn whole and worked out every frame; further than this with a fifth of its coat, every third

function coats(root) { const all = new Set(); root.traverse(o => { if (o.geometry?.isInstancedBufferGeometry) all.add(o.geometry) }); return [...all] }
// Hairs come in the order they were grown, from head to toe. Shuffled, any first part of them is a whole coat, only thinner.
function shuffle(g, random) {
  const list = Object.values(g.attributes).filter(a => a.isInstancedBufferAttribute), swap = new Float32Array(3)
  for (let i = g.instanceCount - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); for (const {array} of list) { swap.set(array.subarray(i * 3, i * 3 + 3)); array.copyWithin(i * 3, j * 3, j * 3 + 3); array.set(swap, j * 3) } }
}

const moulds = new Map() // what all with the same coat share: its hairs, and their natural tint

// `thrift` is for phones: a thinner coat, and never worked out more than every second frame.
// A live one follows its `track`. A recorded one is given the reel of its round instead.
export function createRival({scene, bvh, id, name, colour = 0, thrift = false}) {
  const density = thrift ? .09 : .16, close = NEAR * (thrift ? .7 : 1.6)
  const known = moulds.get(density), mould = known || {hairs: [], tints: []}, spider = alike(mould.hairs, () => createSpider({density, seed: 7 + id})), ghost = createPlayer(bvh, still), geometries = coats(spider.root), full = geometries.map(g => g.instanceCount), first = mould.tints
  let s = id * 7919 + 1; const random = () => (s = s * 16807 % 2147483647) / 2147483647
  if (!known) {
    moulds.set(density, mould)
    geometries.forEach((g, i) => { shuffle(g, random); first[i] = g.attributes.tint.array.slice(); const {array} = g.attributes.shape, k = Math.min(2.4, .72 / Math.sqrt(density)); for (let n = 1; n < array.length; n += 3) array[n] *= k })
  }
  spider.root.traverse(o => { o.layers.set(LAYER) }); spider.root.visible = false; scene.add(spider.root)
  const me = {id, name, colour: -1, spider, track: createTrack(), pose: null, pos: ghost.pos, mouth: new V(), facing: new T.Quaternion(), shown: false, eating: false, climb: 0, hung: 0, size: 1}, whole = spider.root.scale.x
  function paint(n) {
    if (n === me.colour) return; me.colour = n; const kind = me.kind = coat(n), [skin, rough, metal] = kind.skin
    geometries.forEach((g, i) => { const {tint} = g.attributes; if (!dye(kind, g, tint.array)) tint.array.set(first[i]); tint.needsUpdate = true })
    spider.hide.color.set(skin); spider.hide.roughness = rough; spider.hide.metalness = metal; spider.pale.color.set(skin).multiplyScalar(1.6); spider.jaw.color.set(kind.jaws)
  }
  paint(colour)
  // Only the solid parts throw a shadow. Feelers, fangs and the small eyes are not drawn from afar.
  const solid = [spider.head, spider.tail, ...spider.legs.flatMap(l => l.bones)].map(g => g.children[0]), body = new Set([spider.head, spider.tail, ...spider.legs.flatMap(l => l.bones)].flatMap(g => g.children.slice(0, 2))), fine = []
  spider.root.traverse(o => { if (!o.isMesh) return; o.castShadow = solid.includes(o); if (!body.has(o) && !(o.material === spider.eyes && o.geometry.parameters.radius > 1)) fine.push(o) })
  const velocity = new V(), sphere = new T.Sphere(new V(), .02); let owed = 0, turn = id, fresh = true, was = false
  // `frustum` and `eye` say what can be seen; what cannot is not worked out.
  function update(dt, now, frustum, eye) {
    const p = me.pose = me.track.at(now), {root} = spider
    if (!p?.here) return hide()
    ghost.pos.fromArray(p.at); const far = eye.distanceTo(ghost.pos); sphere.center.copy(ghost.pos); me.shown = true; root.visible = me.size > .02 && (far < NEAR || frustum.intersectsSphere(sphere))
    owed += dt; const every = 1 + thrift + (far > NEAR) + (far > WIDE), back = root.visible && !was; was = root.visible
    if (!fresh && !p.cut && !back && (!root.visible || ++turn % every)) return
    root.scale.setScalar(whole * Math.max(.02, me.size)); root.position.copy(ghost.pos); root.quaternion.fromArray(p.q); ghost.up.set(0, 1, 0).applyQuaternion(root.quaternion); ghost.forward.set(0, 0, 1).applyQuaternion(root.quaternion)
    for (const o of fine) o.visible = far < close
    const part = clamp(1 - .8 * smoothstep(far, NEAR, WIDE), .2, 1); geometries.forEach((g, i) => { g.instanceCount = Math.ceil(full[i] * part) })
    if (me.flat && !p.flat) { spider.whole(); fresh = true } me.flat = p.flat // back for another life
    if (me.beaten && !p.beaten) { spider.calm(); fresh = true } me.beaten = !!p.beaten
    if (fresh || p.cut || owed > .3 || me.size < 1) { root.updateMatrixWorld(true); if (!p.beaten) spider.plant(ghost.surface); fresh = false } // one that lies on its back has no use for the ground
    // The wind in the fur and how far it stands up are shared by every coat. They belong to the player's own spider.
    const air = wind.value.clone(), up = puff.value, ground = p.mode === 'ground' || p.mode === 'push'
    me.hung = p.mode === 'reel' ? me.hung + owed : 0; const climbs = me.hung > CATCH; // it hangs for a moment first
    me.climb += ((climbs ? 1 : 0) - me.climb) * (1 - Math.exp(-owed * (climbs ? 14 : 20)))
    spider.update(Math.min(.1, owed), {grounded: ground, push: p.mode === 'push', flight: p.flight, near: ground ? 0 : smoothstep(p.flight, .58, .95), velocity: velocity.fromArray(p.vel), surface: ghost.foothold, open: far < close && !p.beaten ? ghost.open : null, climb: me.climb, crouch: p.crouch, ready: p.ready, squash: p.flat ? 1 : 0, hold: me.eating ? 1 : 0, wave: p.wave ? 1 : 0, threat: p.threat ? 1 : 0, hurt: p.hurt ? 1 : 0, beaten: p.beaten ? 1 : 0})
    wind.value.copy(air); puff.value = up; owed = 0; root.updateMatrixWorld(true); hold()
  }
  // Ready for somebody else, who comes in by growing.
  function rest() { hide(); if (me.flat) spider.whole(); spider.calm(); Object.assign(me, {track: createTrack(), pose: null, flat: false, beaten: false, eating: false, climb: 0, hung: 0, size: 0}) }
  function hide() { me.shown = spider.root.visible = false; fresh = true }
  function hold() { me.mouth.set(0, -3.3, 9.9).applyMatrix4(spider.head.matrixWorld); spider.head.getWorldQuaternion(me.facing) }
  return Object.assign(me, {paint, update, hide, rest})
}

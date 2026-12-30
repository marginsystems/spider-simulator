import * as T from 'three'
import {bottleFly, bottleSkin, bottleWing, UNIT} from './bottle.js'
import {rigid, jointed, bottleShadow, PARTS} from './bottle.js'
import {createMoves, doing, dice, start, WALK, STAND} from './fly-moves.js'
import {heard} from './audio.js'
import {REMIX} from './remix.config.js'
const V = T.Vector3, own = REMIX.flies
export const SEAT = UNIT * 2 // from where a fly stands to its middle, m
export function createFlies(scene, bvh, count = own.count) {
  const model = bottleFly(), skin = bottleSkin(), wing = bottleWing()
  const shape = model.jointed ? model : rigid(model), shade = bottleShadow(), hide = jointed(skin), around = new T.Sphere(new V(0, 0, -.6), 6), still = new T.Matrix4()
  let held = 0, met = 0; const flies = [], a = new V(), b = new V(), back = new V(), here = new V(), ray = new T.Ray(), DOWN = new V(0, -1, 0), pose3 = new T.Euler(0, 0, 0, 'YXZ')
  for (let i = 0; i < count; i++) {
    // A fly is one shape with 32 parts. Where they are stands in a small picture of its own, which is filled in just before it is drawn.
    const g = new T.Group(), bones = new T.Skeleton(Array.from({length: PARTS}, () => new T.Bone()), Array(PARTS).fill(still)).computeBoneTexture(); bones.update = () => {}
    const part = (geo, mat = hide) => { const m = new T.SkinnedMesh(geo, mat); m.bind(bones, still); m.boundingSphere = around; m.castShadow = m.receiveShadow = mat === hide; m.customDepthMaterial = shade; m.onBeforeRender = m.onBeforeShadow = () => stand(flies[i]); g.add(m); return m }, all = {onBeforeRender(r, s, eye) { stand(flies[i]); shape.body.setDrawRange(0, bristly(flies[i], eye) ? Infinity : shape.solid) }, onBeforeShadow() { stand(flies[i]); shape.body.setDrawRange(0, shape.solid) }}
    Object.assign(part(shape.body), shape.solid && all); if (shape.wings !== false) for (const mat of wing.sides) part(wing.geometry, mat); const blur = part(wing.beat.geometry, wing.beat.material)
    g.scale.setScalar(UNIT); g.traverse(o => o.frustumCulled = false); scene.add(g) // see `met`
    flies.push({g, bones, blur, moves: start(), flight: 0, last: 1, due: 0, sat: 9, spell: -1, calm: false, step: new V(), goal: new V(), bank: 0, spread: 0, tilt: new T.Quaternion(), grabbed: new V(), grip: new T.Quaternion(), up: new V(0, 1, 0), home: new V(), from: new V(), arch: 0, time: 1, fled: false, pos: new V(), prev: new V(), trip: 1, stay: 0, alarm: 0, held: 0, yaw: 0, turn: 0, pitch: 0, phase: i * 2.17, alive: true, wait: 0, pop: 0, size: 1, index: i})
  }
  // They are heard from where they are seen. The six lenses of a reflection belong to a parent, the player's does not.
  heard.flies = flies; scene.onBeforeRender = (renderer, scene, camera) => { if (!camera.parent) heard.ear.copy(camera.matrixWorld) }
  // Somewhere level to sit: the table, a croissant, the top of a book.
  let clear = null, room = .13 // nobody sits this close to where the menu films the spider, or to where a round begins
  function seat(f, away, goal) {
    if (goal) { f.home.fromArray(goal.home); f.up.fromArray(goal.up); f.stay = 7; f.alarm = 0; return }
    a.copy(f.home); if (away) back.subVectors(f.from, away).setY(0)
    for (let t = 0; t < 40; t++) {
      ray.origin.set((Math.random() - .5) * 1.6, .32, (Math.random() - .5) * .86); ray.direction.copy(DOWN); const h = bvh.raycastFirst(ray, T.DoubleSide)
      if (!h || h.distance < .03 || h.point.y < -.01 || Math.abs(h.face.normal.y) < .55) continue
      f.up.copy(h.face.normal); if (f.up.y < 0) f.up.negate(); a.copy(h.point).addScaledVector(f.up, SEAT); if (away && t < 30 && (a.distanceTo(away) < .3 || f.fled && b.subVectors(a, f.from).dot(back) < 0) || clear && a.distanceTo(clear) < room) continue
      if (flies.some(o => o !== f && o.alive && o.home.distanceTo(a) < .1)) continue
      break
    }
    f.home.copy(a); f.stay = own.staySeconds + Math.random() * 9; f.alarm = 0
  }
  // A round begins with one in plain sight: a short walk ahead, down on the table, with room for a leap all the way,
  // which is beside the apple. The round begins looking at it, so it is there on a narrow screen too. It stays a while.
  let shy = own.shy // how easily they startle: less so until the first catch of someone's first round
  // `wide` is for somebody in the middle of things, who may stand in a corner: then it may also be further off, or to the side.
  function ahead({from, look}, wide = false) {
    const straight = Math.atan2(look.x, look.z)
    for (let n = 0; n < (wide ? 100 : 60); n++) {
      const more = n >= 60, way = straight + (Math.random() - .5) * (more ? 3.2 : 1.7), far = .14 + Math.random() * (more ? .16 : .05)
      a.set(from.x + Math.sin(way) * far, .3, from.z + Math.cos(way) * far); ray.origin.copy(a); ray.direction.copy(DOWN); const h = bvh.raycastFirst(ray, T.DoubleSide); if (!h || Math.abs(h.point.y) > .002) continue
      a.copy(h.point).y += SEAT; let free = true
      for (const y of [.004, .03]) { ray.origin.copy(from); ray.origin.y += y; const d = ray.direction.subVectors(a, ray.origin).length(); ray.direction.divideScalar(d); const s = bvh.raycastFirst(ray, T.DoubleSide); if (s && s.distance < d - .004) free = false } // for the spider, and for the lens above it
      for (let k = .1; k < 1.15 && free; k += .05) { here.lerpVectors(from, a, k).setY(.02); const near = bvh.closestPointToPoint(here); if (near && near.distance < .019) free = false } // the table itself is 2 cm below
      if (free) return a
    }
    return null
  }
  function greet(f, first) { if (!ahead(first)) return false; f.home.copy(a); f.pos.copy(a); f.prev.copy(a); f.up.copy(UP); f.tilt.identity(); f.stay = 45; f.calm = true; return true }
  const face = new T.Quaternion(), UP = new V(0, 1, 0), ACROSS = new T.Quaternion().setFromEuler(new T.Euler(.15, 1.45, 0, 'YXZ'))
  // With a `goal`, {home, up}, it goes there and nowhere else.
  function place(f, goal) { seat(f, null, goal); f.pos.copy(f.home); f.prev.copy(f.home); f.alive = true; f.trip = f.pop = 1; f.held = 0; f.yaw = Math.random() * 6.28; f.turn = f.yaw; f.pitch = 0; f.tilt.setFromUnitVectors(UP, f.up); f.step.set(0, 0, 0); f.goal.set(0, 0, 0); f.sat = 9; f.calm = false; f.moves.fresh = true; f.g.visible = true }
  // Where a fly is when this much of its trip is over, from 0 to 1. A startled one is off in a tenth of a second, the others gather speed.
  function way(f, trip, out) {
    const u = 1.05 * trip * trip / (trip + .05), k = f.fled ? 1 - (1 - u) * (1 - u) : trip * trip * (3 - 2 * trip), w = Math.sin(Math.PI * k), t = trip * f.time * 5 + f.phase
    out.lerpVectors(f.from, f.home, k); out.y += w * f.arch; out.x += Math.sin(t) * w * .02; out.z += Math.cos(t * 1.3) * w * .02; return out
  }
  // Flies go over things and round them: the lowest arch with nothing in the way, if there is one.
  // At the edge of the table a startled one may have nowhere to go but back over the spider, `shun`. Then it goes up first:
  // a way that sets out towards the spider is as good as blocked.
  const ARCHES = [.07, .12, .19, .28, .4], STEEP = [...ARCHES, .6, .9], PIECES = 28 // with half as many, one flight in 130 cut through the rim of something
  function open(f, shun) {
    for (f.arch of shun ? STEEP : ARCHES) {
      f.time = .7 + (f.from.distanceTo(f.home) + f.arch - ARCHES[0]) * 1.1; a.copy(f.from); let free = true
      if (shun && way(f, .01, here).sub(f.from).normalize().dot(b.subVectors(shun, f.from).normalize()) > .3) continue
      for (let i = 1; i <= PIECES && free; i++) {
        way(f, i / PIECES, here); const d = ray.direction.subVectors(here, a).length(); ray.origin.copy(a); ray.direction.divideScalar(d || 1); a.copy(here)
        const h = bvh.raycastFirst(ray, T.DoubleSide); free = !h || h.distance > d
      }
      if (free) return true
    }
    return false
  }
  // Boxed in, a fly stays where it is and tries again later. Only a startled one squeezes out regardless.
  function leave(f, spider, fled = false, goal = null) {
    // It may have walked a little way since it came down. It starts from there, also when the flight is reckoned from where it landed.
    const up = f.up.clone(), was = f.home.clone(); f.step.add(f.home).sub(f.pos); if (f.step.length() > UNIT * 8) f.step.set(0, 0, 0); f.from.copy(f.pos); f.fled = fled; f.trip = 0; for (let n = 0; n < (goal ? 1 : fled ? 10 : 6); n++) { seat(f, spider, goal); if (open(f, fled ? spider : null)) return }
    if (!fled) { f.home.copy(was); f.up.copy(up); f.step.add(f.from).sub(was); f.goal.copy(f.step); f.trip = 1; f.stay = 1 + Math.random() * 2 }
  }
  // A new fly comes in from the room, high and well off the table.
  function arrive(f, goal) {
    place(f, goal); f.fled = false; f.pop = f.trip = 0; let free = false
    for (let n = 0; n < 8 && !free; n++) { if (n) seat(f, null, goal); const t = Math.random() * 6.28; f.from.set(Math.cos(t) * 1.35, .3 + Math.random() * .25, Math.sin(t)); free = open(f) }
    f.pos.copy(f.from); f.prev.copy(f.from); if (!free) { f.alive = false; f.wait = .3 }
  }
  // A few steps to the side while it sits, on level ground with nothing in the way: where to, seen from where it landed.
  function stroll(f, n) {
    const far = (1.7 + 2.3 * dice(f, n, 1)) * UNIT, w = dice(f, n, 2) * 6.283; b.set(Math.cos(w) * far, 0, Math.sin(w) * far).applyQuaternion(face.setFromUnitVectors(UP, f.up)); let high = 0
    for (const k of [1 + 3.2 * UNIT / far, 1]) { ray.origin.copy(f.home).addScaledVector(b, k).addScaledVector(f.up, SEAT); ray.direction.copy(f.up).negate(); const h = bvh.raycastFirst(ray, T.DoubleSide); if (!h || Math.abs(h.distance - SEAT * 2) > UNIT * .5 || Math.abs(h.face.normal.dot(f.up)) < .93) return; high = SEAT * 2 - h.distance }
    here.copy(f.home).add(b); const d = ray.direction.subVectors(here, f.pos).length(); if (d < UNIT) return; ray.origin.copy(f.pos); ray.direction.divideScalar(d); const h = bvh.raycastFirst(ray, T.DoubleSide); if (!h || h.distance > d + UNIT * 3.5) f.goal.copy(b).addScaledVector(f.up, high)
  }
  const flat = new T.Quaternion(), ahead2 = new V()
  function walk(f, dt, time, d) {
    const {n, t, act} = doing(f, time), spell = n * 2 + (t > 1.35 ? 1 : 0)
    if (f.spell !== spell) { f.spell = spell; if (f.sat > .5 && f.alarm < .1 && d > .045) { if (act === WALK && !f.calm) stroll(f, spell); else if (act === STAND || act === WALK) f.yaw += (dice(f, spell, 3) - .5) * 2.6 } }
    // First it turns, then it runs, and then it stops short.
    ahead2.subVectors(f.goal, f.step); const left = ahead2.length(); if (left < UNIT * .02 || f.alarm > .15) { if (left) f.goal.copy(f.step); return }
    b.copy(ahead2).applyQuaternion(flat.copy(f.tilt).invert()); if (left > UNIT * .3) f.yaw = Math.atan2(b.x, b.z); const off = Math.abs(Math.atan2(Math.sin(f.yaw - f.turn), Math.cos(f.yaw - f.turn)))
    f.step.addScaledVector(ahead2, Math.min(1, dt * Math.min(9, 13 * UNIT / left)) * (left > UNIT * .3 ? 1 - T.MathUtils.smoothstep(off, .2, .8) : 1))
  }
  // Moves a point on to the ground below it. In the open air it stays where it is.
  const ground = (p, up, unit) => { ray.origin.copy(p).addScaledVector(up, unit * 1.5); ray.direction.copy(up).negate(); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h && h.distance < unit * 2.7) p.copy(h.point) }
  // Its bristles are 0.03 mm wide. Once one is thinner than a tenth of a pixel they are left out, and in the shadow always.
  const eyes = new V(), bristly = (f, eye) => eyes.setFromMatrixPosition(eye.matrixWorld).distanceTo(f.g.position) < .17 * eye.projectionMatrix.elements[5]
  const pose = createMoves(ground); let clock = 0
  function stand(f) { if (!f.due) return; pose(f, f.due, clock, shape, f.bones.boneMatrices, f.open); f.bones.boneTexture.needsUpdate = true; f.due = 0 }
  // `spider.speed` matters: running at a fly scares it, creeping up does not, but sitting right next to it for half a second does.
  function update(dt, time, spider, {airborne, speed, mouth, quat}, onCatch, onScare) {
    let near = null, nearest = Infinity; held = 0; clock = time
    // All are drawn once, seen or not, so the graphics card has met them. After that only those in the picture are, each is up to 27,000 triangles.
    if (met < 2 && ++met === 2) for (const f of flies) f.g.traverse(o => o.frustumCulled = true)
    for (const f of flies) {
      f.due += dt; f.open = dt * 628 // of a beat, in radians, while a shutter would be open: half the time between two pictures
      f.blur.visible = shape.wings !== false && f.spread > .3
      if (f.held > .18) held = 1
      if (f.held > 0) { // the jaws close on it over 45 ms, then it is carried crosswise
        f.held -= dt; f.g.visible = f.held > 0; f.grab = Math.min(1, f.grab + dt / .045); const k = f.grab * f.grab * (3 - 2 * f.grab), last = Math.min(1, f.held / .18)
        face.copy(quat).multiply(ACROSS); f.g.quaternion.slerpQuaternions(f.grip, face, k); f.g.position.lerpVectors(f.grabbed, a.copy(mouth).addScaledVector(b.set(0, .6, -1).applyQuaternion(quat), (1 - last) * .003), k); f.g.scale.setScalar(UNIT * (.35 + .65 * last))
        f.spread *= Math.exp(-dt * 40); if (f.held > 0) continue
      }
      if (!f.alive) { f.wait -= dt; if (f.wait <= 0) arrive(f); if (!f.alive) { f.g.visible = false; continue } }
      f.pop = Math.min(1, f.pop + dt * 2.6); f.prev.copy(f.pos)
      const flying = f.trip < 1; if (f.trip < f.last - .2) f.flight++; f.last = f.trip // a new one, also when the shared kitchen sets it going
      if (flying) {
        f.trip = Math.min(1, f.trip + dt / f.time); f.sat = 0; f.calm = false; f.goal.set(0, 0, 0); f.step.multiplyScalar(Math.exp(-dt * 14)); way(f, f.trip, f.pos).add(f.step)
      } else if ((f.sat += dt, f.stay -= dt) < 0) leave(f, spider)
      else { walk(f, dt, time, f.pos.distanceTo(spider)); f.pos.copy(f.home).add(f.step) }
      b.subVectors(f.pos, spider); const d = b.length()
      if (d < nearest) { nearest = d; near = f }
      if (d < (airborne ? own.reach : .014)) { f.alive = false; for (const o of flies) if (o.held > .18) o.held = .18; f.held = 1.7; f.grab = 0; f.grabbed.copy(f.g.position); f.grip.copy(f.g.quaternion); f.wait = own.backSeconds + Math.random() * 1.2; shy = own.shy; onCatch(f.pos, f); continue }
      if (!flying && !airborne) {
        f.alarm = Math.max(0, f.alarm + dt * (d < own.hears && speed > .06 ? (1 - d / .15) * 5 * shy : d < .035 ? 2 * shy : -.8))
        if (f.alarm > 1) { leave(f, spider, true); onScare() }
      }
      f.g.scale.setScalar(UNIT * f.pop); f.g.position.copy(f.pos)
      if (flying) { a.subVectors(f.pos, f.prev); if (a.lengthSq() > 1e-10) f.yaw = Math.atan2(a.x, a.z) }
      // On its feet it cannot turn faster than they can follow. In the air it leans into the turn.
      const round = Math.atan2(Math.sin(f.yaw - f.turn), Math.cos(f.yaw - f.turn)), swing = round * (1 - Math.exp(-dt * 14)), most = flying ? 9 : 7.5 * dt; f.turn += Math.max(-most, Math.min(most, swing)); f.pitch += ((flying ? -.25 : 0) - f.pitch) * (1 - Math.exp(-dt * 12)); f.bank += ((flying ? Math.max(-.5, Math.min(.5, -round * .9)) : 0) - f.bank) * (1 - Math.exp(-dt * 12))
      f.tilt.slerp(face.setFromUnitVectors(UP, flying && f.trip < .88 ? UP : f.up), 1 - Math.exp(-dt * 11)); f.g.quaternion.copy(f.tilt).multiply(face.setFromEuler(pose3.set(f.pitch, f.turn, f.bank)))
      // About 200 beats a second. They open at once and fold more slowly.
      const goal = flying ? 1 : f.alarm * .25; f.spread += (goal - f.spread) * (1 - Math.exp(-dt * (goal > f.spread ? 26 : 13)))
    }
    return {near, nearest}
  }
  return {flies, update, place, leave, arrive, ahead, holding: () => held, reset(spot = null, first = null) { clear = first ? first.from : spot; room = first ? .22 : .13; shy = first?.shy ?? own.shy; flies.forEach(f => { f.alive = false; f.held = 0; f.spell = -1 }); held = 0; let greeted = false; flies.forEach((f, i) => { place(f); if (!i && first) greeted = greet(f, first) }); clear = spot; room = .13; return first && greeted ? flies[0] : null }}
}

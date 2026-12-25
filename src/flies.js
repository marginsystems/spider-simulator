import * as T from 'three'
import {bottleFly, bottleSkin, bottleWing, UNIT} from './bottle.js'
import {heard} from './audio.js'
import {REMIX} from './remix.config.js'
const V = T.Vector3, own = REMIX.flies
export function createFlies(scene, bvh, count = own.count) {
  const model = bottleFly(), skin = bottleSkin(), wing = bottleWing()
  let held = 0, met = 0; const flies = [], a = new V(), b = new V(), back = new V(), here = new V(), ray = new T.Ray(), DOWN = new V(0, -1, 0), SEAT = UNIT * 2, pose = new T.Euler(0, 0, 0, 'YXZ')
  for (let i = 0; i < count; i++) {
    const g = new T.Group(), part = (geo, mat = skin) => { const m = new T.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = mat === skin; return m }
    g.add(part(model.body)); const arms = model.fronts.map((geo, k) => { const m = part(geo); m.position.copy(model.hips[k]); g.add(m); return m })
    const wings = [1, -1].map(s => { const side = new T.Group(), w = new T.Group(); for (const mat of wing.sides) { const m = part(wing.geometry, mat); m.castShadow = false; w.add(m) } side.scale.x = s; w.position.set(.42, .5, -.25); w.rotation.order = 'YXZ'; side.add(w); g.add(side); return w })
    g.scale.setScalar(UNIT); g.traverse(o => o.frustumCulled = false); scene.add(g) // see `met`
    flies.push({g, wings, arms, spread: 0, wash: 0, tilt: new T.Quaternion(), grabbed: new V(), grip: new T.Quaternion(), up: new V(0, 1, 0), home: new V(), from: new V(), arch: 0, time: 1, fled: false, pos: new V(), prev: new V(), trip: 1, stay: 0, alarm: 0, held: 0, dart: 0, yaw: 0, phase: i * 2.17, alive: true, wait: 0, pop: 0, size: 1, index: i})
  }
  // They are heard from where they are seen. The six lenses of a reflection belong to a parent, the player's does not.
  heard.flies = flies; scene.onBeforeRender = (renderer, scene, camera) => { if (!camera.parent) heard.ear.copy(camera.matrixWorld) }
  // Somewhere level to sit: the table, a croissant, the top of a book.
  let clear = null, room = .13 // nobody sits this close to where the menu films the spider, or to where a round begins
  function seat(f, away, goal) {
    if (goal) { f.home.fromArray(goal.home); f.up.fromArray(goal.up); f.stay = 7; f.alarm = 0; f.dart = 1 + Math.random() * 3; return }
    a.copy(f.home); if (away) back.subVectors(f.from, away).setY(0)
    for (let t = 0; t < 40; t++) {
      ray.origin.set((Math.random() - .5) * 1.6, .32, (Math.random() - .5) * .86); ray.direction.copy(DOWN); const h = bvh.raycastFirst(ray, T.DoubleSide)
      if (!h || h.distance < .03 || h.point.y < -.01 || Math.abs(h.face.normal.y) < .55) continue
      f.up.copy(h.face.normal); if (f.up.y < 0) f.up.negate(); a.copy(h.point).addScaledVector(f.up, SEAT); if (away && t < 30 && (a.distanceTo(away) < .3 || f.fled && b.subVectors(a, f.from).dot(back) < 0) || clear && a.distanceTo(clear) < room) continue
      if (flies.some(o => o !== f && o.alive && o.home.distanceTo(a) < .1)) continue
      break
    }
    f.home.copy(a); f.stay = own.staySeconds + Math.random() * 9; f.alarm = 0; f.dart = 1 + Math.random() * 3
  }
  // A round begins with one in plain sight: a short walk ahead, down on the table, with room for a leap all the way,
  // which is beside the apple. The round begins looking at it, so it is there on a narrow screen too. It stays a while.
  let shy = own.shy // how easily they startle: less so until the first catch of someone's first round
  function ahead({from, look}) {
    const straight = Math.atan2(look.x, look.z)
    for (let n = 0; n < 60; n++) {
      const way = straight + (Math.random() - .5) * 1.7, far = .14 + Math.random() * .05
      a.set(from.x + Math.sin(way) * far, .3, from.z + Math.cos(way) * far); ray.origin.copy(a); ray.direction.copy(DOWN); const h = bvh.raycastFirst(ray, T.DoubleSide); if (!h || Math.abs(h.point.y) > .002) continue
      a.copy(h.point).y += SEAT; let free = true
      for (const y of [.004, .03]) { ray.origin.copy(from); ray.origin.y += y; const d = ray.direction.subVectors(a, ray.origin).length(); ray.direction.divideScalar(d); const s = bvh.raycastFirst(ray, T.DoubleSide); if (s && s.distance < d - .004) free = false } // for the spider, and for the lens above it
      for (let k = .1; k < 1.15 && free; k += .05) { here.lerpVectors(from, a, k).setY(.02); const near = bvh.closestPointToPoint(here); if (near && near.distance < .019) free = false } // the table itself is 2 cm below
      if (free) return a
    }
    return null
  }
  function greet(f, first) { if (!ahead(first)) return false; f.home.copy(a); f.pos.copy(a); f.prev.copy(a); f.up.copy(UP); f.tilt.identity(); f.stay = 45; return true }
  const face = new T.Quaternion(), UP = new V(0, 1, 0), ACROSS = new T.Quaternion().setFromEuler(new T.Euler(.15, 1.45, 0, 'YXZ'))
  // With a `goal`, {home, up}, it goes there and nowhere else.
  function place(f, goal) { seat(f, null, goal); f.pos.copy(f.home); f.prev.copy(f.home); f.alive = true; f.trip = f.pop = 1; f.held = 0; f.yaw = Math.random() * 6.28; f.turn = f.yaw; f.pitch = 0; f.tilt.setFromUnitVectors(UP, f.up); f.g.visible = true }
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
    const up = f.up.clone(); f.from.copy(f.pos); f.fled = fled; f.trip = 0; for (let n = 0; n < (goal ? 1 : 6); n++) { seat(f, spider, goal); if (open(f, fled ? spider : null)) return }
    if (!fled) { f.home.copy(f.from); f.up.copy(up); f.trip = 1; f.stay = 1 + Math.random() * 2 }
  }
  // A new fly comes in from the room, high and well off the table.
  function arrive(f, goal) {
    place(f, goal); f.fled = false; f.pop = f.trip = 0; let free = false
    for (let n = 0; n < 8 && !free; n++) { if (n) seat(f, null, goal); const t = Math.random() * 6.28; f.from.set(Math.cos(t) * 1.35, .3 + Math.random() * .25, Math.sin(t)); free = open(f) }
    f.pos.copy(f.from); f.prev.copy(f.from); if (!free) { f.alive = false; f.wait = .3 }
  }
  // `spider.speed` matters: running at a fly scares it, creeping up does not, but sitting right next to it for half a second does.
  function update(dt, time, spider, {airborne, speed, mouth, quat}, onCatch, onScare) {
    let near = null, nearest = Infinity; held = 0
    // All are drawn once, seen or not, so the graphics card has met them. After that only those in the picture are, each is 20,000 triangles.
    if (met < 2 && ++met === 2) for (const f of flies) f.g.traverse(o => o.frustumCulled = true)
    for (const f of flies) {
      if (f.held > .18) held = 1
      if (f.held > 0) { // the jaws close on it over 45 ms, then it is carried crosswise
        f.held -= dt; f.g.visible = f.held > 0; f.grab = Math.min(1, f.grab + dt / .045); const k = f.grab * f.grab * (3 - 2 * f.grab), last = Math.min(1, f.held / .18)
        face.copy(quat).multiply(ACROSS); f.g.quaternion.slerpQuaternions(f.grip, face, k); f.g.position.lerpVectors(f.grabbed, a.copy(mouth).addScaledVector(b.set(0, .6, -1).applyQuaternion(quat), (1 - last) * .003), k); f.g.scale.setScalar(UNIT * (.35 + .65 * last))
        f.spread *= Math.exp(-dt * 40); f.wings.forEach(w => w.rotation.set(-.2, 1.2 * (1 - f.spread), .1 + f.spread * .5)); if (f.held > 0) continue
      }
      if (!f.alive) { f.wait -= dt; if (f.wait <= 0) arrive(f); if (!f.alive) { f.g.visible = false; continue } }
      f.pop = Math.min(1, f.pop + dt * 2.6); f.prev.copy(f.pos)
      const flying = f.trip < 1
      if (flying) {
        f.trip = Math.min(1, f.trip + dt / f.time); way(f, f.trip, f.pos)
      } else if ((f.stay -= dt) < 0) leave(f, spider)
      else if ((f.dart -= dt) < 0) { f.dart = 1.2 + Math.random() * 3; f.yaw += (Math.random() - .5) * 2.4 }
      b.subVectors(f.pos, spider); const d = b.length()
      if (d < nearest) { nearest = d; near = f }
      if (d < (airborne ? own.reach : .014)) { f.alive = false; for (const o of flies) if (o.held > .18) o.held = .18; f.held = 1.7; f.grab = 0; f.grabbed.copy(f.g.position); f.grip.copy(f.g.quaternion); f.wait = own.backSeconds + Math.random() * 1.2; shy = own.shy; onCatch(f.pos, f); continue }
      if (!flying && !airborne) {
        f.alarm = Math.max(0, f.alarm + dt * (d < own.hears && speed > .06 ? (1 - d / .15) * 5 * shy : d < .035 ? 2 * shy : -.8))
        if (f.alarm > 1) { leave(f, spider, true); onScare() }
      }
      f.g.scale.setScalar(UNIT * f.pop); f.g.position.copy(f.pos)
      if (flying) { a.subVectors(f.pos, f.prev); if (a.lengthSq() > 1e-10) f.yaw = Math.atan2(a.x, a.z) }
      f.turn += Math.atan2(Math.sin(f.yaw - f.turn), Math.cos(f.yaw - f.turn)) * (1 - Math.exp(-dt * 14)); f.pitch += ((flying ? -.25 : 0) - f.pitch) * (1 - Math.exp(-dt * 12))
      f.tilt.slerp(face.setFromUnitVectors(UP, flying ? UP : f.up), 1 - Math.exp(-dt * 9)); f.g.quaternion.copy(f.tilt).multiply(face.setFromEuler(pose.set(f.pitch, f.turn, 0)))
      // About 200 beats a second. In real time that is a blur, so the wings only stroke once the film slows down.
      f.spread += ((flying ? 1 : f.alarm * .25) - f.spread) * (1 - Math.exp(-dt * 26))
      const beat = Math.sin(time * 1257 + f.phase), rest = 1 - f.spread
      for (const w of f.wings) w.rotation.set(-.12 * rest + f.spread * Math.cos(time * 1257 + f.phase) * .5, 1.12 * rest + .12 * f.spread, .1 * rest + f.spread * (.25 + beat * .95))
      // Between darts a settled fly rubs its front feet clean.
      const busy = !flying && f.alarm < .15 && Math.sin(time * .9 + f.phase * 3) > .1 ? 1 : 0; f.wash += (busy - f.wash) * (1 - Math.exp(-dt * 9))
      f.arms.forEach((m, k) => { const s = k ? -1 : 1; m.rotation.set(-f.wash * (.42 + .13 * Math.sin(time * 31 + k * Math.PI)) + (flying ? .5 : 0), -s * f.wash * .33, 0) })
    }
    return {near, nearest}
  }
  return {flies, update, place, leave, arrive, ahead, holding: () => held, reset(spot = null, first = null) { clear = first ? first.from : spot; room = first ? .22 : .13; shy = first?.shy ?? own.shy; flies.forEach(f => { f.alive = false; f.held = 0 }); held = 0; let greeted = false; flies.forEach((f, i) => { place(f); if (!i && first) greeted = greet(f, first) }); clear = spot; room = .13; return first && greeted ? flies[0] : null }}
}

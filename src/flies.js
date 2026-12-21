import * as T from 'three'
import {lit} from './light.js'
const V = T.Vector3
export function createFlies(scene, bvh, count = 18) {
  const body = lit(new T.MeshPhysicalMaterial({color: 0x1c2a22, roughness: .3, metalness: .5, iridescence: 1, iridescenceIOR: 1.7}))
  const eye = lit(new T.MeshStandardMaterial({color: 0x8c1a10, roughness: .25})), leg = lit(new T.MeshStandardMaterial({color: 0x0c0a09, roughness: .7}))
  const wing = new T.MeshBasicMaterial({color: 0xfff3da, transparent: true, opacity: .2, side: T.DoubleSide, depthWrite: false})
  const ball = new T.SphereGeometry(1, 20, 14), shape = new T.Shape(); shape.moveTo(0, 0); shape.bezierCurveTo(.9, .25, 1.9, .9, 2.9, .5); shape.bezierCurveTo(3.2, -.2, 2, -.75, 0, 0)
  const blade = new T.ShapeGeometry(shape, 10); blade.rotateX(-Math.PI / 2)
  const flies = [], a = new V(), b = new V(), ray = new T.Ray(), DOWN = new V(0, -1, 0), SEAT = .0037
  for (let i = 0; i < count; i++) {
    const g = new T.Group(), add = (geo, mat, x, y, z, sx, sy, sz) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = mat !== wing; g.add(m); return m }
    add(ball, body, 0, 0, 0, .95, .9, 1.15); add(ball, body, 0, -.15, -1.75, .95, .8, 1.5); add(ball, body, 0, 0, 1.35, .78, .7, .55)
    for (const s of [-1, 1]) { add(ball, eye, .5 * s, .16, 1.45, .46, .55, .46); for (let k = 0; k < 3; k++) { const l = add(ball, leg, 1 * s, -.95, .7 - k * .75, .06, .85, .06); l.rotation.z = .6 * s } }
    const wings = [1, -1].map(s => { const w = new T.Group(), m = new T.Mesh(blade, wing); m.scale.set(s * .95, 1, 1.5); m.rotation.y = s * .35; w.position.set(.35 * s, .6, -.2); w.add(m); const m2 = m.clone(); m2.rotation.x = .5; w.add(m2); g.add(w); return w })
    g.scale.setScalar(.00185); g.traverse(o => o.frustumCulled = false); scene.add(g)
    flies.push({g, wings, home: new V(), from: new V(), pos: new V(), prev: new V(), trip: 1, stay: 0, alarm: 0, held: 0, dart: 0, yaw: 0, phase: i * 2.17, alive: true, wait: 0, pop: 0, size: 1, index: i})
  }
  // Somewhere level to sit: the table, a croissant, the top of a book.
  function seat(f, away) {
    a.copy(f.home)
    for (let t = 0; t < 40; t++) {
      ray.origin.set((Math.random() - .5) * 1.6, .32, (Math.random() - .5) * .86); ray.direction.copy(DOWN); const h = bvh.raycastFirst(ray, T.DoubleSide)
      if (!h || h.distance < .03 || h.point.y < -.01 || Math.abs(h.face.normal.y) < .55) continue
      a.copy(h.point); a.y += SEAT; if (away && a.distanceTo(away) < .3 && t < 30) continue
      if (flies.some(o => o !== f && o.alive && o.home.distanceTo(a) < .1)) continue
      break
    }
    f.home.copy(a); f.stay = 7 + Math.random() * 9; f.alarm = 0; f.dart = 1 + Math.random() * 3
  }
  function place(f) { seat(f); f.pos.copy(f.home); f.prev.copy(f.home); f.alive = true; f.trip = 1; f.held = f.pop = 0; f.yaw = Math.random() * 6.28; f.g.rotation.set(0, f.yaw, 0); f.g.visible = true }
  function leave(f, spider) { f.from.copy(f.pos); seat(f, spider); f.trip = 0; f.time = .7 + f.from.distanceTo(f.home) * 1.1 }
  // `spider.speed` matters: running at a fly scares it, creeping up does not, but sitting right next to it for half a second does.
  function update(dt, time, spider, {airborne, speed, mouth, quat}, onCatch, onScare) {
    let near = null, nearest = Infinity
    for (const f of flies) {
      if (f.held > 0) { // carried off in the jaws
        f.held -= dt; f.g.visible = f.held > 0; f.g.position.copy(mouth); f.g.quaternion.copy(quat); f.g.scale.setScalar(.00185 * Math.min(1, f.held * 4)); if (f.held > 0) continue
      }
      if (!f.alive) { f.wait -= dt; if (f.wait <= 0) place(f); else { f.g.visible = false; continue } }
      f.pop = Math.min(1, f.pop + dt * 2.6); f.prev.copy(f.pos)
      const flying = f.trip < 1
      if (flying) {
        f.trip = Math.min(1, f.trip + dt / f.time); const k = f.trip * f.trip * (3 - 2 * f.trip), w = Math.sin(Math.PI * k), t = time * 5 + f.phase
        f.pos.lerpVectors(f.from, f.home, k); f.pos.y += w * .11; f.pos.x += Math.sin(t) * w * .02; f.pos.z += Math.cos(t * 1.3) * w * .02
      } else if ((f.stay -= dt) < 0) leave(f, spider)
      else if ((f.dart -= dt) < 0) { f.dart = 1.2 + Math.random() * 3; f.yaw += (Math.random() - .5) * 2.4 }
      b.subVectors(f.pos, spider); const d = b.length()
      if (d < nearest) { nearest = d; near = f }
      if (d < (airborne ? .026 : .014)) { f.alive = false; f.held = 1.1; f.wait = 2 + Math.random() * 2; onCatch(f.pos); continue }
      if (!flying && !airborne) {
        f.alarm = Math.max(0, f.alarm + dt * (d < .12 && speed > .06 ? (1 - d / .15) * 5 : d < .035 ? 2 : -.8))
        if (f.alarm > 1) { leave(f, spider); onScare() }
      }
      f.g.scale.setScalar(.00185 * f.pop); f.g.position.copy(f.pos)
      if (flying) { a.subVectors(f.pos, f.prev); if (a.lengthSq() > 1e-10) f.yaw = Math.atan2(a.x, a.z) }
      f.g.rotation.set(flying ? -.25 : 0, f.g.rotation.y + Math.atan2(Math.sin(f.yaw - f.g.rotation.y), Math.cos(f.yaw - f.g.rotation.y)) * Math.min(1, dt * 14), 0)
      const beat = flying ? Math.sin(time * 190 + f.phase) * .95 + .2 : .06 + f.alarm * Math.sin(time * 90) * .3
      f.wings[0].rotation.z = beat; f.wings[1].rotation.z = -beat
    }
    return {near, nearest}
  }
  return {flies, update, reset() { flies.forEach(f => { f.alive = false; f.held = 0 }); flies.forEach(f => place(f)) }}
}

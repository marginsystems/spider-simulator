import * as T from 'three'
import {lit} from './light.js'
const V = T.Vector3
export function createFlies(scene, bvh, anchors, count = 16) {
  const body = lit(new T.MeshPhysicalMaterial({color: 0x1c2a22, roughness: .3, metalness: .5, iridescence: 1, iridescenceIOR: 1.7}))
  const eye = lit(new T.MeshStandardMaterial({color: 0x8c1a10, roughness: .25})), leg = lit(new T.MeshStandardMaterial({color: 0x0c0a09, roughness: .7}))
  const wing = new T.MeshBasicMaterial({color: 0xfff3da, transparent: true, opacity: .2, side: T.DoubleSide, depthWrite: false})
  const ball = new T.SphereGeometry(1, 20, 14), shape = new T.Shape(); shape.moveTo(0, 0); shape.bezierCurveTo(.9, .25, 1.9, .9, 2.9, .5); shape.bezierCurveTo(3.2, -.2, 2, -.75, 0, 0)
  const blade = new T.ShapeGeometry(shape, 10); blade.rotateX(-Math.PI / 2)
  const flies = [], a = new V(), b = new V(), hit = {point: new V(), distance: 0}
  for (let i = 0; i < count; i++) {
    const g = new T.Group(), add = (geo, mat, x, y, z, sx, sy, sz) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = mat !== wing; g.add(m); return m }
    add(ball, body, 0, 0, 0, .95, .9, 1.15); add(ball, body, 0, -.15, -1.75, .95, .8, 1.5); add(ball, body, 0, 0, 1.35, .78, .7, .55)
    for (const s of [-1, 1]) { add(ball, eye, .5 * s, .16, 1.45, .46, .55, .46); for (let k = 0; k < 3; k++) { const l = add(ball, leg, 1 * s, -.95, .7 - k * .75, .06, .85, .06); l.rotation.z = .6 * s } }
    const wings = [1, -1].map(s => { const w = new T.Group(), m = new T.Mesh(blade, wing); m.scale.set(s * .95, 1, 1.5); m.rotation.y = s * .35; w.position.set(.35 * s, .6, -.2); w.add(m); const m2 = m.clone(); m2.rotation.x = .5; w.add(m2); g.add(w); return w })
    g.scale.setScalar(.00185); g.traverse(o => o.frustumCulled = false); scene.add(g)
    flies.push({g, wings, home: new V(), pos: new V(), prev: new V(), phase: i * 2.17, alive: true, wait: 0, pop: 0, size: 1, index: i})
  }
  function place(f, first) {
    // Two thirds of them cross the swing lanes, the rest bother the food.
    for (let t = 0; t < 30; t++) {
      if (f.index % 3) { const p = anchors[Math.floor(Math.random() * anchors.length)]; a.copy(p); a.x += (Math.random() - .5) * .2; a.z += (Math.random() - .5) * .24; a.y -= .2 + Math.random() * .17 }
      else a.set((Math.random() - .5) * 1.4, .05 + Math.random() * .16, (Math.random() - .5) * .78)
      if (Math.abs(a.x) > .8 || Math.abs(a.z) > .46 || a.y < .035) continue
      bvh.closestPointToPoint(a, hit); if (hit.distance < .028) continue
      if (flies.some(o => o !== f && o.alive && o.home.distanceTo(a) < .1)) continue
      break
    }
    f.home.copy(a); f.pos.copy(a); f.prev.copy(a); f.alive = true; f.pop = 0; f.g.visible = true
  }
  function update(dt, time, spider, airborne, onCatch) {
    let near = null, nearest = Infinity
    for (const f of flies) {
      if (!f.alive) { f.wait -= dt; if (f.wait <= 0) place(f); else { f.g.visible = false; continue } }
      f.pop = Math.min(1, f.pop + dt * 2.6)
      const t = time * .8 + f.phase
      a.set(Math.sin(t * 1.3) + Math.sin(t * 3.1) * .35, Math.sin(t * 1.9 + 1) * .55, Math.cos(t * 1.1) + Math.sin(t * 2.7) * .3).multiplyScalar(.019).add(f.home)
      f.prev.copy(f.pos); f.pos.lerp(a, 1 - Math.exp(-dt * 8))
      b.subVectors(f.pos, spider); const d = b.length()
      if (d < nearest) { nearest = d; near = f }
      // Generous to a leaping hunter, stricter to one on foot.
      if (d < (airborne ? .04 : .024)) { f.alive = false; f.wait = 1.6 + Math.random() * 2; f.g.visible = false; onCatch(f.pos); continue }
      const e = 1 + 2.1 * Math.pow(1 - f.pop, 2) * Math.sin(f.pop * 9); f.g.scale.setScalar(.00185 * f.pop * e)
      f.g.position.copy(f.pos); a.subVectors(f.pos, f.prev); if (a.lengthSq() > 1e-10) { const yaw = Math.atan2(a.x, a.z); f.g.rotation.y += Math.atan2(Math.sin(yaw - f.g.rotation.y), Math.cos(yaw - f.g.rotation.y)) * Math.min(1, dt * 9) }
      f.wings[0].rotation.z = Math.sin(time * 190 + f.phase) * .95 + .2; f.wings[1].rotation.z = -f.wings[0].rotation.z
    }
    return {near, nearest}
  }
  return {flies, update, reset() { flies.forEach(f => { f.alive = false }); flies.forEach(f => place(f)) }}
}

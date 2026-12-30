// Small things in the air: dust in the beams, crumbs under the swatter, hairs from a fight and the dots of a leap.
import * as T from 'three'
import {G} from './player.js'
import {screen as hairScreen} from './hair.js'
import {added} from './thread.js'

const V = T.Vector3, {lerp, damp} = T.MathUtils
// Dust. It shows only where the sun reaches, read from the shadow map.
export function createDust(scene) {
  const n = 700, p = new Float32Array(n * 3), k = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) { p.set([(Math.random() - .5) * 2, Math.random() * .75, (Math.random() - .5) * 1.3], i * 3); k.set([Math.random() * 6.28, .4 + Math.random()], i * 2) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('k', new T.BufferAttribute(k, 2))
  const m = new T.ShaderMaterial({...added, uniforms: {time: {value: 0}, open: {value: 1}, screen: hairScreen, map: {value: null}, matrix: {value: new T.Matrix4()}}, vertexShader: `#include <packing>
    attribute vec2 k;uniform float time,open;uniform vec2 screen;uniform sampler2D map;uniform mat4 matrix;varying float vL;
    void main(){vec3 p=position+vec3(sin(time*.21*k.y+k.x),sin(time*.17+k.x*3.)*.6,cos(time*.19*k.y+k.x*2.))*.035;vec4 s=matrix*vec4(p,1.);s.xyz/=s.w;vL=mix(1.,step(s.z-.001,unpackRGBAToDepth(texture2D(map,s.xy))),open);
    vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(.00042*k.y*projectionMatrix[1][1]*screen.y/-v.z,1.2,26.);vL*=min(1.,.03/-v.z+.3)*smoothstep(.01,.04,-v.z);}`,
    fragmentShader: 'varying float vL;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(2.4,1.8,1.15)*smoothstep(.5,.1,d)*vL,1.);}'})
  const o = new T.Points(g, m); o.frustumCulled = false; scene.add(o); return m.uniforms
}
// Crumbs, thrown out where the swatter lands.
export function createCrumbs(scene) {
  const n = 90, geo = new T.IcosahedronGeometry(1, 0), mat = new T.MeshStandardMaterial({color: 0x9a5f2c, roughness: .9}), mesh = new T.InstancedMesh(geo, mat, n), list = []
  mesh.castShadow = true; mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh)
  for (let i = 0; i < n; i++) list.push({p: new V(0, -9, 0), v: new V(), s: 0, r: Math.random() * 6})
  const axis = new V(.5, .7, .5).normalize(), m = new T.Matrix4(), q = new T.Quaternion(), s = new V()
  let busy = false
  return {
    burst(at, floor, amount = 60, power = 1) {
      let k = 0
      for (const c of list) {
        if (k >= amount) break
        if (c.s > .0002) continue
        k++; busy = true
        const a = Math.random() * 6.28, r = .035 + Math.random() * .03
        c.p.set(at.x + Math.cos(a) * r, floor + .003, at.z + Math.sin(a) * r)
        c.v.set(Math.cos(a) * (.1 + Math.random() * .35), .15 + Math.random() * .5, Math.sin(a) * (.1 + Math.random() * .35)).multiplyScalar(power)
        c.s = .0006 + Math.random() * .0016; c.f = floor
      }
    },
    // A little comes loose from whatever is `high` over it and falls down around it.
    fall(at, high, amount = 26) {
      let k = 0
      for (const c of list) {
        if (k >= amount) break
        if (c.s > .0002) continue
        k++; busy = true
        const a = Math.random() * 6.28, r = .006 + Math.random() * .034
        c.p.set(at.x + Math.cos(a) * r, at.y + Math.min(high, .12) * (.75 + Math.random() * .2), at.z + Math.sin(a) * r)
        c.v.set(Math.cos(a) * .02, -Math.random() * .05, Math.sin(a) * .02); c.s = .0003 + Math.random() * .0009; c.f = at.y - .005
      }
    },
    update(dt) {
      if (!busy) return
      let count = 0
      const decay = Math.exp(-dt * .55)
      for (const c of list) {
        if (c.s <= .0001) continue
        c.v.y -= 2.4 * dt; c.p.addScaledVector(c.v, dt)
        if (c.p.y < c.f + c.s) { c.p.y = c.f + c.s; c.v.y *= -.35; c.v.x *= .7; c.v.z *= .7 }
        c.s *= decay; c.r += dt * 9 * c.v.length()
        mesh.setMatrixAt(count++, m.compose(c.p, q.setFromAxisAngle(axis, c.r), s.setScalar(c.s)))
      }
      mesh.count = count
      busy = count > 0
      if (busy) mesh.instanceMatrix.needsUpdate = true
    }
  }
}
// Hairs, knocked off a spider where it is hit. `amount` is how many, `dir` is the way the blow went. They are so light that the air soon stops them.
export function createTufts(scene) {
  const n = 160, mesh = new T.InstancedMesh(new T.ConeGeometry(.5, 1, 4), new T.MeshStandardMaterial({roughness: .8}), n), list = [], m = new T.Matrix4(), q = new T.Quaternion(), s = new V(), way = new V(), white = new T.Color(1, 1, 1); let next = 0, busy = false
  mesh.frustumCulled = false; for (let i = 0; i < n; i++) { mesh.setColorAt(i, white); list.push({p: new V(), v: new V(), axis: new V(0, 1, 0), c: new T.Color(), r: 0, spin: 0, long: 0, life: 0, age: 1}) }
  mesh.count = 0; scene.add(mesh) // it is always in the scene, so its shader is ready before the first hit
  return {burst(pos, dir, colour, amount = 30) {
    way.copy(dir); if (way.lengthSq() > 1e-12) way.normalize(); busy = true
    for (let i = Math.min(n, Math.round(amount)); i--;) {
      const h = list[next]; next = (next + 1) % n // the oldest make room
      h.axis.randomDirection(); h.p.copy(pos).addScaledVector(h.axis, .004 * Math.random()); h.v.copy(way).multiplyScalar(.12 + Math.random() * .4).addScaledVector(h.axis, .05 + Math.random() * .16); h.v.y += .08 + Math.random() * .16
      h.axis.randomDirection(); h.r = Math.random() * 6.28; h.spin = (Math.random() - .5) * 34; h.long = .0016 + Math.random() * .0014; h.life = .4 + Math.random() * .28; h.age = 0; h.c.setHex(colour).multiplyScalar(.6 + Math.random() * .7)
    }
  }, update(dt) {
    if (!busy) return
    let k = 0; const air = Math.exp(-dt * 3.5)
    for (const h of list) {
      if (h.age >= h.life || (h.age += dt) >= h.life) continue
      h.v.multiplyScalar(air); h.v.y -= 1.3 * dt; h.p.addScaledVector(h.v, dt); h.r += h.spin * dt; h.spin *= air
      const size = Math.min(1, (1 - h.age / h.life) * 2.5), wide = .00045 * size; mesh.setMatrixAt(k, m.compose(h.p, q.setFromAxisAngle(h.axis, h.r), s.set(wide, h.long * size, wide))); mesh.setColorAt(k++, h.c)
    }
    mesh.count = k; busy = k > 0; mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
  }}
}
// The path the leap will take, dotted in the air while the spider takes aim.
export function createArc(scene) {
  const n = 22, mesh = new T.InstancedMesh(new T.SphereGeometry(.0006, 10, 8), new T.MeshBasicMaterial({color: new T.Color(2.2, 1.5, .55), transparent: true, opacity: .9}), n), m = new T.Matrix4(); mesh.frustumCulled = false; scene.add(mesh); const tmp = new V(); let size = 0
  return (real, player, playing) => {
    size = damp(size, player.charging && playing ? 1 : 0, 14, real); mesh.visible = size > .02; if (!mesh.visible || !player.charging && !player.leaping) { if (!mesh.visible) return }
    if (player.charging) for (let i = 0; i < n; i++) { const t = player.flight * (i + 1.5) / (n + 1), s = size * lerp(1, .55, i / n); tmp.copy(player.pos).add(player.lift).addScaledVector(player.leap, t); tmp.y -= G * t * t / 2; mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(tmp)) }
    else for (let i = 0; i < n; i++) { mesh.getMatrixAt(i, m); tmp.setFromMatrixPosition(m); mesh.setMatrixAt(i, m.makeScale(size, size, size).setPosition(tmp)) }
    mesh.instanceMatrix.needsUpdate = true
  }
}

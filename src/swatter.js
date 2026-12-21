// A flyswatter roughly the size of a tennis court. It follows its own shadow,
// stops, and then you should be somewhere else.
import * as T from 'three'
import {lit} from './light.js'
const V = T.Vector3, {smoothstep, lerp} = T.MathUtils
const W = .052, D = .06
export function createSwatter(scene, bvh) {
  const plastic = lit(new T.MeshPhysicalMaterial({color: 0xc8160f, roughness: .38, clearcoat: .4, clearcoatRoughness: .3})), wire = lit(new T.MeshStandardMaterial({color: 0x9a9a9a, metalness: 1, roughness: .28}))
  const s = new T.Shape(), r = .012; s.moveTo(-W + r, -D); s.lineTo(W - r, -D); s.quadraticCurveTo(W, -D, W, -D + r); s.lineTo(W, D - r); s.quadraticCurveTo(W, D, W - r, D); s.lineTo(-W + r, D); s.quadraticCurveTo(-W, D, -W, D - r); s.lineTo(-W, -D + r); s.quadraticCurveTo(-W, -D, -W + r, -D)
  for (let x = -5; x <= 5; x++) for (let y = -6; y <= 6; y++) { const h = new T.Path(), k = .0031, cx = x * .0083, cy = y * .0083; h.moveTo(cx - k, cy - k); h.lineTo(cx - k, cy + k); h.lineTo(cx + k, cy + k); h.lineTo(cx + k, cy - k); s.holes.push(h) }
  const geo = new T.ExtrudeGeometry(s, {depth: .0016, bevelEnabled: true, bevelSize: .0005, bevelThickness: .0005, bevelSegments: 2}); geo.rotateX(Math.PI / 2)
  const head = new T.Mesh(geo, plastic), neck = new T.Mesh(new T.CapsuleGeometry(.0075, .035, 6, 14), plastic), rod = new T.Mesh(new T.CylinderGeometry(.0023, .0023, .6, 10), wire)
  neck.rotation.x = rod.rotation.x = Math.PI / 2; neck.position.set(0, .002, D + .012); rod.position.set(0, .002, D + .32)
  const g = new T.Group(); g.add(head, neck, rod); g.traverse(o => { o.castShadow = o.receiveShadow = true; o.frustumCulled = false }); g.visible = false; scene.add(g)
  // Warning mark under the head, since the low sun throws the real shadow aside.
  const mark = new T.Mesh(new T.PlaneGeometry(W * 2.5, D * 2.5), new T.ShaderMaterial({transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, uniforms: {k: {value: 0}, hot: {value: 0}}, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 vUv;uniform float k,hot;void main(){vec2 p=abs(vUv-.5)*2.;float d=length(max(p-.55,0.))-.2;float soft=1.-smoothstep(-.3,.24,d);float edge=1.-smoothstep(.0,.035,abs(d));gl_FragColor=vec4(mix(vec3(0.),vec3(3.2,.36,.06),edge*hot),k*max(soft*.62,edge*hot));}`}))
  mark.rotation.x = -Math.PI / 2; mark.visible = false; scene.add(mark)
  const st = {phase: 'away', t: 0, at: new V(), ground: 0, yaw: 0, g, danger: 0}, ray = new T.Ray(), down = new V(0, -1, 0), aim = new V()
  const ground = p => { ray.origin.set(p.x, .4, p.z); ray.direction.copy(down); let top = 0; for (const [x, z] of [[0, 0], [.6, .6], [-.6, .6], [.6, -.6], [-.6, -.6]]) { ray.origin.set(p.x + x * W, p.y + .03, p.z + z * D); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h) top = Math.max(top, h.point.y) } return top }
  function start(p, speed) { st.phase = 'hover'; st.t = 0; st.speed = speed; st.at.copy(p); st.yaw = (Math.random() - .5) * .9; g.visible = mark.visible = true; st.ground = ground(p) }
  function update(dt, p, vel, grounded, events) {
    if (st.phase === 'away') { st.danger = 0; return }
    st.t += dt; const hover = 1.35 / st.speed, lock = .3 + .14 / st.speed, slam = .075, stay = .5
    if (st.phase === 'hover') {
      aim.copy(p).addScaledVector(vel, .1); aim.x = T.MathUtils.clamp(aim.x, -.84, .84); aim.z = T.MathUtils.clamp(aim.z, -.46, .46); st.at.lerp(aim, 1 - Math.exp(-dt * 5.5)); st.ground += (ground(st.at) - st.ground) * Math.min(1, dt * 12)
      if (st.t > hover) { st.phase = 'lock'; st.t = 0; events.lock() }
    } else if (st.phase === 'lock' && st.t > lock) { st.phase = 'slam'; st.t = 0; events.swing() }
    else if (st.phase === 'slam' && st.t > slam) {
      st.phase = 'stay'; st.t = 0
      const c = Math.cos(st.yaw), s = Math.sin(st.yaw), x = p.x - st.at.x, z = p.z - st.at.z, lx = x * c - z * s, lz = x * s + z * c
      const inside = Math.abs(lx) < W + .004 && Math.abs(lz) < D + .004 && p.y < st.ground + .03 && p.y > st.ground - .035
      const close = Math.abs(lx) < W + .05 && Math.abs(lz) < D + .05 && Math.abs(p.y - st.ground) < .12
      events.hit(inside, close, st.at, st.ground)
    } else if (st.phase === 'stay' && st.t > stay) { st.phase = 'leave'; st.t = 0 } else if (st.phase === 'leave' && st.t > .6) { st.phase = 'away'; g.visible = mark.visible = false; return }
    const ph = st.phase, high = .27
    let y = high, tilt = .5
    if (ph === 'hover') { const k = smoothstep(st.t, 0, .5); y = lerp(.75, high, k) + Math.sin(st.t * 7) * .004; tilt = .42 + Math.sin(st.t * 5) * .05 } else if (ph === 'lock') { const k = smoothstep(st.t, 0, lock); y = high + k * .07; tilt = .42 + k * .5 } else if (ph === 'slam') { const k = Math.pow(Math.min(1, st.t / slam), 2); y = lerp(high + .07, 0, k); tilt = .92 * (1 - k) } else if (ph === 'stay') { y = .0; tilt = Math.exp(-st.t * 18) * Math.sin(st.t * 90) * .03 } else { const k = st.t / .6; y = k * k * .8; tilt = k * .5 }
    g.position.set(st.at.x, st.ground + .0035 + y, st.at.z); g.rotation.set(-tilt, st.yaw, 0, 'YXZ')
    // Pivot near the hand, so the head arrives flat.
    mark.position.set(st.at.x, st.ground + .0012, st.at.z); mark.rotation.z = st.yaw
    mark.material.uniforms.k.value = ph === 'hover' ? smoothstep(st.t, .1, .7) : ph === 'leave' ? Math.max(0, 1 - st.t * 5) : 1; mark.material.uniforms.hot.value = ph === 'lock' || ph === 'slam' ? 1 : ph === 'hover' ? .35 + .25 * Math.sin(st.t * 14) : Math.max(0, 1 - st.t * 6)
    st.danger = ph === 'hover' || ph === 'lock' || ph === 'slam' ? 1 : 0
  }
  return Object.assign(st, {start, update, reset() { st.phase = 'away'; g.visible = mark.visible = false; st.danger = 0 }})
}

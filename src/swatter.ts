import * as T from 'three'
import {lit} from './light.ts'
import {REMIX} from './remix.config.ts'
import type {MeshBVH} from 'three-mesh-bvh'

export type Phase = 'away' | 'hover' | 'lock' | 'slam' | 'stay' | 'leave'
export interface Blow {
  hit: boolean
  saved: boolean
  close: boolean
}
export interface SwatterEvents {
  lock(): void
  swing(): void
  hit(blow: Blow, at: T.Vector3, top: number): void
}
export interface Hideout {
  covered: boolean
  roof?: boolean
  at: T.Vector3
}
export interface Stroke {
  yaw?: number
  blind?: boolean
}
export interface SwatterState {
  phase: Phase
  blind: boolean
  body: boolean
  bump: number
  t: number
  at: T.Vector3
  ground: number
  top: number
  yaw: number
  g: T.Group
  danger: number
  speed?: number
}

const V = T.Vector3,
  {smoothstep, lerp} = T.MathUtils
const W = 0.052,
  D = 0.06,
  ROUND = 0.012
export const HIT = [W + 0.004, D + 0.004]
export const outline = (x: number, z: number) => {
  const qx = Math.abs(x) - HIT[0] + ROUND,
    qz = Math.abs(z) - HIT[1] + ROUND
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - ROUND
}
const TALL = 0.0045,
  HIGH = 0.06
const LUMP = 0.0052
export function blow(p: T.Vector3Like, at: Pick<T.Vector3Like, 'x' | 'z'>, yaw: number, top: number): Blow {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    x = p.x - at.x,
    z = p.z - at.z,
    lx = x * c - z * s,
    lz = x * s + z * c,
    below = outline(lx, lz) < 0
  return {
    hit: below && p.y + TALL > top && p.y < top + HIGH,
    saved: below && p.y + TALL <= top,
    close: Math.abs(lx) < W + 0.05 && Math.abs(lz) < D + 0.05 && Math.abs(p.y - top) < 0.12,
  }
}
export function createSwatter(scene: T.Scene, bvh: Pick<MeshBVH, 'raycastFirst'>) {
  const plastic = lit(
      new T.MeshPhysicalMaterial({
        color: REMIX.swatter.colour,
        roughness: 0.38,
        clearcoat: 0.4,
        clearcoatRoughness: 0.3,
      }),
    ),
    wire = lit(new T.MeshStandardMaterial({color: 0x9a9a9a, metalness: 1, roughness: 0.28}))
  const s = new T.Shape(),
    r = 0.012
  s.moveTo(-W + r, -D)
  s.lineTo(W - r, -D)
  s.quadraticCurveTo(W, -D, W, -D + r)
  s.lineTo(W, D - r)
  s.quadraticCurveTo(W, D, W - r, D)
  s.lineTo(-W + r, D)
  s.quadraticCurveTo(-W, D, -W, D - r)
  s.lineTo(-W, -D + r)
  s.quadraticCurveTo(-W, -D, -W + r, -D)
  for (let x = -5; x <= 5; x++)
    for (let y = -6; y <= 6; y++) {
      const h = new T.Path(),
        k = 0.0031,
        cx = x * 0.0083,
        cy = y * 0.0083
      h.moveTo(cx - k, cy - k)
      h.lineTo(cx - k, cy + k)
      h.lineTo(cx + k, cy + k)
      h.lineTo(cx + k, cy - k)
      s.holes.push(h)
    }
  const geo = new T.ExtrudeGeometry(s, {
    depth: 0.0016,
    bevelEnabled: true,
    bevelSize: 0.0005,
    bevelThickness: 0.0005,
    bevelSegments: 2,
  })
  geo.rotateX(Math.PI / 2)
  const head = new T.Mesh(geo, plastic),
    neck = new T.Mesh(new T.CapsuleGeometry(0.0075, 0.035, 6, 14), plastic),
    rod = new T.Mesh(new T.CylinderGeometry(0.0023, 0.0023, 0.6, 10), wire)
  neck.rotation.x = rod.rotation.x = Math.PI / 2
  neck.position.set(0, 0.002, D + 0.012)
  rod.position.set(0, 0.002, D + 0.32)
  const g = new T.Group()
  g.add(head, neck, rod)
  g.traverse(o => {
    o.castShadow = o.receiveShadow = true
    o.frustumCulled = false
  })
  g.visible = false
  scene.add(g)
  const mark = new T.Mesh(
    new T.PlaneGeometry(W * 2.5, D * 2.5, 14, 16).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      side: T.DoubleSide,
      uniforms: {k: {value: 0}, hot: {value: 0}, top: {value: 0}},
      vertexShader:
        'varying vec2 vUv;varying vec3 vP;void main(){vUv=uv;vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 vUv;varying vec3 vP;uniform float k,hot,top;void main(){
    // Only what lies flat takes the mark, and only what the net will touch glows red. Lower down there is just its shade.
    float level=smoothstep(.5,.8,abs(normalize(cross(dFdx(vP),dFdy(vP))).y)),struck=hot*smoothstep(top-.0105,top-.0085,vP.y);vec2 p=(vUv-.5)*vec2(${(W * 2.5).toFixed(4)},${(D * 2.5).toFixed(4)}),q=abs(p)-vec2(${HIT[0].toFixed(4)},${HIT[1].toFixed(4)})+${ROUND};float d=length(max(q,0.))+min(max(q.x,q.y),0.)-${ROUND},px=fwidth(d);
    // The shade of the net above, sharpening as it comes down.
    vec2 g=abs(fract(p/.0083+.5)-.5)*.0083;float soft=mix(.0022,.0007,hot),net=smoothstep(.0031+soft,.0031-soft,max(g.x,g.y))*step(max(abs(p.x)-.0446,abs(p.y)-.0529),0.),body=1.-smoothstep(-.012,.004,d);
    float shade=body*mix(.62,.3,net*smoothstep(.0,.0012,.0026-px)),edge=1.-smoothstep(0.,max(.0005,px),abs(d+.0004)-.0004),glow=.22*exp(-abs(d)/.0022);
    gl_FragColor=vec4(mix(vec3(0.),vec3(1.7,.13,.03),clamp(edge+glow,0.,1.)*struck),k*level*max(shade,(edge+glow)*struck));}`,
    }),
  )
  mark.frustumCulled = false
  mark.visible = false
  scene.add(mark)
  const st: SwatterState = {
      phase: 'away',
      blind: false,
      body: false,
      bump: 0,
      t: 0,
      at: new V(),
      ground: 0,
      top: 0,
      yaw: 0,
      g,
      danger: 0,
    },
    ray = new T.Ray(),
    down = new V(0, -1, 0),
    aim = new V(),
    last = {on: false, at: new V(), yaw: 0, tilt: 0}
  const cloth = mark.geometry.attributes.position,
    from = 0.41
  function lands(x0: number, z0: number, yaw: number, lay: boolean) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    let top = -1
    ray.direction.copy(down)
    for (let i = 0; i < cloth.count; i++) {
      const x = cloth.getX(i),
        z = cloth.getZ(i),
        under = outline(x, z) < 0.002
      if (!lay && !under) continue
      ray.origin.set(x0 + x * c + z * s, from, z0 - x * s + z * c)
      const h = bvh.raycastFirst(ray, T.DoubleSide),
        y = h ? h.point.y : -0.8
      if (lay) cloth.setY(i, y + 0.0012)
      if (under) top = Math.max(top, y)
    }
    return top
  }
  function drape() {
    st.top = lands(st.at.x, st.at.z, st.yaw, true)
    cloth.needsUpdate = true
    mark.position.set(st.at.x, 0, st.at.z)
    mark.rotation.y = st.yaw
  }
  function start(p: T.Vector3, speed: number, {yaw = (Math.random() - 0.5) * 0.9, blind = false}: Stroke = {}) {
    last.on = st.phase === 'leave'
    if (last.on) {
      last.at.copy(g.position)
      last.yaw = st.yaw
      last.tilt = -g.rotation.x
    }
    st.phase = 'hover'
    st.blind = blind
    st.body = false
    st.bump = 0
    st.t = 0
    st.speed = speed
    st.at.copy(p)
    st.yaw = yaw
    g.visible = mark.visible = true
    drape()
    st.ground = st.top
  }
  function update(
    dt: number,
    p: T.Vector3,
    vel: T.Vector3,
    grounded: boolean,
    events: SwatterEvents,
    sight: Hideout | null = null,
  ) {
    if (st.phase === 'away') {
      st.danger = 0
      return
    }
    st.t += dt
    const hover = 1.35 / st.speed!,
      lock = 0.3 + 0.14 / st.speed!,
      slam = 0.075,
      stay = 0.5
    if (st.phase === 'hover') {
      if (!st.blind) {
        if (sight?.covered) aim.copy(sight.at)
        else aim.copy(p).addScaledVector(vel, 0.1)
        aim.x = T.MathUtils.clamp(aim.x, -0.84, 0.84)
        aim.z = T.MathUtils.clamp(aim.z, -0.46, 0.46)
        st.at.lerp(aim, 1 - Math.exp(-dt * 5.5))
        drape()
      }
      st.ground += (st.top - st.ground) * Math.min(1, dt * 12)
      if (st.t > hover) {
        st.phase = 'lock'
        st.t = 0
        events.lock()
      }
    } else if (st.phase === 'lock' && st.t <= lock) st.ground += (st.top - st.ground) * Math.min(1, dt * 12)
    else if (st.phase === 'lock') {
      st.phase = 'slam'
      st.t = 0
      st.ground = st.top
      events.swing()
    } else if (st.phase === 'slam' && st.t > slam) {
      st.phase = 'stay'
      st.t = 0
      const b = blow(p, st.at, st.yaw, st.top)
      if (b.hit && (sight?.roof || (st.blind && sight?.covered))) {
        b.hit = false
        b.saved = true
      }
      st.body = b.hit
      events.hit(b, st.at, st.top)
    } else if (st.phase === 'stay' && st.t > stay) {
      st.phase = 'leave'
      st.t = 0
    } else if (st.phase === 'leave' && st.t > 0.6) {
      st.phase = 'away'
      g.visible = mark.visible = false
      return
    }
    const ph = st.phase,
      high = 0.27
    let y = high,
      tilt = 0.5
    if (ph === 'hover') {
      const k = smoothstep(st.t, 0, 0.5)
      y = lerp(0.75, high, k) + Math.sin(st.t * 7) * 0.004
      tilt = 0.42 + Math.sin(st.t * 5) * 0.05
    } else if (ph === 'lock') {
      const k = smoothstep(st.t, 0, lock)
      y = high + k * 0.07
      tilt = 0.42 + k * 0.5
    } else if (ph === 'slam') {
      const k = Math.pow(Math.min(1, st.t / slam), 2)
      y = lerp(high + 0.07, 0, k)
      tilt = 0.92 * (1 - k)
    } else if (ph === 'stay') {
      y = 0.0
      tilt = Math.exp(-st.t * 18) * Math.sin(st.t * 90) * 0.03
    } else {
      const k = st.t / 0.6
      y = k * k * 0.8
      tilt = k * 0.5
    }
    st.bump += ((st.body ? LUMP : 0) - st.bump) * (1 - Math.exp(-dt * 90))
    g.position.set(st.at.x, st.ground + 0.0035 + st.bump + y, st.at.z)
    g.rotation.set(-tilt, st.yaw, 0, 'YXZ')
    if (ph !== 'hover') last.on = false
    else if (last.on) {
      const k = smoothstep(st.t, 0, 0.5)
      g.position.lerpVectors(last.at, aim.set(st.at.x, st.ground + 0.0035 + high, st.at.z), k)
      g.rotation.set(-lerp(last.tilt, tilt, k), lerp(last.yaw, st.yaw, k), 0, 'YXZ')
    }
    mark.material.uniforms.top.value = st.top
    mark.material.uniforms.k.value =
      ph === 'hover' ? smoothstep(st.t, 0.1, 0.7) : ph === 'leave' ? Math.max(0, 1 - st.t * 5) : 1
    mark.material.uniforms.hot.value =
      ph === 'lock' || ph === 'slam'
        ? 1
        : ph === 'hover'
          ? 0.35 + 0.25 * Math.sin(st.t * 14)
          : Math.max(0, 1 - st.t * 6)
    st.danger = ph === 'hover' || ph === 'lock' || ph === 'slam' ? 1 : 0
  }
  return Object.assign(st, {
    start,
    update,
    lands: (x: number, z: number, yaw: number) => lands(x, z, yaw, false),
    reset() {
      st.phase = 'away'
      g.visible = mark.visible = false
      st.danger = 0
    },
  })
}

export type Swatter = ReturnType<typeof createSwatter>

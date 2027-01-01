import * as T from 'three'
const V = T.Vector3,
  {lerp, smoothstep, damp} = T.MathUtils
type Pair = [x: number, y: number]
type Part = 'curl' | 'reach' | 'twitch' | 'ready' | 'crouch' | 'wave'
export type Act = Record<Part, number>

const noise = (n: number) => {
  const x = Math.sin(n * 127.1 + 3.7) * 43758.5453
  return x - Math.floor(x)
}

const look = {t: 0, n: 0, x: 0, y: 0}
export function glance(dt: number, out: T.Vector2) {
  if ((look.t -= dt) < 0) {
    look.n++
    look.t = 0.5 + 2.3 * noise(look.n) ** 2
    const home = noise(look.n + 0.3) < 0.35
    look.x = home ? 0 : noise(look.n + 0.5) * 2 - 1
    look.y = home ? 0 : noise(look.n + 0.7) * 2 - 1
  }
  return out.set(look.x, look.y)
}

const LONG = 5.2
export function createTubes(head: T.Object3D) {
  const glass = (tint: number) =>
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: T.DoubleSide,
      uniforms: {k: {value: 0}, tint: {value: new T.Color(tint)}},
      vertexShader:
        'varying vec3 vN,vE;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vE=-p.xyz;gl_Position=projectionMatrix*p;}',
      fragmentShader:
        'uniform float k;uniform vec3 tint;varying vec3 vN,vE;void main(){float f=1.-abs(dot(normalize(vN),normalize(vE)));gl_FragColor=vec4(tint*(.55+f*1.1),k*(.16+.62*f*f));}',
    })
  const wall = glass(0xffb060),
    cells = glass(0x9dffb8)
  cells.fragmentShader = 'uniform float k;uniform vec3 tint;void main(){gl_FragColor=vec4(tint*1.5,k*.95);}'
  const pts = [
      [1.28, 0],
      [1.2, 0.7],
      [0.95, 1.9],
      [0.72, 3.2],
      [0.62, 4.4],
      [0.6, LONG],
    ].map(p => new T.Vector2(...(p as Pair))),
    tube = new T.LatheGeometry(new T.SplineCurve(pts).getPoints(20), 28).rotateX(-Math.PI / 2)
  const bent = (side: number) =>
    new T.TubeGeometry(
      new T.CatmullRomCurve3(
        [
          [-0.16, 0.82],
          [0.1, 0.42],
          [0.2, 0],
          [0.1, -0.42],
          [-0.16, -0.82],
        ].map(([x, y]) => new V(x * side, y, -LONG)),
      ),
      24,
      0.085,
      8,
    )
  const eyes = [1, -1].map(side => {
    const g = new T.Group()
    g.position.set(1.7 * side, 1.05, 7.7)
    g.rotation.order = 'YXZ'
    const a = new T.Mesh(tube, wall),
      b = new T.Mesh(bent(side), cells)
    a.renderOrder = 8
    b.renderOrder = 9
    g.add(a, b)
    head.add(g)
    return g
  })
  let shown = 0,
    time = 0
  return {
    update(dt: number, on: boolean, gaze: T.Vector2) {
      shown = damp(shown, on ? 1 : 0, on ? 2.6 : 7, dt)
      if (shown < 0.004) shown = 0
      wall.uniforms.k.value = cells.uniforms.k.value = shown
      time += dt
      const n = Math.floor(time / 2.9),
        f = smoothstep(time / 2.9 - n, 0, 0.045),
        at = (i: number) => [(noise(i + 11.1) - 0.5) * 0.3, (noise(i + 17.7) - 0.5) * 0.2],
        a = at(n),
        b = at(n + 1)
      const yaw = lerp(a[0], b[0], f) + Math.sin((time * Math.PI * 2) / 1.45) * 0.11,
        pitch = lerp(a[1], b[1], f)
      for (const g of eyes) {
        g.visible = shown > 0
        g.rotation.set(pitch, yaw, Math.sin((time * Math.PI * 2) / 8) * 0.44)
      }
      if (shown) gaze.lerp(gaze.clone().set(-Math.sin(yaw) * 0.75, Math.sin(pitch) * 0.75), shown)
    },
  }
}

const ease = (t: number, from: number, to: number) => smoothstep(t, from, to)
const STORIES: Record<string, (t: number, o: Act) => void> = {
  pump(t, o) {
    t %= 6.4
    o.curl = ease(t, 1.2, 3) - ease(t, 4, 4.7)
  },
  push(t, o) {
    t %= 4.6
    const back = 1 - ease(t, 3.1, 4)
    o.ready = o.crouch = ease(t, 0.2, 0.9) * (1 - ease(t, 1.5, 1.9))
    o.reach = ease(t, 1.4, 2.6) ** 2 * back
  },
  sleep(t, o) {
    o.curl = 0.62 * ease(t, 0.3, 2.6)
    const n = Math.floor(t / 4.2),
      f = t % 4.2
    o.twitch = t > 3 ? ease(f, 0.3, 0.5) * (1 - ease(f, 1.2, 1.7)) * (0.6 + 0.4 * noise(n)) : 0
  },
  wave(t, o) {
    t %= 5
    o.wave = t > 0.5 && t < 3.6 ? 1 : 0
  },
}
let page: string | null = null,
  t = 0
const now: Act = {curl: 0, reach: 0, twitch: 0, ready: 0, crouch: 0, wave: 0},
  want = {...now}
export function story(id: string, dt: number) {
  if (id !== page) {
    page = id
    t = 0
  }
  t += dt
  for (const k in want) want[k as Part] = 0
  STORIES[id]?.(t, want)
  for (const k in now) now[k as Part] = k === 'wave' ? want[k] : damp(now[k as Part], want[k as Part], 14, dt)
  return now
}

export type Tubes = ReturnType<typeof createTubes>

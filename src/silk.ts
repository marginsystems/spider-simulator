import * as T from 'three'
import type {Player} from './player.ts'
import {createLines} from './line-art.ts'
import {marked, threadGLSL, threadUniforms} from './thread.ts'
const SEG = 28,
  MAX = 64,
  WIDEST = 0.0019
type LooseThread = {
  a: T.Vector3
  from: T.Vector3
  to: T.Vector3
  b: T.Vector3
  sag: number
  life: number
  age: number
}
export type Spinner = Pick<Player, 'mode' | 'leaping' | 'haul' | 'rope' | 'tie' | 'over'>

export function createStrands(scene: T.Object3D, count: number) {
  const g = new T.InstancedBufferGeometry(),
    p: number[] = [],
    index: number[] = []
  for (let i = 0; i <= SEG; i++) p.push(-1, i / SEG, 0, 1, i / SEG, 0)
  for (let i = 0; i < SEG; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setIndex(index)
  const from = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3),
    to = from.clone(),
    look = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
  for (const a of [from, to, look]) a.setUsage(T.DynamicDrawUsage)
  g.setAttribute('from', from)
  g.setAttribute('to', to)
  g.setAttribute('look', look)
  g.instanceCount = count
  const material = new T.ShaderMaterial({
    ...marked,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -40,
    uniforms: {...threadUniforms, time: {value: 0}, sunDir: {value: new T.Vector3()}},
    vertexShader: `attribute vec3 from,to;attribute vec4 look;uniform float time;varying float vA,vT,vSpark;${threadGLSL}
    vec3 at(float t){vec3 q=mix(from,to,t);float s=4.*t*(1.-t);q.y-=look.x*s;
      vec3 d=normalize(to-from+1e-6),a=normalize(cross(d,vec3(.31,.2,.93)));
      return q+a*sin(t*18.-time*34.)*look.z*s*.012;}
    void main(){float t=position.y;vec3 c=at(t),d=normalize(at(min(1.,t+.02))-at(max(0.,t-.02))+1e-7),e=normalize(cameraPosition-c);
      vec3 side=normalize(cross(d,e)+1e-7);float dist=-(viewMatrix*vec4(c,1.)).z;
      float px=pixelAt(dist),w=max(thinned(look.w,dist,${WIDEST}),px*1.45);
      vA=look.y*min(1.,.3+look.w/px*.6)*smoothstep(.006,.024,dist);vT=t;
      vSpark=pow(max(1.-abs(dot(d,e)),0.),3.);gl_Position=projectionMatrix*viewMatrix*vec4(c+side*position.x*w*.5,1.);if(look.y<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader: `varying float vA,vT,vSpark;void main(){if(vA<.03)discard;float bead=.7+.3*sin(vT*240.);gl_FragColor=vec4(vec3(1.7,1.55,1.3)*(.55+vSpark*bead),vA);}`,
  })
  const mesh = new T.Mesh(g, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  scene.add(mesh)
  const set = (i: number, a: T.Vector3, b: T.Vector3, sag: number, alpha: number, wobble: number, width: number) => {
    from.setXYZ(i, a.x, a.y, a.z)
    to.setXYZ(i, b.x, b.y, b.z)
    look.setXYZW(i, sag, alpha, wobble, width)
  }
  function upload(time: number) {
    material.uniforms.time.value = time
    from.needsUpdate = to.needsUpdate = look.needsUpdate = true
  }
  return {mesh, set, look, upload}
}

export function createSilk(scene: T.Object3D) {
  const {mesh, set, look, upload} = createStrands(scene, MAX)
  const left: LooseThread[] = [],
    end = new T.Vector3(),
    SHOWN = 0.5,
    THIN = 0.00006
  let active = false,
    dirty = false,
    lead = false
  const lines = createLines(scene)
  return {
    lines,
    follow(player: Spinner, tail: T.Vector3, hands: T.Vector3) {
      const on = player.mode === 'reel' || (player.leaping && player.mode !== 'ground')
      if (!on) {
        if (lead) {
          look.setY(0, 0)
          look.setY(1, 0)
          lead = false
          dirty = true
        }
        return
      }
      end.copy(tail).lerp(hands, player.haul)
      const lip = player.over(end),
        held = player.rope ? T.MathUtils.smoothstep(player.rope.t, 0, 0.3) : 0,
        seen = SHOWN + 0.4 * held,
        thick = THIN * (1 + 1.4 * held)
      set(0, lip || player.tie, end, 0, seen, 0, thick)
      if (lip) set(1, player.tie, lip, 0, seen, 0, thick)
      else look.setY(1, 0)
      lead = dirty = true
    },
    leave(a: T.Vector3, b: T.Vector3, sag: number, life = Infinity) {
      if (left.length >= MAX - 2) left.shift()
      left.push({a: a.clone(), from: end.clone(), to: b.clone(), b: end.clone(), sag, life, age: 0})
      dirty = true
    },
    clear() {
      if (left.length || lead || active) dirty = true
      left.length = 0
      look.setY(0, 0)
      look.setY(1, 0)
      lead = false
      lines([])
    },
    update(dt: number, time: number) {
      const had = active
      for (let i = left.length - 1; i >= 0; i--) {
        left[i].age += dt
        if (left[i].age > left[i].life) {
          left.splice(i, 1)
          dirty = true
        }
      }
      const now = lead || left.length > 0
      if (!now && !had && !dirty) {
        mesh.visible = false
        return
      }
      for (let i = 0; i < MAX - 2; i++) {
        const s = left[i]
        if (s) {
          const k = 1 - Math.exp(-s.age * 7) * (1 + s.age * 7)
          set(
            i + 2,
            s.a,
            s.b.lerpVectors(s.from, s.to, k),
            s.sag * k,
            Math.min(1, (s.life - s.age) / 1.8) * SHOWN,
            0,
            THIN,
          )
        } else look.setY(i + 2, 0)
      }
      active = now
      dirty = false
      mesh.visible = now
      if (now || had) upload(time)
    },
  }
}

export type Strands = ReturnType<typeof createStrands>
export type Silk = ReturnType<typeof createSilk>

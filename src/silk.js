// Every thread in the game is one instanced ribbon: the swing line, the safety
// dragline and the strands left behind, which slowly web up the breakfast.
import * as T from 'three'
import {screen} from './hair.js'
const SEG = 28, MAX = 64
export function createSilk(scene) {
  const g = new T.InstancedBufferGeometry(), p = [], index = []
  for (let i = 0; i <= SEG; i++) p.push(-1, i / SEG, 0, 1, i / SEG, 0)
  for (let i = 0; i < SEG; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(index)
  const from = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), to = from.clone(), look = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
  for (const a of [from, to, look]) a.setUsage(T.DynamicDrawUsage)
  g.setAttribute('from', from); g.setAttribute('to', to); g.setAttribute('look', look); g.instanceCount = MAX
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: {screen, time: {value: 0}, sunDir: {value: new T.Vector3()}},
    vertexShader: `attribute vec3 from,to;attribute vec4 look;uniform vec2 screen;uniform float time;varying float vA,vT,vSpark;
    vec3 at(float t){vec3 q=mix(from,to,t);float s=4.*t*(1.-t);q.y-=look.x*s;
      vec3 d=normalize(to-from+1e-6),a=normalize(cross(d,vec3(.31,.2,.93)));
      return q+a*sin(t*18.-time*34.)*look.z*s*.012;}
    void main(){float t=position.y;vec3 c=at(t),d=normalize(at(min(1.,t+.02))-at(max(0.,t-.02))+1e-7),e=normalize(cameraPosition-c);
      vec3 side=normalize(cross(d,e)+1e-7);float dist=-(viewMatrix*vec4(c,1.)).z;
      float px=dist/(projectionMatrix[1][1]*screen.y)*2.,w=max(look.w,px*.62);vA=look.y*min(1.,.35+look.w/px*.8);vT=t;
      vSpark=pow(1.-abs(dot(d,e)),3.);gl_Position=projectionMatrix*viewMatrix*vec4(c+side*position.x*w*.5,1.);if(look.y<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader: `varying float vA,vT,vSpark;void main(){float bead=.7+.3*sin(vT*240.);gl_FragColor=vec4(vec3(1.7,1.55,1.3)*(.55+vSpark*bead),vA);}`
  })
  const mesh = new T.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh)
  const left = [] // strands that stay in the kitchen
  const set = (i, a, b, sag, alpha, wobble, width) => { from.setXYZ(i, a.x, a.y, a.z); to.setXYZ(i, b.x, b.y, b.z); look.setXYZW(i, sag, alpha, wobble, width) }
  return {
    // 0 is the swing line, 1 the dragline
    live(i, a, b, {sag = 0, wobble = 0, width = .00028, alpha = 1} = {}) { set(i, a, b, sag, a ? alpha : 0, wobble, width) },
    hide(i) { look.setY(i, 0) },
    leave(a, b, sag, life = Infinity) {
      if (a.distanceTo(b) < .02) return
      if (left.length >= MAX - 2) left.shift()
      left.push({a: a.clone(), b: b.clone(), sag, life, age: 0})
    },
    clear() { left.length = 0 },
    update(dt, time) {
      material.uniforms.time.value = time
      for (let i = left.length - 1; i >= 0; i--) { left[i].age += dt; if (left[i].age > left[i].life) left.splice(i, 1) }
      for (let i = 0; i < MAX - 2; i++) {
        const s = left[i]
        if (s) set(i + 2, s.a, s.b, s.sag, Math.min(1, (s.life - s.age) / 1.5) * .8, Math.exp(-s.age * 5) * .6, .0002)
        else look.setY(i + 2, 0)
      }
      from.needsUpdate = to.needsUpdate = look.needsUpdate = true
    }
  }
}

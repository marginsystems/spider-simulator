import * as T from 'three'
import type {Solid} from './spider.ts'

type Uniforms = T.ShaderMaterial['uniforms']
export interface SharedUniforms {
  frame: T.IUniform<T.Texture | null>
  depth: T.IUniform<T.Texture | null>
  pixel: T.IUniform<T.Vector2>
}
export interface Animal {
  root: Pick<T.Object3D, 'matrixWorld'>
  solid?: Solid[]
}

export const PARTS = 32
const HALTON = Array.from({length: 16}, (_, i) =>
  [2, 3].map(b => {
    let f = 1,
      r = 0,
      n = i + 1
    while (n) {
      f /= b
      r += f * (n % b)
      n = Math.floor(n / b)
    }
    return r - 0.5
  }),
)
export const squeeze = `
vec3 squeezed(vec3 c){c=clamp(c,0.,64.);return c/(1.+max(c.r,max(c.g,c.b)));}
vec3 opened(vec3 c){c=max(c,0.);return c/max(1.-max(c.r,max(c.g,c.b)),.0154);}
const float BLUR=50.,SILK=1.;
const vec2 SOFT=vec2(.0009,.0028);`

export function createSteady<M extends {dispose(): void}>(
  pass: (uniforms: Uniforms, fragmentShader: string) => M,
  frame: {texture: T.Texture | null},
  common: SharedUniforms,
  camera: T.PerspectiveCamera,
  coc: string,
  zfn: string,
) {
  const u = <V>(value: V): {value: V} => ({value}),
    make = () =>
      new T.WebGLRenderTarget(4, 4, {
        type: T.HalfFloatType,
        minFilter: T.LinearFilter,
        magFilter: T.LinearFilter,
        depthBuffer: false,
      })
  let now = make(),
    past = make(),
    count = 0,
    turn = 0
  const list = <V>(make: () => V) => Array.from({length: PARTS}, make),
    was = list(() => new T.Matrix4()),
    v = new T.Vector3(),
    m = new T.Matrix4()
  const uniforms = {
    ...common,
    past: u<T.Texture | null>(null),
    inverse: u(new T.Matrix4()),
    before: u(new T.Matrix4()),
    view: u(new T.Matrix4()),
    nudge: u(new T.Vector2()),
    keep: u(0),
    parts: u(0),
    ball: u(new T.Vector4(0, -9, 0, 0)),
    partA: u(list(() => new T.Vector4())),
    partB: u(list(() => new T.Vector3())),
    moved: u(list(() => new T.Matrix4())),
  }
  const material = pass(
    uniforms,
    `
  uniform sampler2D frame,depth,past;uniform vec2 pixel,nudge;uniform mat4 inverse,before,view;uniform float keep;uniform int parts;
  uniform vec4 ball,partA[${PARTS}];uniform vec3 partB[${PARTS}];uniform mat4 moved[${PARTS}];${squeeze}${coc}${zfn}
  vec3 split(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),(c.r-c.b)*.5,dot(c,vec3(-.25,.5,-.25)));}
  vec3 joined(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
  vec4 earlier(vec2 uv){ // a sharp look-up between pixels: Catmull-Rom in five taps
    vec2 at=uv/pixel,mid=floor(at-.5)+.5,f=at-mid,a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),d=f*f*(-.5+.5*f),bc=b+c;
    vec2 p0=(mid-1.)*pixel,p1=(mid+c/bc)*pixel,p2=(mid+2.)*pixel;
    vec4 s=texture2D(past,vec2(p1.x,p0.y))*bc.x*a.y+texture2D(past,vec2(p0.x,p1.y))*a.x*bc.y+texture2D(past,p1)*bc.x*bc.y+texture2D(past,vec2(p2.x,p1.y))*d.x*bc.y+texture2D(past,vec2(p1.x,p2.y))*bc.x*d.y;
    return s/(bc.x*a.y+a.x*bc.y+bc.x*bc.y+d.x*bc.y+bc.x*d.y);
  }
  bool broken(vec4 v){return any(equal(floatBitsToUint(v)&0x7f800000u,uvec4(0x7f800000u)));}
  float edge(float silk){return mix(SOFT.y,SOFT.x,min(silk*SILK,1.))*BLUR;}
  void main(){
    vec3 sum=vec3(0.),mean=vec3(0.),square=vec3(0.);float weight=0.,front=2.,back=0.,low=9.,high=-9.,own=0.,least=1.,most=0.,mine=0.,bare=0.,room=0.,thick=0.,hazy=0.;vec3 thread=vec3(0.);vec2 lead=vec2(0.);
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
      vec2 o=vec2(x,y),q=vUv+o*pixel;vec4 t=texture2D(frame,q);vec3 c=split(squeezed(t.rgb));
      vec2 d=o-nudge;float w=exp(-2.3*dot(d,d));sum+=c*w;weight+=w;mean+=c;square+=c*c;
      float silk=clamp(t.a-1.,0.,1.);least=min(least,silk);most=max(most,silk);mine+=silk*w;float pure=silk*silk*silk*silk*w;thread+=c*pure;thick+=pure;
      if((x+y&1)==0){float z=texture2D(depth,q).x,b=blurOf(metres(z))*BLUR;low=min(low,b);high=max(high,b);float open=(1.-silk)*(1.-silk);bare+=open*clamp((abs(b)/BLUR-SOFT.x)/(SOFT.y-SOFT.x),0.,1.);room+=open;if(x==0&&y==0)own=b;if(z<front){front=z;lead=q;}back=max(back,z);}
    }
    sum/=weight;mean/=9.;mine/=weight;vec3 spread=sqrt(max(square/9.-mean*mean,0.));
    // Silk stays sharp, see thread.js. A point it covers in part is sharp in part, against the blur of what is behind it.
    // Such a point also holds some of the sharp picture behind the silk, and that would stand beside the strand as loose
    // dots. So where the background is blurred, the sharp part takes its colour from the silk alone. How blurred it is
    // there is the average of the points around that are not silk: a single one may be a hair of the leg that holds on.
    if(most>0.){float b=blurOf(metres(back))*BLUR,s=sign(b);b=abs(b);if(room>.3)b=mix(SOFT.x,SOFT.y,bare/room)*BLUR;hazy=smoothstep(SOFT.x*BLUR,SOFT.y*BLUR,b);thread/=max(thick,1e-20);sum=mix(sum,thread,hazy);mean=mix(mean,thread,hazy);own=s*min(b,edge(mine));float p=s*min(b,edge(least)),q=s*min(b,edge(most));low=min(p,q);high=max(p,q);}
    vec4 w=inverse*vec4(lead*2.-1.,front*2.-1.,1.);vec3 p=w.xyz/w.w,from=p;float loose=1.7;
    // On the animal: find the part this point belongs to and undo that part's own movement.
    bool near=distance(p,ball.xyz)<ball.w;
    if(near){
      float best=0.;int who=-1;
      for(int i=0;i<parts;i++){vec3 a=partA[i].xyz,ab=partB[i]-a,ap=p-a;float d=length(ap-ab*clamp(dot(ap,ab)/dot(ab,ab),0.,1.))-partA[i].w;if(d<best){best=d;who=i;}}
      if(who>=0){from=(moved[who]*vec4(p,1.)).xyz;loose=2.2;}
    }
    vec4 a=view*vec4(p,1.),b=before*vec4(from,1.);vec2 uv=vUv-(a.xy/a.w-b.xy/b.w)*.5;
    // What was not in the picture before, or beside the lens, has no past. Far outside there is not even a colour to be had, and
    // that would not go away by counting for nothing: nothing times no number is still no number.
    bool there=b.w>0.&&uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.;float k=there?keep:0.;if(!there)uv=vUv;
    vec4 old=earlier(uv);vec3 h=split(old.rgb);
    // What was there before may only differ from what is there now as far as the neighbours differ.
    vec3 away=h-mean,reach=abs(away)/(spread*loose+.002);float far=max(reach.x,max(reach.y,reach.z));if(far>1.)h=mean+away/far;
    // A leg that moves across the picture leaves bits of table in what was there before, and those would stand around it
    // as loose dots. There the past counts for less, and the neighbours stand in for the frames that are missing.
    if(near){float loss=there?max(clamp((far-.9)*1.5,0.,1.),smoothstep(.6,3.,length((uv-vUv)/pixel))):1.;k*=1.-.62*loss;sum=mix(sum,mean,.9*loss);}
    // Beside a strand that sweeps by, the past still shows the strand where it was: a dotted second line. So the past
    // only counts there while next to nothing moves, and where it agrees with what is there now: the same light and,
    // against a blurred background, as much silk.
    if(most>0.)k*=(1.-smoothstep(.4,2.,length((uv-vUv)/pixel)))*(1.-smoothstep(.6,1.4,abs(h.x-sum.x)/(spread.x+.004)))*(1.-hazy*smoothstep(.2,.45,abs(old.a-own)/((SOFT.y-SOFT.x)*BLUR)));
    vec4 result=vec4(joined(mix(sum,h,k)),mix(own,clamp(old.a,low,high),k));
    // One dot that is no number would be black for good and grow every frame, like an ink stain, until all is black. So none
    // ever gets into the past. The bits say it, since a compiler may take it that x is always x.
    if(broken(result))result=vec4(joined(sum),own);
    gl_FragColor=broken(result)?vec4(0.):result;
  }`,
  )
  const plain = new T.Matrix4(),
    clean = new T.Matrix4()
  let disposed = false
  return {
    texture: () => now.texture,
    forget() {
      count = 0
    },
    resize(w: number, h: number) {
      if (disposed) return
      now.setSize(w, h)
      past.setSize(w, h)
      count = 0
    },
    nudge(w: number, h: number) {
      if (disposed) return
      const [x, y] = HALTON[(turn = (turn + 1) % 16)]
      clean.copy(camera.projectionMatrix)
      plain.multiplyMatrices(clean, camera.matrixWorldInverse)
      camera.projectionMatrix.elements[8] -= (x * 2) / w
      camera.projectionMatrix.elements[9] -= (y * 2) / h
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      uniforms.nudge.value.set(x, y)
    },
    blend(draw: (material: M, target: T.WebGLRenderTarget) => void, animal: Animal | null) {
      if (disposed) return
      uniforms.inverse.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
      uniforms.view.value.copy(plain)
      if (!count) uniforms.before.value.copy(plain)
      const solid = animal?.solid || []
      uniforms.parts.value = solid.length
      solid.forEach(({on, a, b, r}, i) => {
        const w = on.matrixWorld
        v.copy(a).applyMatrix4(w)
        uniforms.partA.value[i].set(v.x, v.y, v.z, r * 0.001)
        uniforms.partB.value[i].copy(b).applyMatrix4(w)
        if (!count) was[i].copy(w)
        uniforms.moved.value[i].copy(was[i]).multiply(m.copy(w).invert())
        was[i].copy(w)
      })
      if (animal) {
        v.set(0, 0, 0).applyMatrix4(animal.root.matrixWorld)
        uniforms.ball.value.set(v.x, v.y, v.z, 0.026)
      }
      const next = past
      past = now
      now = next
      uniforms.past.value = past.texture
      uniforms.keep.value = Math.min(0.93, count / (count + 1))
      draw(material, now)
      count++
      uniforms.before.value.copy(plain)
      camera.projectionMatrix.copy(clean)
      camera.projectionMatrixInverse.copy(clean).invert()
    },
    dispose() {
      if (disposed) return
      disposed = true
      now.dispose()
      past.dispose()
      material.dispose()
      uniforms.past.value = null
    },
  }
}

export type Steady = ReturnType<typeof createSteady>

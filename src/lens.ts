import {createPace} from './pace.ts'
import {LOOK, LOOKS} from './phone.ts'
import * as T from 'three'
import {createSteady, squeeze} from './steady.ts'
import {batches, compileView, drawables, drawBatch} from './warmup.ts'
import type {Animal} from './steady.ts'
import type {CompileView, Drawable} from './warmup.ts'

interface Paper {
  width?: number
  height?: number
  getContext(kind: '2d'): {drawImage(from: HTMLCanvasElement, x: number, y: number): void} | null
}
interface LensWindow {
  innerWidth?: number
  innerHeight?: number
  devicePixelRatio?: number
  location?: {search: string}
  document?: {createElement(kind: 'canvas'): Paper}
  addEventListener?(kind: 'resize', listener: () => void): void
  removeEventListener?(kind: 'resize', listener: () => void): void
}
interface LensRenderer {
  shadowMap: {enabled?: boolean; type?: T.ShadowMapType}
  debug: {checkShaderErrors?: boolean}
  info: {autoReset?: boolean; programs: {cacheKey: string}[] | null; reset(): void}
  setSize(width: number, height: number, style?: boolean): void
  getRenderTarget(): T.WebGLRenderTarget | null
  setRenderTarget(target: T.WebGLRenderTarget | null): void
  render(scene: T.Object3D, camera: T.Camera): void
}
interface Shader<U extends T.ShaderMaterial['uniforms']> extends T.ShaderMaterial {
  uniforms: U
}
type Program = NonNullable<T.WebGLRenderer['info']['programs']>[number] & {isReady(): boolean}
export interface Shot {
  time: number
  near: number
  far: number
  aperture?: number
  speed?: number
  fade?: number
  exposure?: number
  grey?: number
  eyes?: number
  gaze?: T.Vector2 | null
  movers?: T.Vector3[] | null
  animal?: Animal | null
  mist?: number
  settled?: boolean
}
interface Rehearsal {
  tell?: () => void
  shadows?: boolean
  most?: () => number
}

const full = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
const u = <V>(value: V): {value: V} => ({value})

export function createLens(
  canvas: HTMLCanvasElement | null,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  sun: T.DirectionalLight,
  {renderer: injectedRenderer, win = globalThis}: {renderer?: LensRenderer; win?: LensWindow} = {},
) {
  const passes: T.ShaderMaterial[] = []
  const pass = <U extends T.ShaderMaterial['uniforms']>(uniforms: U, fragmentShader: string) =>
    passes[
      passes.push(
        new T.ShaderMaterial({
          uniforms,
          vertexShader: full,
          fragmentShader: 'varying vec2 vUv;\n' + fragmentShader,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      ) - 1
    ] as Shader<U>
  const renderer =
    (injectedRenderer as T.WebGLRenderer) ||
    new T.WebGLRenderer({canvas: canvas!, powerPreference: 'high-performance', alpha: false, antialias: false})
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.NoToneMapping
  renderer.debug.checkShaderErrors = new URLSearchParams(win.location?.search ?? '').has('test')
  renderer.info.autoReset = false
  const half = {
    type: T.HalfFloatType,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  }
  const frame = new T.WebGLRenderTarget(4, 4, {
    type: T.HalfFloatType,
    samples: Number(new URLSearchParams(win.location?.search ?? '').get('aa')) || LOOK.samples,
    depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType),
  })
  const beams = new T.WebGLRenderTarget(4, 4, half),
    scratch = beams.clone(),
    pre = new T.WebGLRenderTarget(4, 4, half)
  const mips = Array.from({length: 5}, () => new T.WebGLRenderTarget(4, 4, half)),
    ups = Array.from({length: 4}, () => new T.WebGLRenderTarget(4, 4, half))
  const near = camera.near,
    far = camera.far
  const common = {
    frame: u(frame.texture),
    depth: u(frame.depthTexture),
    pixel: u(new T.Vector2()),
    sharp: u(new T.Vector2(0.1, 0.1)),
    aperture: u(1),
    time: u(0),
  }
  const zfn = `float metres(float z){return ${near.toFixed(5)}*${far.toFixed(2)}/(${far.toFixed(2)}-z*(${far.toFixed(2)}-${near.toFixed(5)}));}
  float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`
  const coc = `uniform vec2 sharp;uniform float aperture;
  // Signed blur radius as a fraction of frame height. Negative is in front of the sharp band.
  float blurOf(float d){return clamp(aperture*(d-clamp(d,sharp.x,sharp.y))/max(d,1e-3)*.0105,-.013,.0105);}`

  const steady = createSteady(pass, frame, common, camera, coc, zfn),
    held = u<T.Texture | null>(null)

  const mBeam = pass(
    {
      depth: common.depth,
      inverse: u(new T.Matrix4()),
      eye: u(new T.Vector3()),
      shadowMap: u<T.Texture | null>(null),
      shadowMatrix: u(new T.Matrix4()),
      sunDir: u(new T.Vector3()),
      time: common.time,
      mist: u(1),
    },
    `
  #include <packing>
  uniform sampler2D depth,shadowMap;uniform mat4 inverse,shadowMatrix;uniform vec3 eye,sunDir;uniform float time,mist;
  ${zfn}
  void main(){
    float z=texture2D(depth,vUv).x;vec4 w=inverse*vec4(vUv*2.-1.,z*2.-1.,1.);vec3 end=w.xyz/w.w,ray=end-eye;
    float len=min(length(ray),2.6);ray=normalize(ray);
    float jitter=hash(gl_FragCoord.xy),sum=0.;
    for(int i=0;i<22;i++){
      float t=(float(i)+jitter)/22.;t=t*t*len;vec3 p=eye+ray*t;
      vec4 s=shadowMatrix*vec4(p,1.);s.xyz/=s.w;
      float open=(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.)?step(s.z-.0006,unpackRGBAToDepth(texture2D(shadowMap,s.xy))):0.;
      float haze=.75+.25*sin(p.x*9.+time*.25+sin(p.y*13.-time*.2)*1.4)*sin(p.z*11.+time*.17);
      sum+=open*haze*2.*sqrt(t/len)*len/22.;
    }
    float g=.62,c=dot(ray,sunDir),phase=(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);
    gl_FragColor=vec4(vec3(sum*(.35+phase)*.05*mist),1.);
  }`,
  )
  const mSoft = pass(
    {map: u<T.Texture | null>(null), step: u(new T.Vector2()), paired: u(false)},
    `
  uniform sampler2D map;uniform vec2 step;uniform bool paired;
  void main(){
    vec4 c=vec4(0.);
    if(paired){
      c=2.*(texture2D(map,vUv-2.5*step)+texture2D(map,vUv-.5*step)+texture2D(map,vUv+1.5*step))+texture2D(map,vUv+3.*step);
    }else{
      for(int i=-3;i<=3;i++)c+=texture2D(map,vUv+step*float(i));
    }
    gl_FragColor=c/7.;
  }`,
  )
  const mPre = pass(
    {held, frame: common.frame, pixel: common.pixel, beams: u(beams.texture)},
    `
  uniform sampler2D held,frame,beams;uniform vec2 pixel;${squeeze}
  void main(){
    // Weigh down fireflies while shrinking, and keep the nearest blur. A blur above one says that silk is in it.
    vec3 c=vec3(0.);float w=0.,b=1.,silk=0.;
    for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*pixel;vec4 t=texture2D(held,vUv+o);vec3 s=min(opened(t.rgb),vec3(40.));float k=1./(1.+max(s.r,max(s.g,s.b)));c+=s*k;w+=k;b=min(b,t.a/BLUR);silk=max(silk,max(texture2D(frame,vUv+o*2.).a,texture2D(frame,vUv+(i<2?vec2(o.x,0.):vec2(0.,o.x))*4.).a));}
    c=c/w+texture2D(beams,vUv).rgb*vec3(1.,.8,.56);
    gl_FragColor=vec4(c,silk>1.01?2.:b);
  }`,
  )
  const mBokeh = pass(
    {map: u(pre.texture), ratio: u(1), time: common.time, eyes: u(0)},
    `
  uniform sampler2D map;uniform float ratio,eyes;${zfn}
  void main(){
    vec4 mid=texture2D(map,vUv);float reach=.013,spin=hash(gl_FragCoord.xy)*6.2832;
    // Silk is laid over the blurred picture later, so it stays out of it here. Only the six wide eyes see it in this one.
    bool silk=mid.a>.02;float w=silk?max(eyes,.0001):1.,front=0.;vec3 sum=mid.rgb*w;
    for(int i=1;i<49;i++){
      float r=sqrt(float(i)/48.),a=float(i)*2.399963+spin;
      vec2 o=vec2(cos(a)*ratio,sin(a))*r*reach;vec4 s=texture2D(map,vUv+o);
      bool thread=s.a>.02;float rad=r*reach,size=thread?0.:abs(s.a);
      // Things behind the focus cannot bleed over sharp things in front of them.
      if(!silk&&s.a>mid.a&&s.a>0.)size=min(size,abs(mid.a)*1.6);
      float k=smoothstep(rad-.0016,rad+.0004,size)*(thread?eyes:1.);if(silk&&!thread)k+=.02*(1.-r); // whatever is nearest beside it, if nothing there is blurred this far
      sum+=s.rgb*k;w+=k;if(s.a<0.)front+=k;
    }
    gl_FragColor=vec4(sum/w,clamp(front/18.,0.,1.));
  }`,
  )
  const mFill = pass(
    {map: u(scratch.texture), step: u(new T.Vector2())},
    `
  uniform sampler2D map;uniform vec2 step;
  void main(){
    vec4 ring=texture2D(map,vUv+vec2(-.5,-1.)*step)+texture2D(map,vUv+vec2(1.,-.5)*step)
             +texture2D(map,vUv+vec2(.5,1.)*step)+texture2D(map,vUv+vec2(-1.,.5)*step);
    gl_FragColor=(texture2D(map,vUv)+2.*ring)/9.;
  }`,
  )
  const mDown = pass(
    {map: u<T.Texture | null>(null), pixel: u(new T.Vector2()), first: u(0)},
    `uniform sampler2D map;uniform vec2 pixel;uniform float first;
  vec3 s(vec2 o){vec3 c=min(texture2D(map,vUv+o*pixel).rgb,vec3(30.));if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.9,3.2,l);}return c;}
  void main(){gl_FragColor=vec4((s(vec2(0.))*4.+s(vec2(1.,1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.))+s(vec2(-1.,-1.))+(s(vec2(1.4,0.))+s(vec2(-1.4,0.))+s(vec2(0.,1.4))+s(vec2(0.,-1.4)))*2.)/16.,1.);}`,
  )
  const mUp = pass(
    {map: u<T.Texture | null>(null), base: u<T.Texture | null>(null), pixel: u(new T.Vector2())},
    `uniform sampler2D map,base;uniform vec2 pixel;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture2D(map,vUv+vec2(x,y)*pixel).rgb*(x==0?2.:1.)*(y==0?2.:1.);gl_FragColor=vec4(c/16.*.95+texture2D(base,vUv).rgb,1.);}`,
  )
  const mEnd = pass(
    {
      held,
      pixel: common.pixel,
      beams: u(beams.texture),
      bokeh: u(pre.texture),
      bloom: u(ups[0].texture),
      speed: u(0),
      fade: u(0),
      exposure: u(1),
      grey: u(0),
      eyes: u(0),
      gaze: u(new T.Vector2()),
      span: u(new T.Vector2(1, 1)),
      movers: u(Array.from({length: 8}, () => new T.Vector3())),
    },
    `
  uniform sampler2D held,beams,bokeh,bloom;uniform vec2 pixel;uniform float speed,fade,exposure,grey,eyes;uniform vec2 gaze,span;uniform vec3 movers[8];${squeeze}
  // AgX, Troy Sobotka. Polynomial fit by Benjamin Wrensch.
  vec3 agx(vec3 v){
    v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v;
    v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.);
    vec3 a=v*v,b=a*a;v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
    float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.22,1.24,1.27));v=l+1.32*(v-l);
    v=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v;
    return clamp(v,0.,1.);
  }
  void main(){
    vec2 p=vUv-.5;float r=dot(p,p);vec2 q=vUv;
    vec4 own=texture2D(held,q);float b=own.a/BLUR;
    vec3 round=(texture2D(held,q+vec2(pixel.x,0.)).rgb+texture2D(held,q-vec2(pixel.x,0.)).rgb+texture2D(held,q+vec2(0.,pixel.y)).rgb+texture2D(held,q-vec2(0.,pixel.y)).rgb)*.25;
    vec3 sharp=opened(clamp(own.rgb+(own.rgb-round)*.22,0.,.985));
    if(speed>.01){sharp=vec3(0.);for(int i=0;i<8;i++)sharp+=opened(texture2D(held,q-p*speed*float(i)*.0065*smoothstep(.02,.3,r)).rgb);sharp/=8.;}
    sharp+=texture2D(beams,q).rgb*vec3(1.,.8,.56);
    vec4 soft=texture2D(bokeh,q);
    float k=max(smoothstep(SOFT.x,SOFT.y,abs(b)),soft.a);
    vec3 c=mix(sharp,soft.rgb,k)+texture2D(bloom,q).rgb*.055;
    if(eyes>.001){
      // Six wide eyes: a soft picture in which anything that moves lights up.
      vec3 wide=vec3(0.);float w=0.;for(int i=0;i<28;i++){float e=float(i),a=e*2.399963,s=sqrt((e+.5)/28.);wide+=texture2D(bokeh,q+vec2(cos(a)*span.y/span.x,sin(a))*s*.02).rgb;w+=1.;}
      wide/=w;float l=dot(wide,vec3(.3,.59,.11));wide=mix(wide,vec3(l)*vec3(.9,1.02,1.),.6);
      for(int i=0;i<8;i++){vec2 o=(q-movers[i].xy)*vec2(span.x/span.y,1.);wide+=vec3(1.3,.85,.25)*movers[i].z*exp(-dot(o,o)*900.)*.55;}
      // Two big eyes: sharp, five degrees across, and free to wander.
      float off=length(atan((q*2.-1.)*span)-gaze);
      c=mix(c,mix(wide*1.5,c*2.,1.-smoothstep(.04,.05,off)),eyes);
    }
    c*=exposure*(1.-.62*smoothstep(.1,.62,r));
    c=agx(c);
    c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*vec3(1.02,.98,.92),grey);
    c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.006; // enough to hide banding, and it stands still
    gl_FragColor=vec4(c*(1.-fade),1.);
  }`,
  )
  const quad = new T.Mesh<T.PlaneGeometry, T.ShaderMaterial>(new T.PlaneGeometry(2, 2), mEnd),
    post = new T.Scene(),
    flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false
  post.add(quad)
  const draw = (material: T.ShaderMaterial, target: T.WebGLRenderTarget | null) => {
    quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(post, flat)
  }
  let W = 0,
    H = 0,
    quality = 1,
    stale = false,
    disposed = false,
    warmTimer: ReturnType<typeof setTimeout> | 0 = 0
  function resize() {
    if (disposed) return
    const dpr = Math.min(win.devicePixelRatio || 1, LOOK.dpr) * quality
    shape(
      Math.max(2, Math.round((win.innerWidth || 640) * dpr)),
      Math.max(2, Math.round((win.innerHeight || 360) * dpr)),
    )
  }
  function shape(w: number, h: number) {
    if (w === W && h === H) return
    W = w
    H = h
    renderer.setSize(w, h, false)
    frame.setSize(w, h)
    steady.resize(w, h)
    const hw = w >> 1,
      hh = h >> 1
    for (const t of [pre, scratch, beams]) t.setSize(hw, hh)
    mips.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2))))
    ups.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2))))
    common.pixel.value.set(1 / w, 1 / h)
    mBokeh.uniforms.ratio.value = h / w
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const fit = () => {
    if (stale && !disposed) {
      stale = false
      resize()
    }
  }
  function still(w: number, h: number, draw: (width: number, height: number) => void) {
    fit()
    const k = LOOK === LOOKS.phone ? Math.min(1, Math.sqrt((W * H) / (w * h))) : 1,
      sheet = win.document!.createElement('canvas') as HTMLCanvasElement
    shape((sheet.width = Math.round(w * k)), (sheet.height = Math.round(h * k)))
    try {
      draw(W, H)
      sheet.getContext('2d')!.drawImage(renderer.domElement, 0, 0)
      return sheet
    } catch (e) {
      sheet.width = sheet.height = 0
      throw e
    } finally {
      stale = true
      steady.forget()
    }
  }
  const onResize = () => {
    stale = true
  }
  resize()
  win.addEventListener?.('resize', onResize)
  function render({
    time,
    near,
    far,
    aperture = 1,
    speed = 0,
    fade = 0,
    exposure = 1,
    grey = 0,
    eyes = 0,
    gaze = null,
    movers = null,
    animal = null,
    mist = 1,
    settled = false,
  }: Shot) {
    if (disposed) return
    fit()
    renderer.info.reset()
    common.time.value = time
    common.sharp.value.set(near, far)
    common.aperture.value = aperture
    steady.nudge(W, H)
    renderer.setRenderTarget(frame)
    scene.matrixWorldAutoUpdate = !settled
    try {
      renderer.render(scene, camera)
    } finally {
      scene.matrixWorldAutoUpdate = true
    }
    const b = mBeam.uniforms
    b.mist.value = mist
    b.shadowMap.value = sun.shadow.map!.texture
    b.shadowMatrix.value.copy(sun.shadow.matrix)
    b.eye.value.copy(camera.position)
    b.sunDir.value.copy(sun.position).sub(sun.target.position).normalize()
    b.inverse.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
    draw(mBeam, beams)
    steady.blend(draw, animal)
    held.value = steady.texture()
    mSoft.uniforms.paired.value = W % 2 === 0
    mSoft.uniforms.map.value = beams.texture
    mSoft.uniforms.step.value.set(2 / W, 0)
    draw(mSoft, scratch)
    mSoft.uniforms.paired.value = H % 2 === 0
    mSoft.uniforms.map.value = scratch.texture
    mSoft.uniforms.step.value.set(0, 2 / H)
    draw(mSoft, beams)
    draw(mPre, pre)
    let from = pre
    mips.forEach((t, i) => {
      mDown.uniforms.map.value = from.texture
      mDown.uniforms.first.value = i ? 0 : 1
      mDown.uniforms.pixel.value.set(1 / from.width, 1 / from.height)
      draw(mDown, t)
      from = t
    })
    mBokeh.uniforms.eyes.value = eyes
    draw(mBokeh, scratch)
    mFill.uniforms.step.value.set(1 / scratch.width, 1 / scratch.height)
    draw(mFill, pre)
    for (let i = 3; i >= 0; i--) {
      mUp.uniforms.map.value = (i === 3 ? mips[4] : ups[i + 1]).texture
      mUp.uniforms.base.value = mips[i].texture
      const t = mUp.uniforms.map.value.image as {width: number; height: number}
      mUp.uniforms.pixel.value.set(1 / t.width, 1 / t.height)
      draw(mUp, ups[i])
    }
    Object.assign(mEnd.uniforms.speed, {value: speed})
    mEnd.uniforms.fade.value = fade
    mEnd.uniforms.exposure.value = exposure
    mEnd.uniforms.grey.value = grey
    mEnd.uniforms.eyes.value = eyes
    if (eyes > 0.001) {
      const t = Math.tan((camera.fov * Math.PI) / 360)
      mEnd.uniforms.span.value.set(t * camera.aspect, t)
      movers?.forEach((m, i) => mEnd.uniforms.movers.value[i].copy(m))
      if (gaze) mEnd.uniforms.gaze.value.copy(gaze)
    }
    draw(mEnd, null)
  }
  async function warm(
    things: CompileView,
    onPart: (share: number) => void = () => {},
    pause: (() => Promise<void>) | null = null,
  ) {
    if (disposed) return
    const had = new Set(renderer.info.programs),
      into = (t: T.WebGLRenderTarget | null, job: () => void) => {
        const was = renderer.getRenderTarget()
        renderer.setRenderTarget(t)
        try {
          job()
        } finally {
          renderer.setRenderTarget(was)
        }
      }
    const compile = (object: CompileView) => {
      if (!disposed) into(frame, () => renderer.compile(object as T.Object3D, camera, scene))
    }
    if (pause) await batches(drawables(things), pause, batch => compile(compileView(batch)))
    else compile(things)
    if (disposed) return
    const kinds = new T.Group(),
      end = new T.Group()
    for (const m of passes) (m === mEnd ? end : kinds).add(new T.Mesh(quad.geometry, m))
    into(frame, () => renderer.compile(kinds, flat))
    into(null, () => renderer.compile(end, flat))
    for (;;) {
      if (disposed) return
      const list = (renderer.info.programs as Program[]).filter(p => !had.has(p)),
        done = list.filter(p => p.isReady()).length
      onPart(list.length ? done / list.length : 1)
      if (done === list.length) return
      await new Promise<void>(r => {
        warmTimer = setTimeout(() => {
          warmTimer = 0
          r()
        }, 30)
      })
    }
  }
  async function rehearse(
    things: Drawable[],
    lights: T.Object3D[],
    sky: T.Texture | null,
    pause: () => Promise<void>,
    {tell = () => {}, shadows = false, most}: Rehearsal = {},
  ) {
    if (disposed) return
    const eye = camera.clone(),
      spot = new T.WebGLRenderTarget(4, 4, {type: T.HalfFloatType, samples: frame.samples}),
      plain = new T.WebGLRenderTarget(4, 4, {type: T.HalfFloatType})
    eye.layers.set(5)
    try {
      await batches(
        things,
        pause,
        batch => {
          if (disposed) return
          drawBatch(renderer, scene, eye, lights, sky, spot, plain, batch, shadows)
          for (let i = 0; i < batch.length; i++) tell()
        },
        most,
      )
    } finally {
      spot.dispose()
      plain.dispose()
    }
  }
  const pace = createPace()
  function adapt(ms: number) {
    if (disposed) return
    const q = pace(ms)
    if (q !== quality) {
      quality = q
      stale = true
    }
  }
  function dispose() {
    if (disposed) return
    disposed = true
    clearTimeout(warmTimer)
    warmTimer = 0
    win.removeEventListener?.('resize', onResize)
    steady.dispose()
    frame.depthTexture?.dispose()
    frame.dispose()
    for (const t of [beams, pre, scratch, ...mips, ...ups]) t.dispose()
    for (const m of [mBeam, mSoft, mPre, mBokeh, mFill, mDown, mUp, mEnd]) m.dispose()
    quad.geometry.dispose()
  }
  return {
    renderer,
    render,
    still,
    adapt,
    warm,
    rehearse,
    forget: steady.forget,
    size: (): [width: number, height: number] => {
      fit()
      return [W, H]
    },
    quality: () => quality,
    dispose,
  }
}

export type Lens = ReturnType<typeof createLens>

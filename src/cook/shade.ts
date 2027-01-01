import * as T from 'three'
import {field, probeGLSL} from '../light.ts'
import {fourBones} from './bones.ts'
import {FLOOR} from './plan.ts'
import type {Drawn} from './bones.ts'
import type {Foot} from './plan.ts'

type Lamp = (T.Object3D & {isDirectionalLight?: undefined}) | T.DirectionalLight
type Kitchen = Pick<
  typeof field,
  'probeA' | 'probeB' | 'probeOrigin' | 'probeStep' | 'probeCount' | 'probeRange' | 'settled'
>

const HALF = 0.95,
  FAR = 3.2
export function createShade(renderer: T.WebGLRenderer, toSun: T.Vector3, size: number) {
  const depth = new T.DepthTexture(size, size, T.UnsignedIntType)
  depth.compareFunction = T.LessEqualCompare
  depth.minFilter = depth.magFilter = T.LinearFilter
  const target = new T.WebGLRenderTarget(size, size, {depthTexture: depth, generateMipmaps: false}),
    eye = new T.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0.02, FAR),
    dark = new T.Scene(),
    black = new T.MeshBasicMaterial({colorWrite: false, side: T.DoubleSide}),
    bent = fourBones(black.clone(), 'cook black')
  const matrix = new T.Matrix4(),
    to = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1),
    on = {value: 0},
    side = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), toSun).normalize(),
    up = new T.Vector3().crossVectors(toSun, side),
    at = new T.Vector3(),
    step = (2 * HALF) / size,
    copies: [copy: T.Mesh, mesh: T.Mesh][] = []
  dark.matrixWorldAutoUpdate = true
  return {
    uniforms: {selfMap: {value: depth}, selfMatrix: {value: matrix}, selfOn: on},
    add(mesh: Drawn) {
      const o = mesh.isSkinnedMesh ? new T.SkinnedMesh(mesh.geometry, bent) : new T.Mesh(mesh.geometry, black)
      if (mesh.isSkinnedMesh)
        (o as T.SkinnedMesh<T.BufferGeometry, T.MeshBasicMaterial>).bind(mesh.skeleton, mesh.bindMatrix)
      o.frustumCulled = false
      o.matrixAutoUpdate = false
      dark.add(o)
      copies.push([o, mesh])
    },
    shoot(centre: T.Vector3) {
      at.copy(centre)
      for (const a of [side, up]) {
        const d = at.dot(a)
        at.addScaledVector(a, Math.round(d / step) * step - d)
      }
      eye.position.copy(at).addScaledVector(toSun, FAR / 2)
      eye.up.copy(up)
      eye.lookAt(at)
      eye.updateMatrixWorld()
      for (const [o, mesh] of copies) {
        o.matrix.copy(mesh.matrixWorld)
        o.matrixWorldNeedsUpdate = true
        o.visible = mesh.visible
      }
      const was = renderer.getRenderTarget(),
        auto = renderer.autoClear
      renderer.autoClear = true
      try {
        renderer.setRenderTarget(target)
        renderer.render(dark, eye)
      } finally {
        renderer.setRenderTarget(was)
        renderer.autoClear = auto
      }
      matrix.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).premultiply(to)
      on.value = 1
    },
    dispose() {
      target.dispose()
      depth.dispose()
      black.dispose()
      bent.dispose()
    },
  }
}
export function createSoles() {
  const geometry = new T.PlaneGeometry(0.24, 0.44).rotateX(-Math.PI / 2),
    material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      uniforms: {shown: {value: 0}},
      vertexShader:
        'attribute float lift;varying vec2 p;varying float up;void main(){p=(uv-.5)*vec2(.24,.44);up=modelMatrix[1][1];gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 p;varying float up;uniform float shown;void main(){
    vec2 q=abs(p)-vec2(.030,.120);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.020,close=1.-smoothstep(-.014,.012,d),wide=exp(-max(d,0.)*max(d,0.)/.0013)*(1.-smoothstep(.02,.055,d));
    gl_FragColor=vec4(0.,0.,0.,clamp(close*.55+wide*.42,0.,.9)*shown*up);}`,
    })
  const group = new T.Group(),
    pair = [0, 1].map(() => {
      const o = new T.Mesh(geometry, material)
      o.renderOrder = 1
      group.add(o)
      return o
    })
  return {
    group,
    follow(feet: Foot[], shown: number) {
      material.uniforms.shown.value = shown
      feet.forEach((f, i) => {
        const o = pair[i],
          s = -Math.sin(f.yaw),
          c = -Math.cos(f.yaw)
        o.position.set(f.x + s * 0.055, FLOOR + 0.0015, f.z + c * 0.055)
        o.rotation.y = f.yaw + f.side * -0.12
        o.scale.set(1, Math.max(0.05, 1 - f.lift * 14), 1)
      })
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
export function createCast(scene: T.Scene, shade: Pick<Shade, 'uniforms'>, taps: number) {
  const lights: T.DirectionalLight[] = []
  scene.traverse((o: Lamp) => {
    if (o.isDirectionalLight && o.castShadow) lights.push(o)
  })
  const bright = (l: T.Light) => l.color.r + l.color.g + l.color.b,
    sun = lights.find(l => bright(l) > 0),
    close = lights.find(l => bright(l) === 0)
  if (!sun) return {group: new T.Group(), follow() {}, dispose() {}}
  const uniforms = {
    ...shade.uniforms,
    ...(['probeA', 'probeB', 'probeOrigin', 'probeStep', 'probeCount', 'probeRange', 'settled'] as const).reduce(
      (o, k) => ({...o, [k]: field[k]}),
      {} as Kitchen,
    ),
    sunMap: {value: null as T.Texture | null},
    sunMatrix: {value: sun.shadow.matrix},
    closeMatrix: {value: close?.shadow.matrix ?? new T.Matrix4()},
    near: {value: close ? 1 : 0},
    sunlight: {value: new T.Color()},
    shown: {value: 0},
  }
  const geometry = new T.PlaneGeometry(1.7, 0.94).rotateX(-Math.PI / 2),
    material = new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      blending: T.CustomBlending,
      blendSrc: T.ZeroFactor,
      blendDst: T.SrcColorFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
      vertexShader:
        'varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `
    #include <packing>
    ${probeGLSL}
    varying vec3 p;uniform highp sampler2DShadow selfMap;uniform sampler2D sunMap;uniform mat4 selfMatrix,sunMatrix,closeMatrix;uniform float selfOn,near,shown;uniform vec3 sunlight;
    void main(){
      vec3 c=(selfMatrix*vec4(p,1.)).xyz;if(selfOn<.5||any(lessThan(c,vec3(.01)))||any(greaterThan(c,vec3(.99))))discard;
      float a=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),open=0.;
      for(int i=0;i<${taps};i++){float k=float(i)*2.399963+a;open+=texture(selfMap,vec3(c.xy+vec2(cos(k),sin(k))*sqrt((float(i)+.5)/${taps}.)*.0034,c.z-.002));}
      float dark=1.-open/${taps}.;if(dark<=0.)discard;
      vec4 s=sunMatrix*vec4(p+vec3(0.,.002,0.),1.);s.xyz/=s.w;dark*=step(s.z-.00094,unpackRGBAToDepth(texture2D(sunMap,s.xy)));
      vec3 n=(closeMatrix*vec4(p,1.)).xyz;vec2 e=abs(n.xy-.5);dark*=1.-near*(1.-smoothstep(.47,.495,max(e.x,e.y)))*step(abs(n.z-.5),.5);
      if(dark<=0.)discard;vec3 rest=bounce(p,vec3(0.,1.,0.));gl_FragColor=vec4(mix(vec3(1.),rest/(rest+sunlight),dark*shown),1.);
    }`,
    }),
    o = new T.Mesh(geometry, material),
    group = new T.Group()
  o.position.y = 0.0005
  group.add(o)
  return {
    group,
    follow(shown: number) {
      const down = Math.max(0, up.copy(sun.position).sub(sun.target.position).normalize().y)
      uniforms.shown.value = shown
      uniforms.sunMap.value = sun.shadow.map?.texture ?? null
      uniforms.sunlight.value.copy(sun.color).multiplyScalar((sun.intensity * down) / Math.PI)
      o.visible = !!sun.shadow.map
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
const up = new T.Vector3()

export type Shade = ReturnType<typeof createShade>
export type Soles = ReturnType<typeof createSoles>
export type Cast = ReturnType<typeof createCast>

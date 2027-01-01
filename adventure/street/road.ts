import * as T from 'three'
import {puddles as pools} from './remix.config.ts'
export {pools}
type Pool = [x: number, z: number, width: number, height: number]

export const wet = (x: number, z: number) => {
  const edge = 0.042 * Math.sin(x * 61 + Math.sin(z * 48)) + 0.064 * Math.cos(z * 39 + Math.sin(x * 50))
  return pools.some(([a, b, w, h]) => Math.hypot((x - a) / w, (z - b) / h) + edge < 0.99)
}
export function street(scene: T.Object3D, images: T.Texture[], reflection: T.WebGLRenderTarget) {
  const [map, norm, arm, light] = images
  map.colorSpace = T.SRGBColorSpace
  for (const a of [map, norm, arm]) {
    a.wrapS = a.wrapT = T.RepeatWrapping
    a.anisotropy = 16
    a.repeat.set(61, 61)
  }
  const base = new T.MeshStandardMaterial({
    map,
    normalMap: norm,
    normalScale: new T.Vector2(1.19, 1.19),
    roughnessMap: arm,
    roughness: 0.74,
  })
  const rings = Array.from({length: 20}, () => new T.Vector4(0, 0, -50, 0))
  const strength = new Float64Array(pools.length)
  function clipMirror(camera: T.Camera) {
    const e = camera.matrixWorld.elements,
      p = camera.projectionMatrix.elements
    const horizon = e[5] > 0 ? ((e[9] + Math.abs(e[1]) / p[0]) * p[5]) / e[5] : 1
    strength.fill(0)
    for (let i = 0; i < active.value; i++) {
      const wave = packed[i]
      for (const [j, [x, z, w, h]] of pools.entries()) {
        if (Math.hypot((wave.x - x) / w, (wave.y - z) / h) < 1.15)
          strength[j] += 0.145 * Math.exp(-1.9 * (clock.value - wave.z))
      }
    }
    const margin = 0.31 * (0.003 + Math.max(...strength))
    const y = T.MathUtils.clamp(
      Math.floor((0.5 - 0.5 * horizon - margin) * reflection.height) - 4,
      0,
      reflection.height,
    )
    reflection.scissorTest = true
    reflection.scissor.set(0, y, reflection.width, reflection.height - y)
  }
  const active = {value: 0},
    packed = rings.map(v => v.clone())
  let slot = 0
  const clock = {value: 0},
    res = {value: new T.Vector2()}
  base.onBeforeCompile = s => {
    s.uniforms.streetFrame = {value: scene.matrixWorld}
    Object.assign(s.uniforms, {
      atlas: {value: light},
      mirrorMap: {value: reflection.texture},
      pools: {value: pools.map(p => new T.Vector4(...(p as Pool)))},
      rings: {value: packed},
      activeWaves: active,
      elapsed: clock,
      res,
    })
    s.vertexShader =
      'varying vec3 streetPos;\n' +
      s.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nstreetPos=(modelMatrix*vec4(transformed,1.)).xyz;',
      )
    s.fragmentShader =
      `
 varying vec3 streetPos;
 uniform mat4 streetFrame;
 uniform sampler2D atlas,mirrorMap;
 uniform vec4 pools[9],rings[20];
 uniform float elapsed;
 uniform int activeWaves;
 uniform vec2 res;
 ` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
 #include <map_fragment>
 // The atlas, paint and ripple origins all belong to the street. Fresnel
 // uses the unshifted camera-to-fragment vector in world space below.
 vec2 pt=streetPos.xz-streetFrame[3].xz;
 vec3 baked=texture2D(atlas,clamp((vec2(pt.x,-pt.y)+vec2(6.,3.))/12.,.166,.834)).rgb*1.4;
 float grit=diffuseColor.r*1.76; diffuseColor.rgb*=vec3(1.17,1.48,1.81);
 float weather=smoothstep(.063,.17,grit+.045*sin(pt.x*28.+pt.y*8.));
 float zebra=abs(mod(pt.x+.3,1.2)-.6);
 float white=(1.-smoothstep(.214,.219,zebra+grit*.037))*smoothstep(.47,.475,-pt.y)*(1.-smoothstep(6.4,6.405,-pt.y));
 // A pair of worn paint dashes identifies the protected centre between the two streams.
 float seam=abs(pt.y+1.065);
 float refuge=1.-smoothstep(.008,.011,abs(seam-.086)+grit*.005);
 float dash=1.-smoothstep(.040,.043,abs(mod(pt.x+.06,.12)-.06)+grit*.01);
 float yellow=max(dash*refuge,1.-smoothstep(.016,.02,abs(abs(pt.y+1.065)-.67)+grit*.012));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.57,.54,.45)*(.52+grit*2.),white*weather);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.43,.045),yellow*weather);
 diffuseColor.rgb*=mix(vec3(.38,.52,.68),baked*1.11,.77);
 float edge=9.;vec4 basin=pools[0];
 for(int i=0;i<9;i++){vec4 pool=pools[i];float e=length((pt-pool.xy)/pool.zw);if(e<edge){edge=e;basin=pool;}}
 edge+=.042*sin(pt.x*61.+sin(pt.y*48.))+.064*cos(pt.y*39.+sin(pt.x*50.))+.34*(grit-.16);
 float wet=1.-smoothstep(.94,1.035,edge);
 diffuseColor.rgb*=.65+.32*smoothstep(1.,1.6,edge);
 `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
 #include <roughnessmap_fragment>
 roughnessFactor=mix(max(.31,roughnessFactor),.18,wet);
 `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
 #include <normal_fragment_maps>
 // The two footfalls in each impulse share phase. Sum signed surface
 // gradients before lighting, so crests can reinforce or cancel.
 vec2 slope=vec2(0.);
 float footprint=max(length(dFdx(pt)),length(dFdy(pt)));
 if(wet>.001){
   vec2 flow=vec2(sin(pt.y*76.+pt.x*26.),cos(pt.x*58.-pt.y*31.));
   slope=.003*flow;
   for(int j=0;j<activeWaves;j++){
     vec4 wave=rings[j];float age=elapsed-wave.z;
     if(length((wave.xy-basin.xy)/basin.zw)<1.14){
       vec2 delta=pt-wave.xy;
       float r=length(delta);
       float radius=age*wave.w;
       if(r>radius+.054)continue;
       vec2 dir=delta/max(.0002,r);
       float dist=r*(1.+.057*dot(dir,flow)+.032*sin(dot(pt,vec2(99.,62.))));
       float front=dist-radius;
       float spread=.018+radius*.22;
       float u=(front+spread*.42)/spread;
       float k=wave.w>.3?251.:396.;
       float phase=k*front-1.3*u*u;
       float envelope=exp(-u*u*1.54-age*1.9)*(1.-smoothstep(.68,1.2,age));
       float amp=envelope*(1.-smoothstep(1.25,3.14,k*footprint));
       slope+=dir*amp*(.108*cos(phase)+.037*cos(phase*1.57-age*5.));
     }
   }
   slope*=1.-smoothstep(.76,1.05,edge);
 }
 vec3 surface=normalize(mat3(viewMatrix)*vec3(-slope.x,1.,-slope.y));
 normal=normalize(mix(normal,surface,.977*wet));
 `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
 if(wet>.001){
 vec2 distortion=vec2(slope.x,-slope.y)*.31;
 float glint=pow(min(1.,length(slope)*8.),2.);
 vec2 uv=gl_FragCoord.xy/res;
 vec3 reflected=texture2D(mirrorMap,clamp(vec2(uv.x,1.-uv.y)+distortion,.5/res,1.-.5/res)).rgb;
 float fresnel=pow(1.-normalize(cameraPosition-streetPos).y,3.);
 outgoingLight=mix(outgoingLight,outgoingLight*.24+reflected*(.23+.68*fresnel)+vec3(.23,.32,.4)*glint,wet);
 }
 #include <opaque_fragment>`,
        )
  }
  const plane = new T.Mesh(new T.PlaneGeometry(60, 60), base)
  plane.rotation.x = -Math.PI / 2
  plane.position.z = -29.8825
  plane.renderOrder = 5
  plane.receiveShadow = true
  plane.userData.road = true
  scene.add(plane)
  return {
    plane,
    clipMirror,
    update(t: number, w: number, h: number) {
      if (t < clock.value) for (const ring of rings) ring.z = -50
      clock.value = t
      res.value.set(w, h)
      active.value = 0
      for (const ring of rings) if (t >= ring.z && t - ring.z < 1.2) packed[active.value++].copy(ring)
    },
    splash(x: number, z: number, t: number, big: boolean, angle: number, sole = 0.048) {
      const width = big ? sole : 0.013
      for (const side of [-1, 1]) {
        rings[slot++ % rings.length].set(
          x + side * width * Math.cos(angle),
          z - side * width * Math.sin(angle),
          t,
          big ? 0.43 : 0.236,
        )
      }
    },
  }
}

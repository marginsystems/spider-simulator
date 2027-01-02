import type * as T from 'three'
import {BLOCKERS, blockers, noise} from '../../src/light.ts'

const FEET = Math.min(10, BLOCKERS)

const head = `
uniform vec4 blockers[${BLOCKERS}];
float tarmacRelief=0.,tarmacRub=0.;
${noise}
float pebble(vec2 p){
  vec2 i=floor(p),f=fract(p);float best=1.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    vec2 c=vec2(float(x),float(y)),o=vec2(speck(i+c),speck(i+c+17.3));
    best=min(best,length(c+o*.8+.1-f));
  }
  return best;
}
`

const colour = `
{
  vec2 mm=pt*1000.;
  float px=length(fwidth(mm)),dry=1.-wet;
  float a=seen(px*1.1)*dry,b=seen(px*3.2)*dry;
  if(a>0.){
    float stone=1.-smoothstep(.18,.62,pebble(mm*1.1));
    float sand=grain(mm*3.2)-.5,pit=smoothstep(.72,.95,grain(mm*1.9+31.));
    tarmacRelief=(stone*.05-pit*.05)*a+sand*.03*b;
    tarmacRub=(pit*.12-stone*.06)*a+sand*.1*b;
    diffuseColor.rgb*=1.+((stone-.35)*.2-pit*.22)*a+sand*.26*b;
  }
  float broad=grain(pt*2.3)*.6+grain(pt*6.1+7.)*.4;
  diffuseColor.rgb*=.9+.2*broad;
  float kerb=pt.y+2.1155;
  float silt=(1.-smoothstep(0.,.07+.05*grain(pt*vec2(9.,20.)),kerb))*step(abs(pt.x),1.64)*step(-.01,kerb);
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.12,1.,.84)+vec3(.012,.009,.005),silt*.7*dry);
  tarmacRub+=silt*.15;
}
`

const rub = `
roughnessFactor=clamp(roughnessFactor+tarmacRub,.04,1.);
`

const relief = `
{
  vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition),r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1);
  vec3 bent=abs(det)*normal+sign(det)*(dFdx(tarmacRelief)*r1+dFdy(tarmacRelief)*r2)*.001;
  if(dot(bent,bent)>0.)normal=normalize(bent);
}
`

const shade = `
{
  vec3 toBody=blockers[0].xyz-streetPos;
  if(dot(toBody,toBody)<.0016){
    float open=1.;
    for(int i=0;i<${FEET};i++){vec3 d=blockers[i].xyz-streetPos;float r=blockers[i].w,q=max(dot(d,d),1e-10);
      if(q<r*r*40.)open*=1.-.9*clamp(d.y/sqrt(q)*.8+.2,0.,1.)*min(1.,r*r/q);}
    reflectedLight.indirectDiffuse*=open;reflectedLight.indirectSpecular*=open*open;
    reflectedLight.directSpecular*=open;
  }
  float kerb=pt.y+2.1155;
  if(kerb>-.01&&kerb<.12&&abs(pt.x)<1.64){
    float open=mix(.45,1.,smoothstep(0.,.1,kerb));
    reflectedLight.indirectDiffuse*=open;reflectedLight.indirectSpecular*=open;
  }
}
`

function swap(code: string, from: string, to: string) {
  if (!code.includes(from)) throw new Error('The road shader changed: ' + from)
  return code.replace(from, to)
}

export function tarmac(material: T.MeshStandardMaterial) {
  const before = material.onBeforeCompile
  material.onBeforeCompile = function (s, r) {
    before.call(this, s, r)
    s.uniforms.blockers = blockers
    let code = head + s.fragmentShader
    code = swap(code, 'diffuseColor.rgb*=.65+.32*smoothstep(1.,1.6,edge);', '$&' + colour)
    code = swap(code, 'roughnessFactor=mix(max(.31,roughnessFactor),.18,wet);', '$&' + rub)
    code = swap(code, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + relief)
    code = swap(code, '#include <lights_fragment_end>', '#include <lights_fragment_end>' + shade)
    s.fragmentShader = code
  }
  material.customProgramCacheKey = () => 'tarmac'
  return material
}

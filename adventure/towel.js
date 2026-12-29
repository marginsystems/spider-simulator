import * as T from 'three'
import {lit} from '../src/light.js'

// One continuous material coordinate, in metres, from the top fringe to the
// floor. The same surface guides the climbing gait through both rounded hems.
const V = T.Vector3
const {sin,cos,abs,PI} = Math, smooth = T.MathUtils.smoothstep
const X = .44, W = .102, top = .169, fold = top + .0175*PI/2
const lower = fold + .6975, curve = lower + .048*PI/2
export const end = curve + .052
export function cloth(u, s, out = new V()) {
  const a = smooth(abs(u), .013, W)
  const wrinkle = (.5 + .5*cos(156*u+sin(27*s+51*u)))**2
  const edge = .001*cos(104*u)*smooth(abs(s-end/2), end/2-.017, end/2)
  let x=X+u, y, z
  if(s<=top) {
    y=.00084+.00316*smooth(s,top-.022,top)
    z=-.30-s
  } else if(s<fold) {
    const r = (s-top)/.0175
    y=-.0135+.0175*cos(r)
    z=-.469-.0175*sin(r)
  } else if(s<=lower){
    const k=(s-fold)/(lower-fold)
    x+=.008*sin(PI*k)*sin(8*k+.9)
    y=-.0135-(s-fold)
    z=-.4865-.0035*smooth(k,.75,1)-(.004+a*.017)*wrinkle*sin(PI*k)
  } else if(s<curve){
    const r=(s-lower)/.048
    y=-.711-.048*sin(r)
    z=-.538+.048*cos(r)
  } else {
    y=-.759
    z=-.538-(s-curve)
  }
  // The red bands are worn smooth. The wider folds gather at the selvage.
  const ends = 1 - smooth(s,top-.035,top) + smooth(s,lower,curve)
  const hem = smooth(abs(u), W-.004, W-.0009)
  y+=ends*(.00022+a*.0037)*wrinkle + .00048*hem
  x+=a*(.0012*sin(47*s+u)+.00042*sin(130*s))
  return out.set(x,y,z+edge*smooth(abs(u),0,.033))
}

let maps
function threads(){
  if(maps)return maps
  const loader=new T.TextureLoader()
  const load=name=>{
    const tex=loader.load(new URL('street/towel/'+name+'.avif',document.baseURI).href)
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.anisotropy=16
    return tex
  }
  const map=load('Diffuse'), normalMap=load('nor_gl'), roughnessMap=load('arm')
  map.colorSpace=T.SRGBColorSpace
  return maps={map,normalMap,roughnessMap}
}

function weave(){
  const material = new T.MeshStandardMaterial({
    ...threads(),side:T.DoubleSide,roughness:.96,normalScale:new T.Vector2(.8,.8)
  })
  // Remove the blue dye of the scan, retaining luminance and individual
  // yarns. A very slight meander keeps the jacquard edge off a perfect line.
  material.onBeforeCompile = shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 linen=texture2D(map,vMapUv).rgb;
      vec3 avgDye=textureLod(map,vMapUv,12.).rgb;
      float fibre=clamp(dot(linen,vec3(.2126,.7152,.0722))/max(.006,dot(avgDye,vec3(.2126,.7152,.0722))),.055,2.25);
      float yarn=(vMapUv.x-.5)*.271 + .00018*sin(vMapUv.y*118.)+.00024*(fibre-1.);
      float band=abs(abs(yarn)-.012);
      float soft=max(.00016,fwidth(yarn)*.65);
      float red=1.-smoothstep(.0045-soft,.0045+soft,band);
      red+=.72*(1.-smoothstep(.00047-soft,.00047+soft,abs(band-.0062)));
      vec3 dye=mix(vec3(.66,.523,.357),vec3(.45,.025,.013),clamp(red,0.,1.));
      diffuseColor.rgb*=dye*fibre;
    `)
  }
  lit(material)
  material.customProgramCacheKey=()=> 'woven-cotton-1'
  return material
}

function linen(){
  const p=new V(), n=92, positions=[],uv=[],indices=[]
  const rows=[0]
  for(const [until,count] of [[top,45],[fold,15],[lower,107],[curve,21],[end,17]]){
    const from=rows.at(-1)
    for(let j=1;j<=count;j++)rows.push(T.MathUtils.lerp(from,until,j/count))
  }
  for(const [j,s] of rows.entries())for(let i=0;i<=n;i++){
    const u=W*(2*i/n-1)
    cloth(u,s,p)
    positions.push(p.x,p.y,p.z)
    uv.push(.5+u/.271,s/.271)
    const k=j*(n+1)+i
    if(i&&j)indices.push(k-n-2,k-n-1,k-1,k-1,k-n-1,k)
  }
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return mesh
}

// The fringe is made of loose twisted yarns, including a long unravelled
// end. Bake the vertex colours and cross sections into one draw call.
function fringe(){
  const pos=[],rgb=[],index=[],p=new V(), thread=new V()
  let seed=15167
  function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
  function fibre(n,r,tint,f){
    const fade=.68+rnd()*.47
    for(let i=0;i<=n;i++){
      const t=i/n, radius=r*(1-.76*t**4)
      f(t,thread)
      for(let j=0;j<4;j++){
        const a=j*PI/2+t*3, k=pos.length/3
        pos.push(thread.x+cos(a)*radius,thread.y+sin(a)*radius,thread.z)
        rgb.push(fade*tint[0],fade*tint[1],fade*tint[2])
        if(i){const b=k+(j===3?-3:1);index.push(k-4,b-4,k,k,b-4,b)}
      }
    }
  }
  const red=[.5,.026,.014], white=[.68,.53,.37]
  for(const sign of [1,-1])for(let j=0;j<318;j++){
    const u=W*(2*(j+rnd())/318-1)
    cloth(u,sign>0?0:end,p)
    const tilt=(rnd()-.5)*.004, wavelength=5+9*rnd(), phase=6*rnd()
    const long=rnd()**4, length=.0033+long*.009+rnd()*.0025, rise=.0005+.003*rnd()**3
    const dye=abs(abs(u)-.012)<.0048?red:white
    fibre(8,.00012+.00016*rnd(),dye,(t,out)=>{
      out.copy(p)
      out.x+=t*tilt+.00061*sin(phase+t*wavelength)*t
      out.y+=rise*sin(t*PI)**2+.00032*t*sin(phase+t*wavelength)-.00028*t
      out.z+=sign*t*length
    })
  }
  cloth(-.012,0,p)
  fibre(80,.00054,red,(t,out)=>{
    out.set(p.x-.078*t+.017*sin(t*9),.00073+.0031*sin(t*PI*2)**8,p.z+t*.029+.007*sin(t*13))
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

export function createTowel(){
  const group=new T.Group()
  group.name='The striped tea towel'
  const body=new T.Mesh(linen(),weave())
  const yarn=new T.Mesh(fringe(),lit(new T.MeshStandardMaterial({vertexColors:true,roughness:.97,side:T.DoubleSide})))
  for(const part of [body,yarn]){
    part.receiveShadow=part.castShadow=true
    group.add(part)
  }
  return group
}

import * as T from 'three'
import {lit} from '../src/light.js'
import {picture} from './picture.js'

// One continuous material coordinate, in metres, from the top fringe to the
// floor. The same surface guides the climbing gait through both rounded hems.
const V = T.Vector3
const {sin,cos,abs,min,max,PI} = Math, smooth = T.MathUtils.smoothstep
const X = .44, W = .102, top = .169, fold = top + .0175*PI/2
export const HALF = W, BRINK = top // half its width, and how far down it the table ends, m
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

// Where on the cloth is this point? Fills in how far across and along it lies,
// how high above the outer face, and which way that face looks there.
const base=new V(), su=new V(), sv=new V(), tmp=new V()
export function locate(p, out={}) {
  const y=p.y, z=p.z
  let s
  if(z>=-.469)s=-.30-z
  else if(y>-.0135)s=top+.0175*Math.atan2(-.469-z,y+.0135)
  else if(y>-.711)s=fold-.0135-y
  else if(z>-.538)s=lower+.048*Math.atan2(-.711-y,z+.538)
  else s=curve-.538-z
  let u=p.x-X
  const normal=out.normal||=new V()
  for(let i=0;i<4;i++){
    s=min(end,max(0,s))
    cloth(u+.0004,s,su).sub(cloth(u-.0004,s,tmp))
    cloth(u,min(end,s+.0004),sv).sub(cloth(u,max(0,s-.0004),tmp))
    tmp.subVectors(p,cloth(u,s,base))
    u+=.0008*tmp.dot(su)/su.lengthSq()
    s+=(min(end,s+.0004)-max(0,s-.0004))*tmp.dot(sv)/sv.lengthSq()
  }
  normal.crossVectors(su,sv).normalize()
  out.u=u;out.s=min(end,max(0,s))
  out.high=tmp.subVectors(p,cloth(u,out.s,base)).dot(normal)
  // What is left lies beside the cloth, past its fringe or a selvage.
  out.off=max(abs(u)-W, tmp.addScaledVector(normal,-out.high).length())
  return out
}

// How high the cloth lies above the bare table at this spot. A few millimetres
// outside its hem it comes down to the wood, so nothing hops on to it.
export function rise(x, z) {
  const u=x-X, s=-.30-z, out=max(0,abs(u)-W,-s)
  if(out>=.004||s>top)return 0
  return cloth(min(W,max(-W,u)),max(0,s),base).y*(1-smooth(out,0,.004))
}
// Older versions of the game, and rounds recorded before the towel lay here,
// know only the bare table. By how much does a foot they put here have to come
// up to stand on the cotton? What is on it already stays where it is.
export function lift(x, y, z) {
  // Whatever stands on the wood right beside the hem stays there.
  if(y<-.002||y>.012||abs(x-X)>W-.001||z>-.301)return 0
  const more=rise(x,z)-y
  return more>.0005&&more<.012?more:0
}

// The weave of a scanned cloth is 4 MB. Until it is there each picture is a single dot of its average.
const threads=()=>Object.fromEntries(Object.entries({map:[147,170,206],normalMap:[128,128,255],roughnessMap:[168,168,168]}).map(([key,dot])=>{
  const t=new T.DataTexture(new Uint8Array([...dot,255]),1,1)
  if(key==='map')t.colorSpace=T.SRGBColorSpace
  t.needsUpdate=true
  return [key,t]
}))
async function fetchThreads(){
  const load=async(key,name)=>{
    const t=await picture(new URL('street/towel/'+name+'.avif',document.baseURI).href,{flip:true,whole:true})
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=16
    if(key==='map')t.colorSpace=T.SRGBColorSpace
    return [key,t]
  }
  return Promise.all([load('map','Diffuse'),load('normalMap','nor_gl'),load('roughnessMap','arm')])
}

const NAP=.8, SMOOTH=168/255
function weave(maps,woven){
  const material = new T.MeshStandardMaterial({
    ...maps,side:T.DoubleSide,roughness:.96,normalScale:new T.Vector2(0,0)
  })
  // Remove the blue dye of the scan, retaining luminance and individual
  // yarns. A very slight meander keeps the jacquard edge off a perfect line.
  material.onBeforeCompile = shader=>{
    shader.uniforms.woven=woven
    shader.fragmentShader='uniform float woven;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      `float roughnessFactor=roughness*mix(${SMOOTH.toFixed(4)},texture2D(roughnessMap,vRoughnessMapUv).g,woven);`).replace('#include <map_fragment>',`
      vec3 linen=texture2D(map,vMapUv).rgb;
      vec3 avgDye=textureLod(map,vMapUv,12.).rgb;
      float fibre=clamp(dot(linen,vec3(.2126,.7152,.0722))/max(.006,dot(avgDye,vec3(.2126,.7152,.0722))),.055,2.25);
      fibre=mix(1.,fibre,woven);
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
  material.customProgramCacheKey=()=> 'woven-cotton-2'
  return material
}

function ladder(counts){
  const rows=[0]
  for(const [i,until] of [top,fold,lower,curve,end].entries()){
    const from=rows.at(-1)
    for(let j=1;j<=counts[i];j++)rows.push(T.MathUtils.lerp(from,until,j/counts[i]))
  }
  return rows
}

function linen(){
  const p=new V(), n=92, positions=[],uv=[],indices=[]
  const rows=ladder([45,15,107,21,17])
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

// The red thread that has come undone and lies out on the table.
const YARN=.00054
function loose(t,out){
  cloth(-.012,0,out)
  return out.set(out.x-.078*t+.017*sin(t*9),.00073+.0014*sin(t*PI*2)**8,out.z+t*.029+.007*sin(t*13))
}

// What the feet of everybody in the kitchen touch: three corners for each
// triangle. A closed sheet, as thick as the cotton, because the view tells a
// thin wall from a loaf by where it goes in and comes out again.
export function clothShape(){
  const rows=ladder([45,15,54,14,10]), n=46, thick=.0005, out=[]
  const sheet=[[],[]], p=new V(), a=new V(), b=new V(), c=new V()
  for(const s of rows)for(let i=0;i<=n;i++){
    const u=W*(2*i/n-1)
    cloth(u+.0004,s,a).sub(cloth(u-.0004,s,c))
    cloth(u,min(end,s+.0004),b).sub(cloth(u,max(0,s-.0004),c))
    a.cross(b).normalize()
    cloth(u,s,p)
    sheet[0].push(p.toArray())
    sheet[1].push(p.addScaledVector(a,-thick).toArray())
  }
  const w=n+1, last=(rows.length-1)*w, [face,back]=sheet
  const quad=(a,b,c,d)=>out.push(...a,...b,...c,...a,...c,...d)
  for(let k=0;k<last;k+=w)for(let i=0;i<n;i++){
    const j=k+i
    quad(face[j],face[j+1],face[j+w+1],face[j+w])
    quad(back[j],back[j+w],back[j+w+1],back[j+1])
  }
  // The front hem slopes down to the wood, so it is walked over and not climbed.
  const low=face.slice(0,w).map(([x,y,z])=>[x,-.0002,z+max(.003,y*2)])
  for(let i=0;i<n;i++){
    quad(low[i],low[i+1],face[i+1],face[i])
    quad(face[last+i],face[last+i+1],back[last+i+1],back[last+i])
  }
  for(let k=0;k<last;k+=w){
    quad(back[k],face[k],face[k+w],back[k+w])
    quad(face[k+n],back[k+n],back[k+n+w],face[k+n+w])
  }
  // A foot steps over a thread, it does not climb a wall of half a millimetre.
  // So the wood comes up to it on either side.
  const ridge=t=>{
    loose(t,p)
    b.subVectors(loose(min(1,t+.01),a),loose(max(0,t-.01),c)).setY(0).normalize()
    const x=.0062*b.z, z=-.0062*b.x, high=p.y+YARN*(1-.76*t**4)
    return [[p.x-x,-.0002,p.z-z],[p.x,high,p.z],[p.x+x,-.0002,p.z+z]]
  }
  for(let i=0,was=ridge(0);i<80;i++){
    const now=ridge((i+1)/80)
    for(let j=0;j<3;j++)quad(was[j],now[j],now[(j+1)%3],was[(j+1)%3])
    was=now
  }
  return new Float32Array(out)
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
  fibre(80,YARN,red,loose)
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
  const woven={value:0},material=weave(threads(),woven)
  const body=new T.Mesh(linen(),material)
  const yarn=new T.Mesh(fringe(),lit(new T.MeshStandardMaterial({vertexColors:true,roughness:.97,side:T.DoubleSide})))
  for(const part of [body,yarn]){
    part.receiveShadow=part.castShadow=true
    group.add(part)
  }
  // Resolves with how to put the pictures on, one per frame. `softly` lets the weave show little by little.
  group.fetch=async()=>{
    const all=await fetchThreads()
    return async(renderer,pause,softly)=>{
      for(const [,t] of all){await pause();renderer.initTexture(t);t.userData.sent?.()}
      for(const [key,t] of all){material[key].dispose();material[key]=t}
      const from=performance.now()
      for(let k=softly?0:1;;k=Math.min(1,(performance.now()-from)/900)){
        woven.value=T.MathUtils.smoothstep(k,0,1);material.normalScale.setScalar(NAP*woven.value)
        if(k===1)return
        await pause()
      }
    }
  }
  return group
}

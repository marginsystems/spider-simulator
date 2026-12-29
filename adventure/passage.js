import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshBVH} from 'three-mesh-bvh'
import {baked, field, cutaway, passageOpening} from '../src/light.js'
import {ORIGIN} from './world.js'
import {pipeSurfaces} from './pipes.js'
import {dressPassage,wetEdge,waterSurfaces} from './details.js'
const V=T.Vector3
const floorMaps={
 floor:'oak_wood_planks',leg:'oak_wood_planks',beam:'rough_wood',sill:'wood_peeling_paint_weathered',
 copper:'rusty_metal_02',band:'rusty_metal_02',steel:'rusty_metal_02',brass:'rusty_metal_02',
 wall:'rustic_stone_wall',soil:'forest_floor',sage:'wood_peeling_paint_weathered'
}
const paint={
 floor:[0xa89686,.74,.72],leg:[0x966a49,.54,.76],beam:[0xb6977f,.94,1.42],sill:[0xffedcf,.84,1.2],
 copper:[0xc38261,.76,.85,.7],band:[0xa2a393,.57,.63,.68],brass:[0xdca458,.42,.31,.79],steel:[0xe5e6ef,.29,.06,.91],
 wall:[0xb1a597,.91,1.2],soil:[0xb5a77f,.92,1],sage:[0x8ba087,.62,.16]
}
// Join the top surface of the spoon, scanned rocks and pastry to one floor.
// Keep the bowl hollow and bridge undercuts too narrow for the body to enter.
// The two sweeps bound slope without spreading each vertex over a large disc.
export function walkway(spoon,offset=null,garden=null,crumbs=null){
  const v=new V(),matrix=new T.Matrix4(),pts=[]
  const left=-2.24,right=1.68
  function flat(l,r,a,b){
    pts.push(l,0,a,l,0,b,r,0,b,l,0,a,r,0,b,r,0,a)
  }
  const stones=[]
  garden?.traverse(o=>{
    if(o.isInstancedMesh&&/rock/i.test(o.name+' '+o.material.name)){
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,matrix)
        stones.push([o.geometry.attributes.position,matrix.clone()])
      }
    }
  })
  function region(l,r,a,b,d,parts,base){
    const w=Math.round((r-l)/d)+1,h=Math.round((b-a)/d)+1
    const dx=(r-l)/(w-1),dz=(b-a)/(h-1)
    const heights=new Float32Array(w*h)
    if(base)for(let j=0;j<h;j++)for(let i=0;i<w;i++)
      heights[i+j*w]=base(l+i*dx,a+j*dz)
    for(const [attr,m] of parts){
      const z=m.elements[14]
      if(z && (z<a-.2||z>b+.2))continue
      for(let i=0;i<attr.count;i++){
        v.fromBufferAttribute(attr,i).applyMatrix4(m)
        if(v.x<=l||v.x>=r||v.z<=a||v.z>=b)continue
        const k=Math.round((v.x-l)/dx)+w*Math.round((v.z-a)/dz)
        if(v.y>heights[k])heights[k]=v.y
      }
    }
    for(const dir of [1,-1]){
      for(let k=dir===1?0:w*h-1;k>=0&&k<w*h;k+=dir){
        const x=k%w,prev=k-dir*w
        const side=x-dir>=0&&x-dir<w
        let y=heights[k]
        if(side)y=Math.max(y,heights[k-dir]-dx*.63)
        if(prev>=0&&prev<heights.length){
          y=Math.max(y,heights[prev]-dz*.63)
          if(x>0)y=Math.max(y,heights[prev-1]-d*.9)
          if(x<w-1)y=Math.max(y,heights[prev+1]-d*.9)
        }
        heights[k]=y
      }
    }
    flat(left,l,a,b);flat(r,right,a,b)
    for(let j=1;j<h;j++){
      const z=a+j*dz
      let start=l
      for(let i=1;i<w;i++){
        const x=l+i*dx,k=i+j*w
        const y0=heights[k-w-1],y1=heights[k-1],y2=heights[k],y3=heights[k-w]
        if(!y0&&!y1&&!y2&&!y3)continue
        if(start<x-dx-.000001)flat(start,x-dx,z-dz,z)
        pts.push(x-dx,y0,z-dz,x-dx,y1,z,x,y2,z,x-dx,y0,z-dz,x,y2,z,x,y3,z-dz)
        start=x
      }
      if(start<r-.000001)flat(start,r,z-dz,z)
    }
  }
  const parts=[[spoon.geometry.attributes.position,spoon.matrixWorld]]
  if(crumbs)parts.push([crumbs.geometry.attributes.position,new T.Matrix4()])
  flat(left,right,-2.21,-2.09)
  region(-.09,.44,-2.09,-1.795,.003,stones)
  flat(left,right,-1.795,.09)
  region(-1.65,1.65,.09,.54,.005,stones,(x,z)=>
    -.005*clamp01((Math.abs(x)-.154)/.009)*clamp01((z-.117)/.009)*clamp01((.51-z)/.018))
  region(-.245,.26,.54,1.67,.0028,stones,(x,z)=>
    clamp01((z-.54)/.012)*clamp01((1.655-z)/.01)*(x>.098?-.00055:x<-.098?-.002:0))
  flat(left,right,1.67,1.71)
  region(-.254,.254,1.71,2.21,.0017,parts)
  flat(left,right,2.21,5.22)
  pipeSurfaces(pts)
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  if(offset)geom.translate(offset.x,offset.y,offset.z)
  return new MeshBVH(geom)
}
function clamp01(x){return Math.max(0,Math.min(1,x))}
function gridTextures(data,{counts:[x,y,z]}){
  const n=x*y*z*4
  if(data.byteLength!==n*2)throw Error('Unexpected crawlspace light probe count')
  return [0,n].map(start=>{
    const tex=new T.Data3DTexture(new Uint8Array(data,start,n),x,y,z)
    tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;return tex
  })
}
export function illuminate(a,b,origin,spacing,counts,range){
  field.probeA.value=a;field.probeB.value=b
  field.probeOrigin.value.fromArray(origin);field.probeStep.value.fromArray(spacing)
  field.probeCount.value.fromArray(counts);field.probeRange.value=range
}

function silk(scene,points,radius=.00014,color=0xffe8c4){
  const strand=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new V(...p))),96,radius,8),new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.19,roughness:.41}))
  scene.add(strand);return strand
}
export async function createPassage(scene,renderer,reflection){
  const asset=n=>new URL('path/'+n,document.baseURI).href
  const get=async n=>{const r=await fetch(asset(n));if(!r.ok)throw Error('Missing '+n);return r}
  const load=n=>new T.TextureLoader().loadAsync(asset(n))
  const textures={}
  const [model,atlas,probes,level]=await Promise.all([new GLTFLoader().loadAsync(asset('route.glb')),load('light.webp'),get('probes.bin').then(r=>r.arrayBuffer()),get('route.json').then(r=>r.json()),
    ...Array.from(new Set(Object.values(floorMaps)),async name=>{
      const maps=textures[name]=await Promise.all(['Diffuse','nor_gl','arm'].map(k=>load(name+'/'+k+'.avif')))
      maps[0].colorSpace=T.SRGBColorSpace
      for(const t of maps){t.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());t.wrapS=t.wrapT=T.RepeatWrapping;t.flipY=false}
    })])
  const grids=gridTextures(probes,level.grid)
  Object.assign(atlas,{flipY:false,colorSpace:T.SRGBColorSpace,channel:1,anisotropy:8})
  const structure=model.scene,hidden=[]
  // Read the spoon in the route's survey frame, before parenting the model.
  structure.updateMatrixWorld(true)
  let spoon
  structure.traverse(o=>{
    if(!o.isMesh)return
    const m=o.material,id=m.name
    if(id==='steel')spoon=o
    if(['floor','beam','soil'].includes(id))hidden.push(o)
    const [albedo,normal,arm]=textures[floorMaps[id]]
    const [tint,roughness,strength,metalness=0]=paint[id]
    m.color.setHex(tint)
    if(metalness>.5)m.color.multiplyScalar(1.78)
    if(id==='copper'||id==='steel'||id==='brass') {
      m.map=albedo
      m.userData.patina=id
    } else m.map=albedo
    Object.assign(m,{normalMap:normal,normalScale:new T.Vector2(strength,strength),roughnessMap:arm,roughness,metalness})
    o.castShadow=o.receiveShadow=true
    baked(m,atlas,level.span)
    // Only cut away obstructions in the camera's path. Cutting a floor
    // between the lens and the spider exposed the underside of the boards.
    const compile=m.onBeforeCompile, program=m.customProgramCacheKey()
    const blocks=['sill','sage','leg','band','copper'].includes(id)
    m.onBeforeCompile=(shader,r)=>{
      compile.call(m,shader,r)
      // Ignore surfaces behind the player and the mirrored camera. The
      // opening is for near obstructions only, never objects up ahead.
      shader.uniforms.routeOrigin={value:ORIGIN}
      shader.fragmentShader='uniform vec3 routeOrigin;\n'+shader.fragmentShader
        .replace('if (cutaway.w > 0.)', blocks?
          'if (cutaway.w > 0. && cameraPosition.y > routeOrigin.y && vViewPosition.z < .78 * -cutaway.z)':'if (false)')
      if(id==='beam'||id==='floor'||id==='wall')wetEdge(shader,id)
      if(id==='sill'||id==='sage'){
        // The scan contains old black paint. Change the pigment while
        // leaving the places where the wood grain shows through intact.
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          vec3 raw=texture2D(map,vMapUv).rgb;
          float worn=smoothstep(.045,.165,raw.r-raw.b*.83);
          vec3 pigment=diffuseColor.rgb * (.67+.51*sqrt(raw.g));
          diffuseColor.rgb=mix(pigment,raw*1.39,worn);
        `)
      }
    }
    m.customProgramCacheKey=()=>program+'-passage-'+id
    if(m.userData.patina){
      const before=m.onBeforeCompile,key=m.customProgramCacheKey()
      m.onBeforeCompile=(s,r)=>{
        before.call(m,s,r)
        s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
          vec3 stain=texture2D(map,vMapUv).rgb;
          diffuseColor.rgb*=.33+1.02*sqrt(stain.r);
          ${id==='copper'?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.17,.117),.78*(1.-smoothstep(.045,.19,stain.r)));':''}
        `)
      }
      m.customProgramCacheKey=()=>key+id
    }
  })
  let ground
  scene.add(structure)
  const water=waterSurfaces(scene,reflection,textures)
  hidden.push(...water.surfaces)
  const drops=new T.InstancedMesh(new T.SphereGeometry(1,16,12),new T.MeshPhysicalMaterial({color:0xb9d6e4,ior:1.333,roughness:.07,clearcoat:1,opacity:.62,transparent:true,depthWrite:false}),75)
  const group=new T.Object3D()
  for(let i=0;i<75;i++){
    const r=.0008+.0021*((i*37%73)/73)
    const x=.217*Math.sin(2.399963*i),z=.081*Math.cos(47.565*i)-.023*Math.sin(x*28.)
    group.position.set(x,0,1.965+z)
    group.scale.set(r,r*.42,r);group.updateMatrix();drops.setMatrixAt(i,group.matrix)
  }
  scene.add(drops)

  for(let i=0;i<6;i++){
    const z=1.518-i*.156
    silk(scene,[[-.15,.112,z],[.028,.067+.003*i,z-.035],[.223,.163,z-.12]],.000105)
  }

  const beam=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(Array.from({length:2100},(_,i)=>i%3===0?.22*Math.sin(i*79):i%3===1?.091*(1+Math.cos(i*3)):.52+1.8*((i%211)/211)),3)),new T.PointsMaterial({color:0xffdea0,size:.0007,opacity:.52,transparent:true,depthWrite:false}))
  beam.material.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`diffuseColor.a*=1.-smoothstep(.18,.5,length(gl_PointCoord-.5));\n#include <opaque_fragment>`)}
  scene.add(beam)
  const {origin,spacing,counts,range}=level.grid
  const probeOrigin=new V().fromArray(origin).add(ORIGIN).toArray(),viewPoint=new V()
  return {get ground(){return ground},hidden,surfaces:water.surfaces,structure,grids,
    decorate(kitchen,garden){
      const shadows=dressPassage(scene,kitchen,garden,textures)
      hidden.push(shadows)
      ground=walkway(spoon,ORIGIN,garden,scene.getObjectByName('Torn croissant crumbs'))
    },
    installed(visible){
      passageOpening.value.set(ORIGIN.x,ORIGIN.y,ORIGIN.z,visible?1:0)
    },
    activate(){illuminate(...grids,probeOrigin,spacing,counts,range)},
    update(t,p,camera){
      beam.position.y=.006*Math.sin(t*.47)
      water.update(t,p)
      const {x,y,z}=viewPoint.copy(p).add(ORIGIN).applyMatrix4(camera.matrixWorldInverse)
      cutaway.value.set(x,y,z,.029)
    }}
}

import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Heights guide the trouser cuff above each imported shoe collar.
const collars=[.106,.141,.182,.115,.19,.231,.086,.106,.095]
const cache=new WeakMap()

// A close rubber contact and a softer penumbra. The moving daylight shadow
// supplies direction, while this short-range occlusion stays under the sole.
export function soleShadow(scene) {
 const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
   uniforms:{strength:{value:.91}},
   vertexShader:`varying vec2 offset;
     void main(){
       offset=uv*2.-1.;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
   fragmentShader:`varying vec2 offset; uniform float strength;
     void main(){
       vec2 p=abs(offset);
       float d=length(vec2(max(p.x-.39,0.)*1.65,p.y));
       float shade=.72*(1.-smoothstep(.35,.69,d))+.28*(1.-smoothstep(.35,1.,d));
       gl_FragColor=vec4(0.,0.,0.,strength*shade);
     }`
 })
 const contact=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),material)
 contact.name='Sole contact'
 contact.position.y=.00018
 scene.add(contact)
 return contact
}

// Each side of a scanned pair is rigidly weighted to one foot. Share the
// original attributes and move each draw range with that ankle's matrix.
export function poseShoes(part) {
 const {geometry,skeleton}=part
 const half=geometry.index.count/2
 const soles=[0,half].map(start=>{
   const index=geometry.attributes.skinIndex.getX(geometry.index.getX(start))
   const section=new T.BufferGeometry()
   section.setIndex(geometry.index)
   for(const [key,attr] of Object.entries(geometry.attributes))section.setAttribute(key,attr)
   section.setDrawRange(start,half)
   const shoe=new T.Mesh(section,part.material)
   shoe.name='Footwear posed'
   shoe.userData.pedestrian=true
   shoe.castShadow=shoe.receiveShadow=true
   shoe.matrixAutoUpdate=false
   part.parent.add(shoe)
   return {shoe,index}
 })
 part.visible=false
 return ()=>{
   for(const {shoe,index} of soles){
     shoe.matrix.copy(part.matrix).multiply(part.bindMatrixInverse)
       .multiply(skeleton.bones[index].matrixWorld)
       .multiply(skeleton.boneInverses[index]).multiply(part.bindMatrix)
     shoe.matrixWorldNeedsUpdate=true
   }
 }
}
// One real-world scan, two feet, one skinned draw. Preserve the source UVs
// and normals. Mirroring one axis also reverses the winding of every face.
function pair(source,shoe,female){
 const sides=[-1,1].map(side=>{
   const geo=source.geometry.clone()
   const bone=shoe.skeleton.bones.findIndex(b=>b.name==='DEF-foot'+(side<0?'R':'L'))
   if(bone<0)throw Error('Missing foot bone')
   geo.setAttribute('localShoe',geo.attributes.position.clone())
   geo.scale(side*(female?.93:1),1,female?.94:1)
   geo.translate(side*(female?111:91),0,female?-77:-88).scale(.001,.001,.001)
   if(side<0){
     const t=geo.index.array
     for(let i=0;i<t.length;i+=3){
       const a=t[i];t[i]=t[i+1];t[i+1]=a
     }
   }
   const joints=new Uint16Array(geo.attributes.position.count*4)
   const weights=new Float32Array(joints.length)
   for(let j=0;j<joints.length;j+=4){joints[j]=bone;weights[j]=1}
   geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
   geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
   return geo
 })
 return mergeGeometries(sides)
}

// Material overrides are in the unmirrored scan's millimetre frame.
// Keep the tread and the wear in the photographed rubber.
const finishes=[
 `float luma=dot(diffuseColor.rgb,vec3(.3,.59,.11));
   float rubber=1.-smoothstep(20.,31.,foot.y);
   float lace=smoothstep(47.,64.,foot.y)*(1.-smoothstep(18.,34.,abs(foot.x)));
   float leather=.75+.22*sqrt(luma);
   diffuseColor.rgb=vec3(mix(mix(leather,.5+.5*luma,lace),.3+.8*luma,rubber));`,
 `float y=foot.y;
   if(y>21.&&abs(foot.x)>24.)diffuseColor.rgb=vec3(.22,.026,.022)*(.79+min(.32,diffuseColor.r*6.));
   if(foot.z< -52.&&y<22.)diffuseColor.rgb=vec3(.64);`,
 `if(foot.y<21.)diffuseColor.rgb=min(diffuseColor.rgb,vec3(.03));
   if(foot.y>78.&&foot.y<167.&&foot.z<80.&&abs(foot.x)>26.)
     diffuseColor.rgb=min(diffuseColor.rgb,vec3(.082,.04,.025));`,
 `if(foot.y<25.&&diffuseColor.r>diffuseColor.g*1.18)diffuseColor.rgb=vec3(.52);`,
 '', '', '', '', ''
]
function scanMaterial(source,index){
 const material=source.material.clone()
 material.map.anisotropy=16
 for(const map of [material.normalMap,material.roughnessMap,material.aoMap])if(map)map.anisotropy=16
 const finish=finishes[index]
 if(finish){
   material.customProgramCacheKey=()=>'footwear-'+index
   material.onBeforeCompile=shader=>{
     shader.vertexShader='attribute vec3 localShoe; varying vec3 foot;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfoot=localShoe;')
     shader.fragmentShader='varying vec3 foot;\n'+shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n{'+finish+'}')
   }
 }
 return material
}
export function fit(shoe,female,index,scans){
 const source=scans.getObjectByName('scan'+index)
 let shapes=cache.get(source)
 if(!shapes){shapes=new Map();cache.set(source,shapes)}
 if(!shapes.has(female))shapes.set(female,{geometry:pair(source,shoe,female),material:scanMaterial(source,index)})
 Object.assign(shoe,shapes.get(female))
}

export function tuck(trousers,female,index){
 const height=collars[index],tall=height>.13
 const geometry=trousers.geometry=trousers.geometry.clone()
 const a=geometry.attributes.position
 for(let i=0;i<a.count;i++){
   const x=a.getX(i),y=a.getY(i),z=a.getZ(i)
   let hem=y
   const taper=(tall?.56:.24)*(1-T.MathUtils.smoothstep(y,height*.7,height+.055))
   a.setXYZ(i,T.MathUtils.lerp(x,Math.sign(x)*(female?.111:.091),taper),hem,T.MathUtils.lerp(z,female?-.077:-.088,taper))
 }
}

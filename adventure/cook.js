import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {prepare} from './street/walk.js'
import {deform} from './street/skin.js'
import {fit,tuck,soleShadow} from './street/shoes.js'
import {ORIGIN} from './world.js'
import {createSwatter} from '../src/swatter.js'
import {lit} from '../src/light.js'

const V=T.Vector3,Q=T.Quaternion
const {sin,cos}=Math

const yaw=-.46, x=.842, z=-.7, style=7
// The scan is 280 by 99 mm. Both heels stay fixed in the kitchen.
export const cookFootprints = [-1,1].map(side=>{
  const across=.091*side, forward=-.018
  return {
    x:x-ORIGIN.x+across*cos(yaw)+forward*sin(yaw),
    z:z-ORIGIN.z-across*sin(yaw)+forward*cos(yaw),
    yaw, halfWidth:.0495, halfLength:.14, height:.112
  }
})

// Same human and captured bind skeleton as the street pedestrians. His feet
// remain planted in the gap between the window and the table throughout.
export function poseCook(cast,bvh,swatter,scans){
  const model=prepare(cast.getObjectByName('man'))
  model.removeFromParent()
  model.position.set(x,ORIGIN.y,z)
  model.rotation.y=yaw
  const footwear=model.getObjectByName('Footwear')
  if(scans){
    fit(footwear,false,style,scans)
    tuck(model.getObjectByName('Trousers'),false,style)
  }
  const bone=name=>model.getObjectByName('DEF-'+name)
  const dye={Shirt:0xf4ddc3,Trousers:0x66513c,Footwear:scans?0xf2e3d2:0x694131,Head:0xeab38e,Hands:0xeab38e,Hair_short02:0x4e331d}
  model.traverse(o=>{
    if(!o.isMesh)return
    if(o.name.startsWith('Hair_'))o.visible=o.name==='Hair_short02'
    o.castShadow=o.receiveShadow=true
    o.frustumCulled=false
    o.material=lit(o.material.clone())
    if(dye[o.name])o.material.color.setHex(dye[o.name])
    for(const tex of [o.material.map,o.material.normalMap,o.material.roughnessMap])if(tex)tex.anisotropy=16
  })
  // Resolve the lowest point on the fitted outsole, including the bind pose.
  model.updateMatrixWorld(true)
  const sole=new V()
  let floor=Infinity
  for(let i=0;i<footwear.geometry.attributes.position.count;i++){
    footwear.getVertexPosition(i,sole).applyMatrix4(footwear.matrixWorld)
    floor=Math.min(floor,sole.y)
  }
  model.position.y+=ORIGIN.y-floor
  model.updateMatrixWorld(true)
  for(const footprint of cookFootprints){
    const shade=soleShadow(model)
    shade.position.set(footprint.x+ORIGIN.x,ORIGIN.y+.00018,footprint.z+ORIGIN.z)
    model.worldToLocal(shade.position)
    shade.rotation.y=Math.PI/2
    shade.scale.set(.353,1,.169)
  }
  const skin=[]
  model.traverseVisible(o=>{if(o.isSkinnedMesh)skin.push(o)})
  const surfaces=skin.filter(o=>o!==footwear).map(deform)
  // His ankle bones stay in their rest pose throughout the swat.
  deform(footwear)()
  const part=(parent,g,m,y)=>{
    const mesh=new T.Mesh(g,m)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.position.y=y
    parent.add(mesh)
    return mesh
  }
  // A gathered cuff just above each elbow. Radial undulations at the seam
  // follow the arm, including when he reaches forward.
  const cuff=lit(new T.MeshStandardMaterial({color:0xc1ac92,roughness:.92}))
  const roll=new T.LatheGeometry([[.048,-.025],[.059,-.024],[.061,-.018],[.059,-.014],[.061,-.009],[.058,-.004],[.061,.005],[.060,.014],[.053,.019],[.048,.022]].map(([x,y])=>new T.Vector2(x,y)),26)
  const p=roll.attributes.position
  for(let i=0;i<p.count;i++){
    const angle=Math.atan2(p.getX(i),p.getZ(i))
    const r=1+.021*cos(9*angle+p.getY(i)*85)+.025*sin(5*angle)
    p.setXYZ(i,p.getX(i)*r,p.getY(i)+.003*cos(3*angle),p.getZ(i)*r)
  }
  roll.computeVertexNormals()
  for(const suffix of ['R','L']){
    part(bone('upper_arm'+suffix),roll,cuff,.199)
    for(const finger of ['index','middle','ring','pinky'])for(const joint of ['01','02','03']){
      bone('f_'+finger+joint+suffix).rotateX(suffix==='R'?(joint==='01'?.62:1.02):.18)
    }
  }

  // Use the game's own perforated head. Only the live swatter is visible
  // while a strike is in progress. The parked one has no hit logic.
  const held=new T.Group()
  const net=swatter?.g?swatter.g.clone():createSwatter(new T.Group(),bvh).g
  const [head,,shaft]=net.children
  shaft.scale.y=.42
  shaft.position.z=.206
  net.position.z=-.323
  net.visible=true
  held.add(net)
  part(held,new T.CapsuleGeometry(.014,.102,6,18),head.material,0).rotation.x=Math.PI/2
  const up=new V(0,1,0),parent=new Q(),base=new Q(),world=new Q(),dir=new V()
  const palm=bone('handR'), neck=bone('neck'), spine=bone('spine003')
  // In the imported palm's local frame, the closed knuckles form a line
  // from y=.095 at the little finger to .115 at the index finger.
  palm.add(held)
  held.position.set(-.039,.11,0)
  held.rotation.set(-.254,Math.PI,0)
  const upright=spine.quaternion.clone(),eyes=neck.quaternion.clone()
  const upper=bone('upper_armR'),lower=bone('forearmR'),left=bone('upper_armL'),elbow=bone('forearmL')
  function aim(b,x,y,z){
    b.parent.getWorldQuaternion(parent)
    base.setFromUnitVectors(up,dir.set(x,y,z).normalize())
    b.quaternion.copy(parent.invert()).multiply(world).multiply(base)
  }
  let t=0,reach=0,gaze=0
  function update(dt,at){
    t+=dt
    const live=!!swatter?.g?.visible
    reach+=((live?1:0)-reach)*(1-Math.exp(-dt*6))
    gaze+=(T.MathUtils.clamp(at.x-.39,-.58,.37)-gaze)*(1-Math.exp(-dt*2))
    const breath=sin(t*2.1),shift=sin(t*.84+.3)
    model.getWorldQuaternion(world)
    spine.quaternion.copy(upright)
    spine.rotateX(.052+.013*breath+.13*reach)
    spine.rotateZ(.034*shift)
    neck.quaternion.copy(eyes)
    neck.rotateX(.29+.047*sin(t*1.32)+reach*.08)
    neck.rotateY(.38*gaze+.12*cos(t*.72))
    aim(upper,-.16,-1,.16+.44*reach+.048*shift)
    aim(left,.12,-1,-.04-.068*shift)
    aim(elbow,.03,-1,.236+.056*breath)
    aim(lower,.17,-1.11+.16*breath+1.42*reach,1)
    const angle=.48+.22*shift+.095*sin(3.7*t)-reach*1.12
    dir.set(-cos(angle),sin(angle),.16).applyQuaternion(base.invert())
    palm.rotation.set(0,Math.atan2(dir.x,dir.z),0)
    bone('handL').quaternion.identity()
    held.visible=!live
    model.updateMatrixWorld(true)
    for(const apply of surfaces)apply()
  }
  update(0,new V())
  return {model,update}
}

export function createCook({scene,bvh,swatter}){
  let cook,removed=false
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const load=async name=>(await loader.loadAsync(new URL('street/'+name+'.glb',document.baseURI).href)).scene
  Promise.all([load('civilians'),load('footwear').catch(()=>null)]).then(([cast,scans])=>{
    if(removed)return
    cook=poseCook(cast,bvh,swatter,scans)
    scene.add(cook.model)
  }).catch(e=>console.warn('Could not load the kitchen resident',e))
  return {
    update(dt,at){cook?.update(dt,at)},
    dispose(){removed=true;cook?.model.removeFromParent()}
  }
}

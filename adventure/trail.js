import * as T from 'three'
import {cloth, end, createTowel} from './towel.js'
import {createCook} from './cook.js'

const V=T.Vector3, Q=T.Quaternion
const {smoothstep:smooth,clamp,lerp}=T.MathUtils
export const EXIT=new V(.44,.0052,-.448)

// Body and feet follow the same surface as the woven stripes. The frame is
// averaged over a body length so a single raised thread cannot turn the camera.
export function createTrail({scene,camera,player,bvh,swatter,input,cam}){
  const towel=typeof document==='undefined'?null:createTowel()
  if(towel)scene.add(towel)
  const cook=towel?createCook({scene,bvh,swatter}):null
  const center=new V(),prev=new V(),delta=new V(),forward=new V(),up=new V(),right=new V()
  const a=new V(),b=new V(),side=new V(),basis=new T.Matrix4(),view=new V()
  const from=new T.Spherical(),to=new T.Spherical(),look=new V(),target=new V()
  const face=new V(),pose=new Q()
  const rim=.074
  let descending=false, s=0, u=0, turn=0, startFov, shoulder=1
  function surface(want,out){
    const along=clamp(s+delta.subVectors(want,center).dot(forward),0,end)
    const across=want.x-cloth(0,along,a).x
    cloth(across,along,out)
    return true
  }
  function begin(below=false){
    descending=true
    player.calm?.()
    swatter?.reset?.()
    u=clamp(player.pos.x-EXIT.x,-.092,.092)
    s=below?end:clamp(-.30-player.pos.z,rim,.169)
    turn=Math.atan2(player.forward.x,-player.forward.z)
    if(!below){
      view.subVectors(camera.position,player.pos)
      shoulder=view.x<0?-1:1
      from.setFromVector3(view)
      camera.getWorldDirection(look).multiplyScalar(from.radius).add(view)
      startFov=camera.fov
    }
    cloth(u,s,center)
    forward.set(0,0,-1)
  }
  function follow(){
    // Orbit outside the wood according to the actual contact point. The same
    // angle is traversed in reverse when climbing, with no elapsed-time track.
    const top=smooth(s,.092,.184),bottom=smooth(s,.87,end)
    const wall=smooth(s,.16,.31)*(1-smooth(s,.8,.96))
    view.set(shoulder*(.095-.067*wall),.061+.018*wall,-.047-.059*wall)
    const dist=camera.aspect<1?.099:.082
    const yaw=cam.yaw, pitch=clamp(cam.pitch,.06,1.15)
    view.lerp(a.set(Math.sin(yaw)*dist,dist*pitch,Math.cos(yaw)*Math.min(dist,.078)),bottom)
    // Above the lower bend keep the lens in front of the hanging fabric.
    view.z=Math.min(view.z,-.504-player.pos.z)
    to.setFromVector3(view)
    const angle=to.theta-from.theta
    view.setFromSphericalCoords(lerp(from.radius,to.radius,top),lerp(from.phi,to.phi,top),
      from.theta+Math.atan2(Math.sin(angle),Math.cos(angle))*top)
    camera.position.copy(player.pos).add(view)
    target.copy(player.pos).addScaledVector(look,1-top).addScaledVector(forward,.006*wall)
      .addScaledVector(a.set(-Math.sin(yaw),0,-Math.cos(yaw)),bottom*.034)
    camera.lookAt(target)
    camera.fov=lerp(startFov,camera.aspect<1?73:58,top)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
  }
  function update(dt,unlocked,playing=true){
    cook?.update(dt,player.pos)
    const p=player.pos
    const cos=Math.cos(cam.yaw),sin=Math.sin(cam.yaw)
    const along=playing?input.y*cos+input.x*sin:0
    const across=playing?input.x*cos-input.y*sin:0
    if(!descending){
      const near=Math.abs(p.x-EXIT.x)<.092&&p.z<-.389&&p.z>-.484&&p.y>.0005&&p.y<.012
      if(unlocked&&near&&along>.05&&player.mode==='ground'&&player.up.y>.7&&!player.down&&!player.charging)begin()
      return
    }
    if(!playing||Math.hypot(along,across)<.05||!dt){player.vel.set(0,0,0);return}
    prev.copy(p)
    const stride=dt*.18/Math.max(1,Math.hypot(along,across))
    s=clamp(s+along*stride,rim,end)
    u=clamp(u+across*stride,-.092,.092)
    cloth(u,s,center)
    forward.subVectors(cloth(u,s+.007,a),cloth(u,s-.007,b)).normalize()
    side.subVectors(cloth(u+.007,s,a),cloth(u-.007,s,b))
    up.crossVectors(side,forward).normalize()
    side.crossVectors(forward,up).normalize()
    const angle=Math.atan2(across,along)-turn
    turn+=clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-dt*12,dt*12)
    face.copy(forward).multiplyScalar(Math.cos(turn)).addScaledVector(side,Math.sin(turn))
    right.crossVectors(up,face)
    pose.setFromRotationMatrix(basis.makeBasis(right,up,face))
    player.orientation.slerp(pose,1-Math.exp(-dt*52))
    player.up.set(0,1,0).applyQuaternion(player.orientation)
    player.forward.set(0,0,1).applyQuaternion(player.orientation)
    p.copy(center).addScaledVector(up,EXIT.y)
    player.vel.subVectors(p,prev).divideScalar(dt).clampLength(0,.24)
    follow()
    if(s>=end&&along>0)return 'floor'
    if(s<=rim&&along<0)return 'table'
  }
  function reset(){descending=false}
  function dispose(){
    cook?.dispose()
    towel?.removeFromParent()
    towel?.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
  }
  return {update,reset,dispose,surface,climb:()=>begin(true),get descending(){return descending}}
}

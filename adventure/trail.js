import * as T from 'three'
import {BRINK, HALF, cloth, end, locate} from './towel.js'

const V=T.Vector3, Q=T.Quaternion
const {smoothstep:smooth,clamp,lerp,damp}=T.MathUtils
export const EXIT=new V(.44,.0052,-.448)

// On the table the cotton is ground like any other: the spider walks, hunts and
// leaps on it. Here it goes on where the wood ends. `HOLD` is how near to a
// selvage its body gets on the way down, `LEAVE` is where it is back on the table.
const HOLD=HALF-.004, ENTER=BRINK-.044, LEAVE=BRINK-.062, PACE=.18
// As far as it gets while there is no floor yet: the view still hangs beside it there.
export const WAIT=.76
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)), up1=new V(0,1,0)

// Body and feet follow the same surface as the woven stripes. The frame is
// averaged over a body length so a single raised thread cannot turn the camera.
export function createTrail({camera,player,swatter,input,cam,towel=null}){
  const center=new V(),prev=new V(),delta=new V(),forward=new V(),up=new V(),right=new V()
  const a=new V(),b=new V(),side=new V(),basis=new T.Matrix4(),view=new V()
  const from=new T.Spherical(),to=new T.Spherical(),look=new V(),target=new V()
  const face=new V(),pose=new Q(),place={}
  const step=new V(),slip=new V(),glance=new V(),last=new V(),lastLook=new V(),go=new T.Vector2()
  const ahead=()=>cam.yaw+(cam.hold||0)
  let descending=false, s=0, u=0, turn=0, startFov=58, shoulder=1
  let start=ENTER, facing=0, way=0, mirror=1, swing=0, drift=0, fresh=0
  function surface(want,out){
    const along=clamp(s+delta.subVectors(want,center).dot(forward),0,end)
    const across=clamp(want.x-cloth(0,along,a).x,-HALF,HALF)
    cloth(across,along,out)
    return true
  }
  // Is the spider on the outer face of the cloth?
  function on(p=player.pos){
    if(Math.abs(p.x-EXIT.x)>HALF+.02||p.z>-.29||p.z<-.62||p.y>.02||p.y<-.77)return null
    locate(p,place)
    return place.off<.002&&Math.abs(place.high-EXIT.y)<.0026?place:null
  }
  function begin(below=false){
    descending=true
    player.calm?.()
    swatter?.reset?.()
    // It carries on at the speed, in the direction and with the view it has. Where
    // the view had swung round the jug, forward is where it really looks.
    cam.yaw=ahead();cam.hold=0
    way=facing=cam.yaw;mirror=1;swing=0;fresh=1
    if(below){
      u=clamp(player.pos.x-EXIT.x,-HOLD,HOLD);s=end
      start=ENTER
      // Up on the table the view will be behind the spider again.
      from.set(.08,1.32,facing)
      look.set(-Math.sin(facing),0,-Math.cos(facing)).multiplyScalar(.03)
      startFov=camera.aspect<1?74:60
    }else{
      locate(player.pos,place)
      u=clamp(place.u,-HOLD,HOLD);s=clamp(place.s,LEAVE,end)
      start=Math.min(s,BRINK)
      view.subVectors(camera.position,player.pos)
      shoulder=view.x<0?-1:1
      from.setFromVector3(view)
      camera.getWorldDirection(look).multiplyScalar(from.radius).add(view)
      startFov=camera.fov
    }
    frame()
    go.set(player.vel.dot(side),player.vel.dot(forward)).divideScalar(PACE).clampLength(0,1)
    turn=Math.atan2(player.forward.dot(side),player.forward.dot(forward))
    slip.subVectors(player.pos,step.copy(center).addScaledVector(up,EXIT.y))
    // Whatever is left between this view and the one of the climb is made good on the way.
    last.copy(camera.position);camera.getWorldDirection(lastLook).multiplyScalar(from.radius).add(last)
    aim()
    drift=1
    step.subVectors(last,view.add(player.pos))
    glance.subVectors(lastLook,target)
  }
  function frame(){
    cloth(u,s,center)
    forward.subVectors(cloth(u,Math.min(end,s+.007),a),cloth(u,Math.max(0,s-.007),b)).normalize()
    side.subVectors(cloth(u+.007,s,a),cloth(u-.007,s,b))
    up.crossVectors(side,forward).normalize()
    side.crossVectors(forward,up).normalize()
  }
  const wall=()=>smooth(s,.16,.31)*(1-smooth(s,.8,.96))
  function aim(){
    // Orbit outside the wood according to the actual contact point. The same
    // angle is traversed in reverse when climbing, with no elapsed-time track.
    const top=smooth(s,start,start+.092),bottom=smooth(s,.87,end),hang=wall()
    view.set(shoulder*(.095-.067*hang),.061+.018*hang,-.047-.059*hang)
    // The hand still looks around while it hangs there.
    view.applyAxisAngle(b.set(0,1,0),swing*hang)
    const dist=camera.aspect<1?.099:.082
    const yaw=cam.yaw, pitch=clamp(cam.pitch,.06,1.15)
    view.lerp(a.set(Math.sin(yaw)*dist,dist*pitch,Math.cos(yaw)*Math.min(dist,.078)),bottom)
    // Above the lower bend keep the lens in front of the hanging fabric.
    view.z=Math.min(view.z,-.504-player.pos.z)
    to.setFromVector3(view)
    // It always comes round on the side it began on.
    const turned=yaw-facing, theta=from.theta+turned
    let round=wrap(to.theta-theta)
    if(round*shoulder<-.5)round+=shoulder*2*Math.PI
    view.setFromSphericalCoords(lerp(from.radius,to.radius,top),lerp(from.phi,to.phi,top),theta+round*top)
    target.copy(player.pos).addScaledVector(b.copy(look).applyAxisAngle(up1,turned),1-top).addScaledVector(forward,.006*hang)
      .addScaledVector(a.set(-Math.sin(yaw),0,-Math.cos(yaw)),bottom*.034)
    camera.fov=lerp(startFov,camera.aspect<1?73:58,top)
  }
  function follow(dt){
    drift*=Math.exp(-dt*5.5)
    aim()
    camera.position.copy(player.pos).add(view).addScaledVector(step,drift)
    camera.lookAt(target.addScaledVector(glance,drift))
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
  }
  // On the table and on the floor the view says where forward is. While the
  // spider hangs there the lens looks back at it from outside, whatever the hand
  // does. So a held key goes on as it was, and the next one means down or up,
  // and left or right as they are in the picture.
  function steer(dt,playing){
    const idle=!playing||input.lengthSq()<.0025, hangs=wall()>.02
    if(!hangs)way=cam.yaw
    else{
      if(idle)way=Math.cos(way)<0?Math.PI:0
      const off=wrap(cam.yaw-way)
      if(Math.abs(off)>.6)cam.yaw=way+damp(off,Math.sign(off)*.6,6,dt)
    }
    if(Math.abs(input.x)<.05)
      mirror=hangs&&right.setFromMatrixColumn(camera.matrixWorld,0).dot(side)*Math.cos(way)<0?-1:1
    swing=damp(swing,hangs?wrap(cam.yaw-way):0,9,dt)
    if(idle)return a.set(0,0,0)
    const cos=Math.cos(way),sin=Math.sin(way),x=input.x*mirror
    return a.set(x*cos-input.y*sin,input.y*cos+x*sin,0)
  }
  // `open`: is there somewhere to go at the bottom?
  function update(dt,playing=true,open=true){
    const p=player.pos
    if(!descending){
      if(!playing||player.mode!=='ground'||player.climb||player.down||player.charging||!on())return
      if(place.normal.dot(player.up)<.5)return
      const along=input.y*Math.cos(ahead())+input.x*Math.sin(ahead())
      // Past the brink nothing else holds it. Before that it goes only where it is sent.
      if(place.s>BRINK+.004||place.s>ENTER&&along>.05&&Math.abs(place.u)<HOLD)begin()
      return
    }
    if(!dt)return
    const {x:across,y:along}=steer(dt,playing), full=Math.max(1,Math.hypot(along,across))
    const ease=1-Math.exp(-dt*(along||across?13:18))
    go.x+=(across/full-go.x)*ease;go.y+=(along/full-go.y)*ease
    if(!along&&!across&&go.length()<.03)go.set(0,0)
    prev.copy(p)
    const stop=open||s>WAIT?end:WAIT
    s=clamp(s+go.y*PACE*dt,LEAVE,stop)
    if(s===stop&&!open)go.y=Math.min(0,go.y)
    u=clamp(u+go.x*PACE*dt,-HOLD,HOLD)
    frame()
    if(along||across){
      const angle=wrap(Math.atan2(go.x,go.y)-turn)
      turn+=clamp(angle,-dt*12,dt*12)
    }
    face.copy(forward).multiplyScalar(Math.cos(turn)).addScaledVector(side,Math.sin(turn))
    right.crossVectors(up,face)
    pose.setFromRotationMatrix(basis.makeBasis(right,up,face))
    fresh*=Math.exp(-dt*20)
    player.orientation.slerp(pose,1-Math.exp(-dt*(52-38*fresh)))
    player.up.set(0,1,0).applyQuaternion(player.orientation)
    player.forward.set(0,0,1).applyQuaternion(player.orientation)
    slip.multiplyScalar(Math.exp(-dt*14))
    p.copy(center).addScaledVector(up,EXIT.y).add(slip)
    if(go.x||go.y||slip.lengthSq()>1e-10)player.vel.subVectors(p,prev).divideScalar(dt).clampLength(0,.24)
    else player.vel.set(0,0,0)
    follow(dt)
    if(s>=stop&&along>0)return open?'floor':'wait'
    // On the tabletop the cloth has no end: past its selvage lies the wood.
    if(s<=LEAVE&&along<0||s<BRINK-.006&&Math.abs(u)>=HOLD&&u*across>0)return 'table'
  }
  function reset(){descending=false}
  function dispose(){
    towel?.removeFromParent()
    towel?.traverse(o=>{
      if(!o.isMesh)return
      const m=o.material
      for(const t of [m.map,m.normalMap,m.roughnessMap]){t?.dispose();t?.image?.close?.()}
      o.geometry.dispose();m.dispose()
    })
  }
  return {update,reset,dispose,surface,on,climb:()=>begin(true),
    get descending(){return descending},
    // How far along the cloth it is.
    get far(){return s},
    // Still over the table, where it can leap.
    get level(){return descending&&s<BRINK-.004},
    // What the lens looks at, for whoever takes over from here.
    get target(){return target}}
}

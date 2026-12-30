// The channel runs alongside the boards. Loop a bridge over the fourth
// low point ahead of the spool, and walk the same silk the claws grip.
import {Group,MathUtils,Quaternion,Vector3} from 'three'
import {createStrands} from '../src/silk.js'
import {createLines} from '../src/line-art.js'
import {createSway} from '../src/sway.js'
import {ORIGIN} from './world.js'

const V=Vector3,{smoothstep,clamp,lerp}=MathUtils
const up=new V(0,1,0),side=new V(1,0,0)
const board=.0004, body=.0052, runIn=.014, runOut=.018
export function crossThread(i){
  const z=1.518-i*.156
  return [[-.15,.112,z],[.028,.067+.003*i,z-.035],[.223,.163,z-.12]]
}
const near=new V(.012,board,1.200).add(ORIGIN)
const high=new V(...crossThread(3)[1]).add(ORIGIN)
const far=new V(.015,board,.888).add(ORIGIN)
const start=new V().subVectors(high,near).setY(0).normalize()
const finish=new V().subVectors(far,high).setY(0).normalize()
const foot=new V().copy(near).addScaledVector(start,-runIn).setY(ORIGIN.y+body)
const spool=new V(.036,body,1.214).add(ORIGIN)
const facing=new Quaternion().setFromAxisAngle(up,Math.atan2(start.x,start.z))
const back=new Quaternion().setFromAxisAngle(up,Math.atan2(-start.x,-start.z))

function bridge(){
  const points=[near],size=[0]
  // Pin the crown exactly to the existing cross-thread. A shallow catenary
  // on either side gives the feet the same rest curve as the drawn cord.
  for(const [a,b] of [[near,high],[high,far]]){
    for(let i=1;i<=28;i++){
      const t=i/28,p=new V().lerpVectors(a,b,t)
      p.y-=.002*4*t*(1-t)
      size.push(size.at(-1)+p.distanceTo(points.at(-1)))
      points.push(p)
    }
  }
  return createSway({points,size,length:size.at(-1)})
}

const throwTime=.32,pinTime=.115,turnTime=.325
const walk=throwTime+pinTime+turnTime
const ramp=.155,pace=.177
export function createSling(scene,hero){
  const line=bridge(),length=line.length+runIn+runOut
  // The strand, its knots and the kitchen gait all use world metres.
  const rig=new Group()
  rig.position.copy(ORIGIN).negate()
  rig.name='Stream crossing silk'
  scene.add(rig)
  const cord=createLines(rig),cast=createStrands(rig,2)
  cast.mesh.visible=false
  const span={sway:line,normals:[up,up],local:true,age:0,left:0}
  const riding={line,at:-runIn,distance:0,t:0}
  const launch=new V(),old=new V(),heading=new Quaternion(),pitch=new Quaternion()
  const grip=new V(),tip=new V(),front=new V(),rear=new V()
  let time=0,active=false,angle,arc,radius,approach,fade=0,visiting=false
  const duration=length/pace+ramp
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
  function begin(player){
    player.calm()
    player.charge=player.ready=player.near=0
    launch.copy(player.pos)
    heading.copy(player.orientation)
    // Step around the solid bobbin, including if we approached from behind.
    radius=Math.hypot(launch.x-spool.x,launch.z-spool.z)
    angle=Math.atan2(launch.z-spool.z,launch.x-spool.x)
    arc=wrap(Math.atan2(foot.z-spool.z,foot.x-spool.x)-angle)
    approach=Math.max(.29,Math.abs(arc)*.19+Math.abs(radius-foot.distanceTo(spool))/.18)
    active=true
    time=-approach
  }
  // One body length either side of a knot belongs to the floor. Sample a
  // short chord across it so the body pitches gradually while the toes trade.
  function track(a,out){
    if(a<0)return out.copy(near).addScaledVector(start,a).setY(ORIGIN.y+board*smoothstep(a,-runIn,0))
    if(a>line.length)return out.copy(far).addScaledVector(finish,a-line.length).setY(ORIGIN.y+board*(1-smoothstep(a-line.length,0,runOut)))
    return line.at(a,out)
  }
  function climb(player,t){
    const edge=Math.min(t,duration-t,ramp)
    const d=pace*(t<ramp?t*t/(2*ramp):t>duration-ramp?length/pace-edge*edge/(2*ramp):t-ramp/2)
    // A small surge with each alternating pull. Keep both endpoints exact.
    const a=d+.00062*Math.sin(2*Math.PI*d/.012)*smoothstep(edge,0,ramp)-runIn
    riding.at=a
    riding.distance=a+runIn
    riding.t=riding.distance/length
    player.streamRide=riding
    track(a-.011,rear)
    track(a+.011,front).sub(rear).normalize()
    track(a,player.pos)
    player.pos.y+=body
    player.orientation.setFromAxisAngle(up,Math.atan2(front.x,front.z))
      .multiply(pitch.setFromAxisAngle(side,-Math.asin(front.y)))
  }
  function step(player,dt,sound){
    old.copy(player.pos)
    const before=time
    time+=dt
    if(before<0&&time>=0)sound('thwip')
    if(time<0){
      const k=smoothstep(time,-approach,0),a=angle+arc*k
      const r=lerp(radius,foot.distanceTo(spool),k)+.004*Math.sin(Math.PI*k)
      player.pos.set(spool.x+r*Math.cos(a),lerp(launch.y,foot.y,k),spool.z+r*Math.sin(a))
      player.orientation.slerpQuaternions(heading,back,k)
    }else if(time<walk){
      player.pos.copy(foot)
      player.orientation.slerpQuaternions(back,facing,smoothstep(time,throwTime+pinTime,walk))
    }else climb(player,Math.min(time-walk,duration))
    player.vel.subVectors(player.pos,old).divideScalar(dt)
    player.forward.set(0,0,1).applyQuaternion(player.orientation)
    if(time>=walk+duration){
      player.vel.set(0,0,0)
      player.streamRide=null
      active=false
    }
  }
  // Unroll from the moving spinnerets, over the high thread, then down
  // to the wood. Set the near end down before turning back to step on.
  function draw(dt){
    const casting=active&&time>0&&time<throwTime+pinTime
    cast.mesh.visible=casting
    if(casting){
      hero.tail.localToWorld(grip.copy(hero.spinneret))
      grip.lerp(near,smoothstep(time,throwTime,throwTime+pinTime))
      const a=clamp(time/.16,0,1),b=clamp((time-.16)/(throwTime-.16),0,1)
      tip.lerpVectors(grip,high,a)
      cast.set(0,grip,tip,.002-.009*Math.sin(Math.PI*a),.85,0,.00016)
      tip.lerpVectors(high,far,b)
      cast.set(1,high,tip,.002-.013*Math.sin(Math.PI*b),b>0?.85:0,0,.00016)
      cast.upload(time)
    }
    const taut=active&&time>=throwTime+pinTime
    if(taut||visiting)fade=1.4
    else fade=Math.max(0,fade-dt)
    if(fade||span.left){
      span.left=fade
      span.age=taut?time-throwTime-pinTime+.095:span.age+dt
      span.grip=taut?hero.root.position:null
      cord([span])
    }
    visiting=false
  }
  // A visiting rider sends distance from the approach, in the regular
  // weave pose. Do not give another spider control of the local crossing.
  function visitor(pose){
    if(!pose||pose.distance>length+.001)return null
    visiting=true
    return {line,at:pose.distance-runIn}
  }
  return {begin,step,draw,visitor,line,get active(){return active},
    get brace(){return active?smoothstep(time,-.09,.025)*(1-smoothstep(time,.24,.42)):0}}
}

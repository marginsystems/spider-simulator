import {MathUtils} from 'three'
import {avoidPipes} from './pipes.js'
import {enclose} from './gutter.js'
const {clamp}=MathUtils
const {abs,min,max,sqrt}=Math
const legs=[[-.77,2.011],[-.77,2.42],[-.26,2.35],[-.204,1.944]]
const table=[[-1.20,2.47],[.32,2.47],[-1.20,3.25],[.32,3.25]]
const posts=[-.226,-.103,.103,.226]
const trees=[[-.52,.24,.051],[.66,.16,.047]]

// Resolve against the solid footprint of each piece. At 120 Hz even a
// full-strength leap advances less than the width of a contact in a step.
// Rounded corners let a glancing spider slide around the obstacle.
function roundBox(p,x,z,w,d,r,c=1,s=0) {
  const u=(p.x-x)*c-(p.z-z)*s,v=(p.x-x)*s+(p.z-z)*c
  if(abs(u)>=w+r||abs(v)>=d+r)return
  let dx=u-clamp(u,-w,w),dz=v-clamp(v,-d,d)
  const sq=dx*dx+dz*dz
  if(sq>=r*r)return
  if(sq>1e-14){
    const k=r/sqrt(sq)-1
    dx*=k;dz*=k
  }else if(w-abs(u)<d-abs(v)){
    dx=(u<0?-1:1)*(w+r)-u
  }else{
    dz=(v<0?-1:1)*(d+r)-v
  }
  p.x+=dx*c+dz*s;p.z+=dz*c-dx*s
}

export function hemCrossed(p,last) {
  return abs(p.x)<.092 && last<=2.2715 && p.z>=2.269 && p.z>last && p.y<.014
}
export function inDrain(p){
  return p.z<.13 && abs(p.x)>1.551
}

export function constrain(p,previous,shoes=[],camera=false){
  const r=camera?.003:.0118, y=p.y
  if(p.z>1.61){
    // The arch narrows as the body rises. Its cheek and rear face are
    // separate from the recessed window wall and cabinet side returns.
    const gap=y>.076?0:clamp(.046-max(0,y-.009)*.44,.005,.046)
    const edge=camera?r:.0167
    if(abs(p.x)>=gap&&p.z<1.6955+edge&&p.z>1.6525-edge){
      if(previous>=1.6955+edge)p.z=1.6955+edge
      else if(previous<=1.6525-edge)p.z=1.6525-edge
    }
    for(const side of [-1,1]){
      roundBox(p,side*(.82+gap)/2,1.674,(.82-gap)/2,.0215,edge)
      roundBox(p,side*.806,1.762,.0135,.083,r)
    }
    if(p.z>1.674){
      p.x=clamp(p.x,-2.174+r,1.294-r)
      p.z=min(5.144-r,p.z)
      if(abs(p.x)>.81)p.z=max(p.z,1.856+r)
      for(const [x,z] of legs)roundBox(p,x,z,0,0,(y<.029?.022:.018)+r)
      for(const [x,z] of table)roundBox(p,x,z,.032,.032,r+.003)
      for(const foot of shoes)if(y<foot.height+r)
        roundBox(p,foot.x,foot.z,.006,foot.halfLength-foot.halfWidth+.006,
          foot.halfWidth-.006+r,Math.cos(foot.yaw),Math.sin(foot.yaw))
      // Follow the bottom of the hanging fold. There is open floor behind it.
      const fold=2.322+sqrt(max(0,.048**2-max(0,.049-y)**2))
      roundBox(p,0,fold,.102,0,r+.001)
    }
  }
  if(p.z<=1.674&&p.z>.38){
    for(const side of [-1,1]){
      roundBox(p,side*.262,1.081,.0375,.61,r)
      roundBox(p,side*.93,.49,.698,.053,r)
    }
    for(const x of posts)roundBox(p,x,.503,.0045,.0115,r)
    if(camera)avoidPipes(p,r,roundBox)
    if(y<.012+.004)roundBox(p,.036,1.214,.004,.0035,r+.0027,.973666,.227978)
    if(y>.047&&abs(p.z-.503)<.0095+r){
      // A spider standing on the pipe can keep pressing into the grille.
      // Preserve its perch when the last step already touched the face.
      if(previous>=.5125+r-1e-6)p.z=.5125+r
      else if(previous<=.4935-r+1e-6)p.z=.4935-r
      else if(!camera)p.y=.047
    }
  }
  if(p.z<.57){
    for(const [x,z,radius] of trees)roundBox(p,x,z,0,0,radius+r)
    roundBox(p,-.83,-.24,.024,0,.041+r,.644,-.764)
    if(p.z>.105){
      for(const side of [-1,1])roundBox(p,side*1.601,.28,.0225,.1775,r)
    }
    if(y<.033&&p.z< -1.7){
      roundBox(p,.946,-1.767,.008,.003,r+.012)
      roundBox(p,.301,-1.922,.007,.006,r+.014)
      roundBox(p,.353,-1.936,.004,.003,r+.01)
    }
    enclose(p,r,roundBox)
    if(p.z< -2.1155+r)p.z=-2.1155+r
  }
}

// Progress is recorded in the save and exposed to the test harness. It
// doesn't write navigation instructions into the player's field of view.
export function letter({z,x},met,reunited,thread){
  if(z>2.13)return ['floor']
  if(z>1.775)return ['spoon']
  if(z>1.56)return ['crack']
  if(z>1.28)return ['pipes']
  if(z>1.06)return ['silk']
  if(z>.67)return ['beam']
  if(z>.46)return ['vent']
  if(z>.125)return ['garden']
  if(z>-.4)return [x>.062&&!thread?'thread':'curb']
  if(z>-.965)return ['lane']
  if(z>-1.161)return ['rest']
  if(z>-1.724)return ['lane2']
  return [met||reunited?'reunion':'home']
}
export function record(storage){
  let caught=0,far=0,gems=0
  try {
    const old=JSON.parse(storage.getItem('spider-pip')||'{}')
    caught=clamp(Number(old.caught)||0,0,2)
    gems=Number(old.gems)&7
    far=clamp(Number(old.far)||0,0,7)
  } catch {}
  const save=()=>{try{storage.setItem('spider-pip',JSON.stringify({caught,far,gems}))}catch{}}
  return {get caught(){return caught},get far(){return far},
    get gems(){return gems},collect(i){gems|=1<<i;save()},
    feed(){if(caught<2){caught++;save();return true}return false},
    reach(stage){if(far<stage){far=stage;save()}}
  }
}

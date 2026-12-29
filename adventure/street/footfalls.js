import {travel,wrap,pathZ,strides} from './traffic.js'

function ease(t){
  const x=Math.max(0,Math.min(t,1))
  return x*x*(3-2*x)
}

// Sample the same fitted scan used by the shoe, its contact shadow and the
// damage test. One cycle contains 100 pairs of measured heel/toe extents.
export function sampleWalker(out,actor,time) {
  const {route,poses,size}=actor
  const distance=out.distance=travel(route,time)
  const step=out.step=strides(route,distance)
  const cycle=out.cycle=step-Math.floor(step)
  const frame=Math.floor(cycle*100),alpha=cycle*100-frame
  const current=poses[frame],next=poses[(frame+1)%100]
  const x=out.x=route.sign*wrap(distance),z=out.z=pathZ(route,distance)
  const right=current[0][1]+(next[0][1]-current[0][1])*alpha
  const left=current[1][1]+(next[1][1]-current[1][1])*alpha
  const floor=out.floor=Math.min(right,left)
  for(let k=0;k<2;k++){
    const f=out.feet[k],a=current[k],b=next[k]
    const near=a[5]+(b[5]-a[5])*alpha,far=a[6]+(b[6]-a[6])*alpha
    const inner=a[7]+(b[7]-a[7])*alpha,outer=a[8]+(b[8]-a[8])*alpha
    // The lowest tread alone misses the spider-sized gap under the arch.
    // Use the whole measured footprint while the ankle is flat (.11–.36
    // in groundedWalk), blending into the loaded heel or toe as it rolls.
    const phase=(cycle+k*.5)%1
    const flat=ease((phase-.045)/.065)*(1-ease((phase-.36)/.065))
    const along=a[2]+(b[2]-a[2])*alpha,across=a[0]+(b[0]-a[0])*alpha
    f.lift=((k?left:right)-floor)*size
    f.along=(near+far)*.5*(1-flat)+along*flat
    f.across=(inner+outer)*.5*(1-flat)+across*flat
    f.x=x+route.sign*f.along*size
    f.z=z-route.sign*f.across*size
    f.length=Math.max(.023,((far-near)*(1-flat)+(a[4]+(b[4]-a[4])*alpha)*flat)*.5*size)
    f.width=Math.max(.028,((outer-inner)*(1-flat)+(a[3]+(b[3]-a[3])*alpha)*flat)*.5*size)
    f.centerX=x+route.sign*along*size
    f.centerZ=z-route.sign*across*size
  }
}

// Bound elapsed time and travel separately. A stalled frame can straddle
// both heel strike and toe-off. A respawn must never sweep across a lane.
export function footfalls(actors) {
  const hazards=actors.filter(a=>a.route.lane<2)
  const sample={feet:[{},{}]}
  const previous={x:0,y:0,z:0}
  const last=new Map()
  let before=NaN
  function resetContacts(){before=NaN;last.clear()}
  function advance(time,p) {
    const dt=time-before
    const dx=p.x-previous.x,dy=p.y-previous.y,dz=p.z-previous.z
    const distance=Math.hypot(dx,dy,dz)
    const sweep=dt>0 && dt<=.4 && distance<=Math.min(.28,.02+dt*2)
    const count=sweep?Math.max(1,Math.ceil(dt*240),Math.ceil(distance/.004)):1
    let first=false
    for(const a of hazards){
      const {route,style,walker}=a
      if(Math.abs(p.z-route.z)>.24+(sweep?Math.abs(dz):0))continue
      // Half a stride and a generous bound on forward motion during the frame.
      if(Math.abs(a.x-p.x)>.74+(sweep?Math.abs(dx)+dt*3:0))continue
      for(let i=1;i<=count;i++){
        const u=i/count
        const y=p.y-dy*(1-u)
        if(y>.013||y<-.002)continue
        const impactTime=i===count?time:before+dt*u
        if(i!==count)sampleWalker(sample,a,impactTime)
        const pose=i===count?a:sample
        for(let foot=0;foot<2;foot++){
          const f=pose.feet[foot]
          if(f.lift>Math.min(.009,y+.0045))continue
          const x=p.x-dx*(1-u)-f.x,z=p.z-dz*(1-u)-f.z
          // Rounded sole plus the spider's 7 mm collision radius.
          const rx=Math.max(0,Math.abs(x)-f.length+.016)
          const rz=Math.max(0,Math.abs(z)-f.width+.016)
          if(rx*rx+rz*rz>.023**2)continue
          const id=walker*2+foot,step=Math.floor(pose.step+.5*foot+.2)
          if(last.get(id)===step)continue
          last.set(id,step)
          if(!first||impactTime<first.impactTime)first={
            sign:route.sign,lane:route.lane,walker,foot,style,impactTime,
            x:f.x,z:f.z,length:f.length,width:f.width,lift:f.lift,
            contactId:id+':'+step
          }
        }
      }
    }
    before=time
    previous.x=p.x;previous.y=p.y;previous.z=p.z
    return first
  }
  return {advance,resetContacts}
}

// Route metres, matching the lathed copper, flanges and post centres in
// route.py. Smooth the narrow crimp seams into the socket for the feet.
const pipes=[[-.116,.072,.016],[-.167,.116,.025],[-.185,.039,.012]]
const brackets=[.65,.978,1.355,1.573]
const start=.455, end=1.658
const profile=[[start,0]]
for(const z of brackets){
  for(const [offset,rise] of [[-.030,0],[-.021,.004],[-.012,.003],[-.005,.005],
    [.005,.005],[.012,.003],[.021,.004],[.030,0]])profile.push([z+offset,rise])
}
profile.push([end,0])

export function pipeSurfaces(pts){
  function quad(a,b,c,d){pts.push(...a,...b,...c,...a,...c,...d)}
  for(const [x,y,r] of pipes){
    const steps=48
    let prev
    for(let i=0;i<=steps;i++){
      const angle=i*2*Math.PI/steps
      const row=profile.map(([z,h])=>[x+(r+h)*Math.cos(angle),y+(r+h)*Math.sin(angle),z])
      if(prev){
        for(let j=1;j<row.length;j++)quad(prev[j-1],row[j-1],row[j],prev[j])
        pts.push(x,y,start,...row[0],...prev[0],x,y,end,...prev.at(-1),...row.at(-1))
      }
      prev=row
    }
    for(const z of brackets){
      const ring=(h,w,d)=>[[x+w,h,z-d],[x+w,h,z+d],[x-w,h,z+d],[x-w,h,z-d]]
      const low=ring(-.003,.006,.0045),high=ring(y,.006,.0045)
      for(let j=0;j<4;j++)quad(low[j],high[j],high[(j+1)%4],low[(j+1)%4])
    }
  }
}

// The orbit arm can touch any side of a pipe, including the crown.
export function avoidPipes(p,clearance,box){
  const {abs,hypot}=Math
  if(p.z>.51&&p.z<1.65)p.y=Math.min(.198-clearance,p.y)
  if(p.z<start-clearance||p.z>end+clearance||p.x>-.083)return
  let collar=0
  for(const z of brackets){
    const d=abs(p.z-z)
    if(d<=.026+clearance)collar=d<.006+clearance?.005:.004
    if(d<=.0045+clearance)for(const [x,y] of pipes)if(p.y<y)box(p,x,z,.006,.0045,clearance)
  }
  for(const [x,y,r] of pipes){
    const dx=p.x-x,dy=p.y-y,d=hypot(dx,dy),limit=r+collar+clearance
    if(d>=limit)continue
    p.x=x+(d?dx/d:1)*limit
    p.y=y+(d?dy/d:0)*limit
  }
}

// Raising a retracted lens can put it on the opposite side of the tube.
// Check the line from the spider again, then look along the free side of
// the support. Keep the forward/backward choice of the player's orbit.
function obstructed(p,dx,dy,dz){
  for(let i=1;i<=28;i++){
    const t=i/28,x=p.x+dx*t,y=p.y+dy*t,z=p.z+dz*t
    if(z<start-.001||z>end+.001||x>-.09)continue
    let collar=0
    for(const at of brackets){
      const d=Math.abs(z-at)
      if(d<.027)collar=d<.007?.005:.004
      if(d<.0055)for(const [cx,cy] of pipes)if(y<cy&&Math.abs(x-cx)<.007)return true
    }
    for(const [cx,cy,r] of pipes)
      if((x-cx)**2+(y-cy)**2<(r+collar+.001)**2)return true
  }
  return false
}
function clearView(p,eye,origin){
  const dx=eye.x-origin.x-p.x,dy=eye.y-origin.y-p.y,dz=eye.z-origin.z-p.z
  const overhead=p.x<-.08&&p.z>.521&&dx*dx+dz*dz<.024**2
  if(!overhead&&!obstructed(p,dx,dy,dz))return
  const along=dz<0?-.064:.064
  const z=p.z+along<.526||p.z+along>1.64?-along:along
  for(const rise of [.032,.009,0,-.019]){
    const y=Math.min(.193,Math.max(.008,p.y+rise))
    for(const side of [.048,-.048,.016,-.016,0]){
      const x=Math.max(-.218,p.x+side)
      if(obstructed(p,x-p.x,y-p.y,z))continue
      eye.set(x,y,p.z+z).add(origin)
      return
    }
  }
}

const lastEye=new WeakMap()
export function pipeView(p,eye,origin,dt=1/60){
  if(p.z<.49||p.z>1.655||p.x>-.01){
    lastEye.delete(eye)
    return
  }
  clearView(p,eye,origin)
  const last=lastEye.get(eye)
  if(!last){
    lastEye.set(eye,eye.clone())
    return
  }
  // Keep a shoulder change continuous, except when the old side has
  // closed off behind us. Never interpolate the lens through the pipe.
  const distance=last.distanceTo(eye)
  for(let t=Math.max(0,dt)*.75/distance;t<1;t+=.06){
    const x=last.x+(eye.x-last.x)*t,y=last.y+(eye.y-last.y)*t,z=last.z+(eye.z-last.z)*t
    if(obstructed(p,x-origin.x-p.x,y-origin.y-p.y,z-origin.z-p.z))continue
    eye.set(x,y,z)
    break
  }
  last.copy(eye)
}

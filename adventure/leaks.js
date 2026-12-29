import * as T from 'three'

export const filmY=-.0018 // 0.2 mm above the recessed pipe beam
export const leaks=[
  {x:-.116,z:1.378,period:1.64,offset:.38,r:.00265},
  {x:-.116,z:1.001,period:2.32,offset:1.75,r:.00215}
]
const {min,max,sin,cos,hypot,sqrt}=Math
const g=9.81
const capillary=.053 // bottom of the pipe collar at z = joint + 23 mm
const limit=12

// Both the shaded wood and the reflected film use this contour.
// The longer tongue follows the grain away from the pipe clamp.
export const stain=`
  float stainEdge(vec2 p){
    vec2 d=p-(p.y>1.19?vec2(${leaks[0].x},${leaks[0].z}):vec2(${leaks[1].x},${leaks[1].z}));
    float s=p.y>1.19?1.:1.23;
    d*=s;
    float r=length((d+vec2(.009,-.008))/vec2(.026,.036));
    r=min(r,length((d+vec2(.025,-.035))/vec2(.019,.029)));
    r=min(r,length((d+vec2(.037,.004))/vec2(.013,.021)));
    return r+.055*sin(d.y*361.+sin(d.x*223.))+.028*sin(d.x*717.+d.y*224.);
  }`

export function footprint(x,y,z){
  if(y>.0095)return null
  if(z>.515&&z<1.665){
    if(x>.093&&x<.229)return 'channel'
    if(x<-.098&&x>-.178&&y<.0075){
      const d=leaks[z>1.19?0:1],s=z>1.19?1:1.23
      const a=(x-d.x)*s,b=(z-d.z)*s
      if(min(hypot((a+.009)/.026,(b-.008)/.036),hypot((a+.025)/.019,(b-.035)/.029),
        hypot((a+.037)/.013,(b+.004)/.021))<1.045)return 'seep'
    }
  }else if(z>1.85&&z<2.075&&Math.abs(x)<.293){
    const v=z-1.985
    const edge=min(hypot(x*3.8,(v+.029*sin(x*28)+.012)*19),hypot((x-.063)*16,(z-1.896)*25))
    if(edge+.09*sin(x*103+sin(v*162))+.035*sin(x*332+v*119)<1.026)return 'spill'
  }
  return null
}

// Small queues per body of water. Store age in the shader, rather than
// subtracting two large, imprecise room timestamps on the GPU.
export function waterMotion(){
  const pools={}
  for(const name of ['seep','channel','spill']){
    pools[name]={waves:{value:Array.from({length:limit},()=>new T.Vector4())},activeWaves:{value:0}}
  }
  const taps=Array.from({length:limit},()=>({point:new T.Vector4(),born:0,pool:null}))
  let slot=0,lastTime=-1,wet=null,lastX=0,lastZ=0,remaining=0
  function strike(pool,x,z,t,strength){
    const tap=taps[slot]
    tap.pool=pool;tap.born=t
    tap.point.set(pool==='channel'?T.MathUtils.clamp(x,.099,.223):x,z,0,strength)
    slot=(slot+1)%limit
  }
  function update(t,{x,y,z}){
    const pool=footprint(x,y,z),dx=x-lastX,dz=z-lastZ,d=hypot(dx,dz)
    if(t<lastTime){
      wet=null
      for(const tap of taps)tap.pool=null
    }
    if(pool){
      if(pool!==wet||d>.06){
        strike(pool,x,z,t,1.34)
        remaining=.007
      }else if(d>.000001){
        // Emit from the two rows of feet every 18 mm of travel. Interpolate
        // skipped footfalls so low refresh rates preserve the same wake.
        while(remaining<=d){
          const f=remaining/d,at=lastTime+(t-lastTime)*f
          for(const side of [-1,1]){
            const a=.007*side/d
            strike(pool,lastX+dx*f-dz*a,lastZ+dz*f+dx*a,at,side<0?.88:1)
          }
          remaining+=.018
        }
        remaining-=d
      }
    }
    wet=pool;lastTime=t;lastX=x;lastZ=z
    for(const name in pools)pools[name].activeWaves.value=0
    for(const tap of taps){
      if(!tap.pool||t-tap.born>=.63)continue
      const pass=pools[tap.pool]
      tap.point.z=t-tap.born
      pass.waves.value[pass.activeWaves.value++].copy(tap.point)
    }
  }
  return {pools,update,limit}
}

// One timeline drives release, impact, the crown, spray and outgoing ring.
// Analytic flight also gives a correct splash when the impact fell between frames.
export function bead(t,leak,out){
  const {period,offset,r}=leak
  const age=(t+offset)%period
  const release=capillary-1.46*r
  const duration=sqrt(2*(release-filmY-r)/g)
  const fall=age-period+duration
  out.age=age
  if(fall>0){
    out.y=release-.5*g*fall*fall
    out.radius=r
    out.height=r*(1+.46*(1-fall/duration)**4)
  }else{
    const f=age/(period-duration)
    const radius=r*Math.cbrt(f)
    out.radius=radius
    out.height=radius*(1+.46*f**4)
    out.y=capillary-out.height+.00022*(1-f)
  }
  return out
}

export function pipeLeaks(scene,ring){
  // One instanced batch for both beads, the rising jets and airborne spray.
  // The env map provides the curved highlights without a transmission pass.
  const glass=new T.MeshPhysicalMaterial({color:0xb1dce8,roughness:.065,clearcoat:1,
    clearcoatRoughness:.046,ior:1.333,opacity:.68,transparent:true,depthWrite:false})
  const drops=new T.InstancedMesh(new T.SphereGeometry(1,18,12),glass,leaks.length*12)
  const rim=new T.LatheGeometry([[.51,.02],[.73,.21],[1,1],[1.06,.88],[.84,.08],[1.38,0]]
    .map(([x,y])=>new T.Vector2(x,y)),64)
  const pos=rim.attributes.position
  for(let i=0;i<pos.count;i++){
    const theta=Math.atan2(pos.getZ(i),pos.getX(i))
    pos.setY(i,pos.getY(i)*(.76+.23*cos(9*theta)+.11*sin(13*theta)))
  }
  rim.computeVertexNormals()
  const crown=new T.InstancedMesh(rim,glass,leaks.length)
  for(const o of [drops,crown]){
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    o.boundingSphere=new T.Sphere(new T.Vector3(-.116,.02,1.19),.235)
    o.renderOrder=1
    scene.add(o)
  }
  drops.name='Leaking joints and spray';crown.name='Splash crowns'
  const pose=new T.Object3D(),sample={}
  function place(o,x,y,z,w,h){
    pose.position.set(x,y,z)
    pose.scale.set(w,h,w);pose.updateMatrix()
    o.setMatrixAt(o.count++,pose.matrix)
  }
  function update(t,p){
    drops.visible=crown.visible=p.z>.34&&p.z<2.02
    drops.count=crown.count=0
    if(!drops.visible)return
    for(let i=0;i<leaks.length;i++){
      const leak=leaks[i],{x,z,r}=leak
      const {age,y,radius,height}=bead(t,leak,sample)
      ring[i].set(x,z,age,r/.00265)
      if(radius>.00015)place(drops,x,y,z,radius,height)
      if(age>.125)continue
      if(age<.057){
        const a=age/.057
        place(crown,x,filmY,z,r*(.5+2.85*a),r*(1.85*sin(a*Math.PI)+.01))
      }
      const jet=age-.023
      if(jet>0&&jet<.085){
        const h=.5*g*jet*(.085-jet)
        place(drops,x,filmY+h*.43,z,r*(.7-.42*jet/.085),.59*h)
      }
      for(let j=0;j<10;j++){
        const theta=2.4*j+1.1*i,k=(j*7%11)/11
        const h=(.28+.29*k)*age-.5*g*age*age
        if(h<.00018)continue
        const d=r+(.10+.06*cos(j*3))*age,w=r*(.10+.10*sin(2*j)**2)
        place(drops,x+cos(theta)*d,filmY+h,z+sin(theta)*d,w,w*(1+.38*k))
      }
    }
    drops.instanceMatrix.needsUpdate=true
    if(crown.count)crown.instanceMatrix.needsUpdate=true
  }
  return {drops,crown,update}
}

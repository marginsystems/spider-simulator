import {Vector3} from 'three'

export const NEST=new Vector3(.145,.004,-1.835)
export const spacing=.021,lip=-1.862,depth=.041
export const DEN=new Vector3(NEST.x-spacing,NEST.y,lip-.015)

// Round the lip and the curled leaf separately so a spider can get close
// enough to greet Pip. The camera sweep samples this same outline.
function rounded(p,left,right,back,front,r){
  const x=Math.min(right,Math.max(left,p.x)),z=Math.min(front,Math.max(back,p.z))
  const dx=p.x-x,dz=p.z-z,sq=dx*dx+dz*dz
  if(sq>=r*r)return
  if(sq>1e-15){
    const k=r/Math.sqrt(sq)
    p.x=x+dx*k;p.z=z+dz*k
  }else{
    const dist=Math.min(x-left,right-x,z-back,front-z)
    if(dist===front-z)p.z=front+r
    else if(dist===z-back)p.z=back-r
    else if(dist===x-left)p.x=left-r
    else p.x=right+r
  }
}

// Called in route coordinates for each player step and camera sample.
export function resolveNest(p,companion,camera=false){
  const radius=camera?.0035:.012
  const near=p.z< -1.81&&p.z> -1.97&&p.x>.042&&p.x<.24
  if(near&&p.y<.046+radius){
    // The leaf's tapered ends sit on the stones. Its curled front edge
    // overhangs the two mouths, above a walking spider's head.
    rounded(p,.099,.191,-1.906,-1.874,radius+.016)
    if(p.y>.018)rounded(p,.122,.168,-1.903,-1.868,radius+.019)
  }
  if(!companion||Math.abs(p.y-companion.y)>(camera?.011:.014))return
  const dx=p.x-companion.x,dz=p.z-companion.z
  const r=radius+.0105,sq=dx*dx+dz*dz
  if(sq>=r*r)return
  if(sq<1e-15){p.z=companion.z+r;return}
  const k=r/Math.sqrt(sq)
  const target=companion.z+dz*k
  if(near&&dz<0&&target<lip+.004+radius&&p.z>lip){
    // Do not squeeze the player between Pip's abdomen and the opening.
    p.x=companion.x+(dx<0?-1:1)*Math.sqrt(Math.max(0,r*r-dz*dz))
  }else{
    p.x=companion.x+dx*k;p.z=target
  }
}

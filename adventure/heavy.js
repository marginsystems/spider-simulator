// The long sums behind the way down: the ground out there as one shape, and the crowns of the trees sorted into
// boxes. Nothing in here knows the scene, so a worker can do them while somebody plays. See aside.js.
import {BufferAttribute, BufferGeometry, Matrix4, Vector3} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {pipeSurfaces} from './pipes.js'

const clamp01=x=>Math.max(0,Math.min(1,x))

// Join the top surface of the spoon, scanned rocks and pastry to one floor.
// Keep the bowl hollow and bridge undercuts too narrow for the body to enter.
// The two sweeps bound slope without spreading each vertex over a large disc.
// Every part is [corners, matrix], both as plain numbers.
function lay({spoon,stones,crumbs,offset}){
  const v=new Vector3(),pts=[]
  const left=-2.24,right=1.68
  function flat(l,r,a,b){
    pts.push(l,0,a,l,0,b,r,0,b,l,0,a,r,0,b,r,0,a)
  }
  const placed=([corners,elements])=>[corners,new Matrix4().fromArray(elements)]
  const rocks=stones.map(placed)
  function region(l,r,a,b,d,parts,base){
    const w=Math.round((r-l)/d)+1,h=Math.round((b-a)/d)+1
    const dx=(r-l)/(w-1),dz=(b-a)/(h-1)
    const heights=new Float32Array(w*h)
    if(base)for(let j=0;j<h;j++)for(let i=0;i<w;i++)
      heights[i+j*w]=base(l+i*dx,a+j*dz)
    for(const [corners,m] of parts){
      const z=m.elements[14]
      if(z && (z<a-.2||z>b+.2))continue
      for(let i=0;i<corners.length;i+=3){
        v.fromArray(corners,i).applyMatrix4(m)
        if(v.x<=l||v.x>=r||v.z<=a||v.z>=b)continue
        const k=Math.round((v.x-l)/dx)+w*Math.round((v.z-a)/dz)
        if(v.y>heights[k])heights[k]=v.y
      }
    }
    for(const dir of [1,-1]){
      for(let k=dir===1?0:w*h-1;k>=0&&k<w*h;k+=dir){
        const x=k%w,prev=k-dir*w
        const side=x-dir>=0&&x-dir<w
        let y=heights[k]
        if(side)y=Math.max(y,heights[k-dir]-dx*.63)
        if(prev>=0&&prev<heights.length){
          y=Math.max(y,heights[prev]-dz*.63)
          if(x>0)y=Math.max(y,heights[prev-1]-d*.9)
          if(x<w-1)y=Math.max(y,heights[prev+1]-d*.9)
        }
        heights[k]=y
      }
    }
    flat(left,l,a,b);flat(r,right,a,b)
    for(let j=1;j<h;j++){
      const z=a+j*dz
      let start=l
      for(let i=1;i<w;i++){
        const x=l+i*dx,k=i+j*w
        const y0=heights[k-w-1],y1=heights[k-1],y2=heights[k],y3=heights[k-w]
        if(!y0&&!y1&&!y2&&!y3)continue
        if(start<x-dx-.000001)flat(start,x-dx,z-dz,z)
        pts.push(x-dx,y0,z-dz,x-dx,y1,z,x,y2,z,x-dx,y0,z-dz,x,y2,z,x,y3,z-dz)
        start=x
      }
      if(start<r-.000001)flat(start,r,z-dz,z)
    }
  }
  const parts=[placed(spoon)]
  if(crumbs)parts.push(placed(crumbs))
  flat(left,right,-2.21,-2.09)
  region(-.09,.44,-2.09,-1.795,.003,rocks)
  flat(left,right,-1.795,.09)
  region(-1.65,1.65,.09,.54,.005,rocks,(x,z)=>
    -.005*clamp01((Math.abs(x)-.154)/.009)*clamp01((z-.117)/.009)*clamp01((.51-z)/.018))
  region(-.245,.26,.54,1.67,.0028,rocks,(x,z)=>
    clamp01((z-.54)/.012)*clamp01((1.655-z)/.01)*(x>.098?-.00055:x<-.098?-.002:0))
  flat(left,right,1.67,1.71)
  region(-.254,.254,1.71,2.21,.0017,parts)
  flat(left,right,2.21,5.22)
  pipeSurfaces(pts)
  const geom=new BufferGeometry()
  geom.setAttribute('position',new BufferAttribute(new Float32Array(pts),3))
  if(offset)geom.translate(...offset)
  return geom
}

// Bin the triangles of a crown by where they are, so that every view draws
// only the boxes it sees. All of them share one index and one set of corners.
function crown({data,stride,offset,ids,divisions}){
  const cell = new Uint8Array(ids.length/3)
  const counts = new Uint32Array(divisions**3)
  const factor = divisions / 65536
  for (let i=0; i<ids.length; i+=3) {
    const v = ids[i]*stride + offset
    const x = Math.floor((data[v]+32768)*factor)
    const y = Math.floor((data[v+1]+32768)*factor)
    const z = Math.floor((data[v+2]+32768)*factor)
    const key = x + divisions*(y + divisions*z)
    cell[i/3] = key
    counts[key] += 3
  }
  const cursor = new Uint32Array(counts.length)
  for (let i=1; i<cursor.length; i++) cursor[i] = cursor[i-1]+counts[i-1]
  const sorted = new ids.constructor(ids.length)
  for (let i=0; i<ids.length; i+=3) {
    const key = cell[i/3], j = cursor[key]
    sorted[j] = ids[i]; sorted[j+1] = ids[i+1]; sorted[j+2] = ids[i+2]
    cursor[key] += 3
  }
  const boxes = []
  for (let i=0; i<counts.length; i++) {
    if (!counts[i]) continue
    const end = cursor[i], start = end-counts[i]
    // A triangle may cross a cell edge. Bound all its corners, so no view
    // (including the mirror and shadow cameras) loses the overlapping part.
    const low = [32767,32767,32767], high = [-32768,-32768,-32768]
    for (let j=start; j<end; j++) {
      const v = sorted[j]*stride + offset
      for (let k=0; k<3; k++) {
        const at = data[v+k]
        if (at<low[k]) low[k] = at
        if (at>high[k]) high[k] = at
      }
    }
    boxes.push({start,count:counts[i],low,high})
  }
  return {sorted,boxes}
}

export const jobs={
  ground(parts){
    const geom=lay(parts),bvh=new MeshBVH(geom)
    const {roots,index}=MeshBVH.serialize(bvh,{cloneBuffers:false})
    const corners=geom.attributes.position.array
    return [{corners,index,roots},[corners.buffer,index.buffer,...roots]]
  },
  crown(tree){
    const out=crown(tree)
    return [out,[out.sorted.buffer]]
  }
}

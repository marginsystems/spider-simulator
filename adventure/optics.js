import * as T from 'three'
import {ORIGIN} from './world.js'
import {puddles} from './street/remix.config.js'

// Color and depth must agree on the sample count. Never supersize both
// HDR targets on phones. Filter the full-size composite there instead.
export function smoothing(look,color,depth){
 const common=n=>color.includes(n)&&depth.includes(n)
 if(common(look.samples))return {samples:look.samples,scale:1,fxaa:false}
 if(look.phone)return {samples:common(2)?2:0,scale:1,fxaa:true}
 return {samples:0,scale:2,fxaa:false}
}

// Reflect the rolled camera about the street. The water shader flips Y on read.
export function reflectCamera(camera,mirror,dir,height=0){
 mirror.copy(camera);mirror.position.y=2*height-camera.position.y
 camera.getWorldDirection(dir);dir.y*=-1
 mirror.up.setFromMatrixColumn(camera.matrixWorld,1)
 mirror.up.x*=-1;mirror.up.z*=-1
 mirror.lookAt(dir.add(mirror.position))
}

// Only the water needs a second viewpoint. It draws the same world into
// a texture, using the dimensions of the main lens, never resizing the canvas.
export function waterView(lens,scene,camera,phone){
  const {renderer}=lens,gl=renderer.getContext()
  const counts=format=>gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)
  const {samples,scale}=smoothing({samples:4,phone},counts(gl.RGBA16F),counts(gl.DEPTH_COMPONENT24))
  const mirror=camera.clone(),dir=new T.Vector3()
  const reflection=new T.WebGLRenderTarget(1,1,{samples,type:T.HalfFloatType})
  reflection.resolveDepthBuffer=false
  function fit(){
    const [w,h]=lens.size()
    reflection.setSize(w*scale,h*scale)
  }
  // The road shader only samples its mirror in the wet patches. Include
  // the maximum displacement of the noisy shoreline on both axes.
  const patches=puddles.map(([x,z,w,h])=>new T.Box3(
    new T.Vector3(x-1.21*w,-.001,z-1.21*h).add(ORIGIN),
    new T.Vector3(x+1.21*w,.001,z+1.21*h).add(ORIGIN)))
  const frustum=new T.Frustum(),matrix=new T.Matrix4()
  function reflect(hidden,surfaces,road){
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const nearby=surfaces.some(o=>o.visible&&frustum.intersectsObject(o))
    if(!nearby&&(!road||!patches.some(b=>frustum.intersectsBox(b))))return
    if(nearby)reflection.scissorTest=false
    reflectCamera(camera,mirror,dir,ORIGIN.y)
    const shown=hidden.filter(o=>o.visible)
    const old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate
    for(const o of shown)o.visible=false
    try {
      renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(reflection)
      renderer.render(scene,mirror)
    } finally {
      renderer.setRenderTarget(old)
      renderer.shadowMap.autoUpdate=auto
      for(const o of shown)o.visible=true
    }
  }
  return {reflection,reflect,fit,dispose:()=>reflection.dispose()}
}

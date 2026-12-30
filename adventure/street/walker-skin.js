import * as T from 'three'

// Each garment uses only a subset of the 65 joints. Even the hands use
// just 39. Supply those mesh-local matrices directly to both shader passes.
// The same animated walker can appear twice across the street's wrap seam.
const prepared=new WeakMap()

function animateMaterial(material,palette){
  const count=palette.length/16
  const key=material.customProgramCacheKey()
  const previous=material.onBeforeCompile
  material.customProgramCacheKey=()=>key+'|walker-'+count
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer)
    shader.uniforms.walkPose={value:palette}
    shader.vertexShader=`
      attribute vec4 walkJoints, walkWeights;
      uniform mat4 walkPose[${count}];
    `+shader.vertexShader.replace('void main() {',`
      void main() {
        ivec4 j=ivec4(walkJoints);
        mat4 pose=walkPose[j.x]*walkWeights.x + walkPose[j.y]*walkWeights.y
                 +walkPose[j.z]*walkWeights.z + walkPose[j.w]*walkWeights.w;
    `).replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      objectNormal=mat3(pose)*objectNormal;
      #ifdef USE_TANGENT
        objectTangent=mat3(pose)*objectTangent;
      #endif
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed=(pose*vec4(transformed,1.)).xyz;
    `)
  }
}

function prepare(part){
  const joints=[],slots=new Map()
  const source=part.geometry,{skinIndex,skinWeight}=source.attributes
  const ids=new Uint8Array(4*skinIndex.count)
  for(let i=0;i<skinIndex.count;i++)for(let k=0;k<4;k++){
    if(!skinWeight.getComponent(i,k))continue
    const bone=skinIndex.getComponent(i,k)
    if(!slots.has(bone))slots.set(bone,joints.push(bone)-1)
    ids[i*4+k]=slots.get(bone)
  }
  const geometry=new T.BufferGeometry(),material=part.material.clone()
  geometry.setIndex(source.index)
  for(const [key,attr] of Object.entries(source.attributes)){
    if(key!=='skinWeight'&&key!=='skinIndex')geometry.setAttribute(key,attr)
  }
  if(joints.length===1)return {geometry,material,joints}
  geometry.boundingSphere=part.boundingSphere.clone()
  geometry.setAttribute('walkJoints',new T.BufferAttribute(ids,4))
  geometry.setAttribute('walkWeights',skinWeight)
  // Room for 16 joints or for 39, so that all garments share two programs. Each
  // number of its own would be one more for the graphics card to build.
  const palette=new Float32Array(16*(joints.length>16?Math.max(39,joints.length):16))
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  animateMaterial(material,palette)
  animateMaterial(depth,palette)
  return {geometry,material,depth,joints,palette}
}

export function walkerSkin(part){
  if(!prepared.has(part.material))prepared.set(part.material,prepare(part))
  const {geometry,material,depth,joints,palette}=prepared.get(part.material)
  const mesh=new T.Mesh(geometry,material),matrix=new T.Matrix4()
  mesh.name=part.name+' posed'
  mesh.userData.pedestrian=true
  mesh.castShadow=mesh.receiveShadow=true
  if(depth)mesh.customDepthMaterial=depth
  mesh.matrixAutoUpdate=false
  part.visible=false
  part.parent.add(mesh)
  const {bones,boneInverses}=part.skeleton
  return ()=>{
    mesh.matrix.copy(part.matrix)
    mesh.matrixWorldNeedsUpdate=true
    for(let i=0;i<joints.length;i++){
      const j=joints[i]
      matrix.multiplyMatrices(part.bindMatrixInverse,bones[j].matrixWorld)
        .multiply(boneInverses[j]).multiply(part.bindMatrix)
      if(palette)matrix.toArray(palette,i*16)
      else mesh.matrix.multiply(matrix) // hair and eyes follow a single bone
    }
  }
}

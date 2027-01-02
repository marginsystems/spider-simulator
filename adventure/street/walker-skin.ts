import * as T from 'three'
import type {Skinned} from './skin.ts'

type PreparedSkin = {
  geometry: T.BufferGeometry
  material: T.MeshStandardMaterial
  depth?: T.MeshDepthMaterial
  joints: number[]
  palette?: Float32Array
}

const prepared = new WeakMap<T.Material, PreparedSkin>()

function animateMaterial(material: T.Material, palette: Float32Array) {
  const count = palette.length / 16
  const key = material.customProgramCacheKey()
  const previous = material.onBeforeCompile
  material.customProgramCacheKey = () => key + '|walker-' + count
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer)
    shader.uniforms.walkPose = {value: palette}
    shader.vertexShader =
      `
      attribute vec4 walkJoints, walkWeights;
      uniform mat4 walkPose[${count}];
    ` +
      shader.vertexShader
        .replace(
          'void main() {',
          `
      void main() {
        ivec4 j=ivec4(walkJoints);
        mat4 pose=walkPose[j.x]*walkWeights.x + walkPose[j.y]*walkWeights.y
                 +walkPose[j.z]*walkWeights.z + walkPose[j.w]*walkWeights.w;
    `,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `
      #include <beginnormal_vertex>
      objectNormal=mat3(pose)*objectNormal;
      #ifdef USE_TANGENT
        objectTangent=mat3(pose)*objectTangent;
      #endif
    `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      transformed=(pose*vec4(transformed,1.)).xyz;
    `,
        )
  }
}

function prepare(part: Skinned, material = part.material.clone()): PreparedSkin {
  const joints: number[] = [],
    slots = new Map<number, number>()
  const source = part.geometry,
    {skinIndex, skinWeight} = source.attributes
  const ids = new Uint8Array(4 * skinIndex.count)
  for (let i = 0; i < skinIndex.count; i++)
    for (let k = 0; k < 4; k++) {
      if (!skinWeight.getComponent(i, k)) continue
      const bone = skinIndex.getComponent(i, k)
      if (!slots.has(bone)) slots.set(bone, joints.push(bone) - 1)
      ids[i * 4 + k] = slots.get(bone)!
    }
  const geometry = new T.BufferGeometry()
  geometry.setIndex(source.index)
  for (const [key, attr] of Object.entries(source.attributes)) {
    if (key !== 'skinWeight' && key !== 'skinIndex') geometry.setAttribute(key, attr)
  }
  if (joints.length === 1) return {geometry, material, joints}
  geometry.boundingSphere = part.boundingSphere.clone()
  geometry.setAttribute('walkJoints', new T.BufferAttribute(ids, 4))
  geometry.setAttribute('walkWeights', skinWeight)
  const palette = new Float32Array(16 * (joints.length > 16 ? Math.max(39, joints.length) : 16))
  const depth = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking})
  animateMaterial(material, palette)
  animateMaterial(depth, palette)
  return {geometry, material, depth, joints, palette}
}

function wear(part: Skinned, {geometry, material, depth, joints, palette}: PreparedSkin) {
  const mesh = new T.Mesh(geometry, material),
    matrix = new T.Matrix4()
  mesh.name = part.name + ' posed'
  mesh.userData.pedestrian = part.userData.pedestrian
  mesh.castShadow = mesh.receiveShadow = true
  if (depth) mesh.customDepthMaterial = depth
  mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false
  part.visible = false
  part.parent!.add(mesh)
  const {bones, boneInverses} = part.skeleton
  for (const bone of bones) bone.visible = false
  return () => {
    mesh.matrix.copy(part.matrix)
    for (let i = 0; i < joints.length; i++) {
      const j = joints[i]
      matrix
        .multiplyMatrices(part.bindMatrixInverse, bones[j].matrixWorld)
        .multiply(boneInverses[j])
        .multiply(part.bindMatrix)
      if (palette) matrix.toArray(palette, i * 16)
      else mesh.matrix.multiply(matrix)
    }
    mesh.matrixWorld.multiplyMatrices(mesh.parent!.matrixWorld, mesh.matrix)
  }
}

export function walkerSkin(part: Skinned) {
  if (!prepared.has(part.material)) prepared.set(part.material, prepare(part))
  return wear(part, prepared.get(part.material)!)
}

export function ownSkin(part: Skinned) {
  const skin = prepare(part, part.material)
  return {
    pose: wear(part, skin),
    dispose() {
      skin.geometry.dispose()
      skin.material.dispose()
      skin.depth?.dispose()
    },
  }
}

import * as T from 'three'

type Marks = {userData: {road?: boolean; pedestrian?: boolean}}
export type Bare = T.Object3D & Marks & {isMesh?: undefined; isSkinnedMesh?: undefined; material?: undefined}
export type Solid = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> &
  Marks & {isSkinnedMesh?: undefined; skeleton?: undefined}
export type Skinned = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial> & Marks
export type Part = Bare | Solid | Skinned
type Attribute = T.BufferAttribute | T.InterleavedBufferAttribute
type SkinAttributes = Record<'position' | 'normal' | 'skinWeight' | 'skinIndex', Attribute> & {tangent?: Attribute}

export function deform(part: Skinned) {
  const {geometry: source, skeleton} = part,
    g = new T.BufferGeometry()
  const {position, normal, skinWeight, skinIndex, tangent} = source.attributes as SkinAttributes
  const attr = () => new T.BufferAttribute(new Float32Array(3 * position.count), 3).setUsage(T.DynamicDrawUsage)
  const point = attr(),
    direction = attr()
  const frame = tangent && new T.BufferAttribute(new Float32Array(4 * position.count), 4).setUsage(T.DynamicDrawUsage)
  const rest = new Float32Array(point.array.length),
    axes = new Float32Array(rest.length)
  const joints = new Uint16Array(4 * position.count),
    weights = new Float32Array(joints.length)
  const v = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).toArray(rest, i * 3)
    v.fromBufferAttribute(normal, i).toArray(axes, i * 3)
    for (let j = 0; j < 4; j++) {
      joints[i * 4 + j] = skinIndex.getComponent(i, j)
      weights[i * 4 + j] = skinWeight.getComponent(i, j)
    }
  }
  g.setIndex(source.index)
  for (const [k, a] of Object.entries(source.attributes))
    if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(k)) g.setAttribute(k, a)
  g.setAttribute('position', point)
  g.setAttribute('normal', direction)
  if (frame) g.setAttribute('tangent', frame)
  const drawn = new T.Mesh(g, part.material)
  drawn.name = part.name + ' posed'
  drawn.castShadow = drawn.receiveShadow = true
  drawn.userData.pedestrian = part.userData.pedestrian
  drawn.frustumCulled = part.frustumCulled
  if (part.boundingSphere) g.boundingSphere = part.boundingSphere.clone()
  part.visible = false
  part.parent!.add(drawn)
  drawn.matrixAutoUpdate = drawn.matrixWorldAutoUpdate = false
  const palette = skeleton.bones.map(() => new T.Matrix4())
  function apply() {
    drawn.matrix.copy(part.matrix)
    drawn.matrixWorld.multiplyMatrices(drawn.parent!.matrixWorld, drawn.matrix)
    for (let j = 0; j < palette.length; j++) {
      palette[j]
        .multiplyMatrices(part.bindMatrixInverse, skeleton.bones[j].matrixWorld)
        .multiply(skeleton.boneInverses[j])
        .multiply(part.bindMatrix)
    }
    for (let i = 0, k = 0; i < rest.length; i += 3, k += 4) {
      const x = rest[i],
        y = rest[i + 1],
        z = rest[i + 2],
        nx = axes[i],
        ny = axes[i + 1],
        nz = axes[i + 2]
      if (frame) v.fromBufferAttribute(tangent!, i / 3)
      let a = 0,
        b = 0,
        c = 0,
        d = 0,
        e = 0,
        f = 0,
        tx = 0,
        ty = 0,
        tz = 0
      for (let j = k; j < k + 4; j++) {
        const w = weights[j]
        if (!w) continue
        const m = palette[joints[j]].elements
        a += w * (m[0] * x + m[4] * y + m[8] * z + m[12])
        b += w * (m[1] * x + m[5] * y + m[9] * z + m[13])
        c += w * (m[2] * x + m[6] * y + m[10] * z + m[14])
        d += w * (m[0] * nx + m[4] * ny + m[8] * nz)
        e += w * (m[1] * nx + m[5] * ny + m[9] * nz)
        f += w * (m[2] * nx + m[6] * ny + m[10] * nz)
        if (frame) {
          tx += w * (m[0] * v.x + m[4] * v.y + m[8] * v.z)
          ty += w * (m[1] * v.x + m[5] * v.y + m[9] * v.z)
          tz += w * (m[2] * v.x + m[6] * v.y + m[10] * v.z)
        }
      }
      point.setXYZ(i / 3, a, b, c)
      direction.setXYZ(i / 3, d, e, f)
      if (frame) frame.setXYZW(i / 3, tx, ty, tz, tangent!.getW(i / 3))
    }
    point.needsUpdate = direction.needsUpdate = true
    if (frame) frame.needsUpdate = true
  }
  apply.mesh = drawn
  return apply
}

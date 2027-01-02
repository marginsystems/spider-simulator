import type * as T from 'three'

type Marks = {userData: {road?: boolean; pedestrian?: boolean}}
export type Bare = T.Object3D & Marks & {isMesh?: undefined; isSkinnedMesh?: undefined; material?: undefined}
export type Solid = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> &
  Marks & {isSkinnedMesh?: undefined; skeleton?: undefined}
export type Skinned = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial> & Marks
export type Part = Bare | Solid | Skinned

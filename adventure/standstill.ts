import type {Object3D} from 'three'

export function standStill(root: Object3D) {
  root.updateMatrixWorld(true)
  root.traverse(o => {
    if (!o.matrixAutoUpdate) o.matrixWorldAutoUpdate = false
  })
}

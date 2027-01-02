import assert from 'node:assert/strict'
import * as T from 'three'
import type {Solid} from '../adventure/street/skin.ts'

type Patched = {vertexShader: string; fragmentShader: string; uniforms: {walkPose?: T.IUniform<Float32Array>}}

const corner = new T.Vector3(),
  joint = new T.Matrix4()

function read(material: T.Material, source: {vertexShader: string; fragmentShader: string}) {
  const shader: Patched = {vertexShader: source.vertexShader, fragmentShader: source.fragmentShader, uniforms: {}}
  ;(material.onBeforeCompile as (shader: Patched) => void)(shader)
  assert.match(shader.vertexShader, /mat4 pose=/)
  assert.match(shader.vertexShader, /transformed=\(pose\*vec4\(transformed,1\.\)\)\.xyz/)
  return shader.uniforms.walkPose!.value
}

export function bend({geometry, material, customDepthMaterial}: Solid) {
  const {position, walkJoints, walkWeights} = geometry.attributes,
    palette = read(material, T.ShaderLib.standard)
  assert.equal(palette, read(customDepthMaterial!, T.ShaderLib.depth))
  assert.ok(palette.length <= 39 * 16)
  return (i: number, out: T.Vector3) => {
    out.set(0, 0, 0)
    for (let k = 0; k < 4; k++) {
      joint.fromArray(palette, walkJoints.getComponent(i, k) * 16)
      out.addScaledVector(corner.fromBufferAttribute(position, i).applyMatrix4(joint), walkWeights.getComponent(i, k))
    }
    return out
  }
}

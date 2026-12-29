// Ambient occlusion at street level. The moving sun shadow is separate.
// A toe leaves a tight dark mark that widens and fades as the foot lifts.
import * as T from 'three'

export function contactPatches(scene, count) {
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `varying vec2 offset; varying float opacity;
      void main() {
        offset = uv * 2. - 1.;
        opacity = instanceColor.r;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `varying vec2 offset; varying float opacity;
      void main() {
        float r = dot(offset, offset);
        float occlusion = (.65 * exp(-5. * r) + .35 * exp(-18. * r)) * (1. - smoothstep(.55, 1., r));
        gl_FragColor = vec4(0., 0., 0., opacity * occlusion);
      }`
  })
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material, count)
  const transform = new T.Matrix4(), color = new T.Color()
  mesh.name = 'Street contacts'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.setColorAt(0, color)
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  function add(at, height, radius, opacity, range, groundY = 0) {
    const lift = Math.max(0, height)
    const strength = opacity * Math.exp(-lift / range)
    if (strength < .005) return
    const r = radius + lift * .7
    transform.makeScale(r, 1, r).setPosition(at.x, groundY + .00001, at.z)
    mesh.setMatrixAt(mesh.count, transform)
    mesh.setColorAt(mesh.count++, color.setRGB(strength, 0, 0))
  }
  function finish() {
    mesh.visible = mesh.count > 0
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
  }
  function dispose() {
    mesh.removeFromParent()
    mesh.geometry.dispose()
    material.dispose()
    mesh.dispose()
  }
  return {mesh, add, finish, dispose}
}

export function createSpiderContact(scene) {
  const patches = contactPatches(scene, 10), {mesh, add} = patches, at = new T.Vector3()
  const local = new T.Matrix4()
  function update(spider, visible = true, groundY = 0) {
    mesh.count = 0
    if (!visible || !spider.root.visible) { mesh.visible = false; return }
    const mm = spider.root.scale.x
    // Use the final bone matrices, including wave, take-off and landing poses.
    // Patches and groundY are local to the group that owns the street.
    scene.updateWorldMatrix(true, false)
    local.copy(scene.matrixWorld).invert()
    spider.body.updateWorldMatrix(true, false)
    for (const joint of [spider.head, spider.tail]) {
      joint.updateWorldMatrix(false, false)
      at.set(0, .35, joint === spider.head ? 3.6 : -5.6).applyMatrix4(joint.matrixWorld).applyMatrix4(local)
      add(at, at.y - groundY - 3.7 * mm, 10.5 * mm, .89, 8 * mm, groundY)
    }
    for (const leg of spider.legs) {
      at.set(0, leg.bone[2], 0).applyMatrix4(leg.bones[2].matrix).applyMatrix4(spider.body.matrixWorld).applyMatrix4(local)
      add(at, at.y - groundY, 2.3 * mm, .98, .85 * mm, groundY)
    }
    patches.finish()
  }
  return {mesh, update, dispose: patches.dispose,
    get visible() { return mesh.visible },
    set visible(value) { mesh.visible = value }}
}

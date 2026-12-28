// Telescoping sleeves run along +Y of the existing leg bones. The pin
// through each knee is parallel to the bend axis (+X of the tibia).
import * as T from 'three'
import {alloy} from './alloy.js'

const {PI, cos, sin} = Math, {clamp, smootherstep: ease} = T.MathUtils
const gold = 0xffc06a, dark = 0x181427, steel = 0x635981, iris = 0x7055b9, rim = 0xb4a4dc
const violet = 0xc2afff
// Rings of a turned part, interrupted by four fluted channels. The profile
// runs along one unit of bone, with a separate scale for its radius.
function turned(pin) {
  const positions = [], colors = [], uv = [], glow = [], indices = [], tint = new T.Color()
  function strip(profile, half = PI, angle = 0) {
    const steps = half === PI ? 32 : 4
    for (const [j, [y, radius, color, light = 0, width = 1]] of profile.entries()) {
      tint.setHex(color)
      for (let i = 0; i <= steps; i++) {
        const u = i / steps, a = angle + (2 * u - 1) * half * width
        const rib = pin ? 0 : .038 * cos(4 * a)
        const r = radius * (1 + rib)
        const p = positions.length / 3
        positions.push(r * sin(a), y, r * cos(a))
        uv.push(a * .074, y * .36)
        colors.push(tint.r, tint.g, tint.b)
        glow.push(light)
        if (i && j) indices.push(p - steps - 2, p - steps - 1, p, p - steps - 2, p, p - 1)
      }
    }
  }
  if (pin) {
    // Recessed luminous centres, retaining rings and a smoked bearing.
    const cap = [[0, 1, dark], [.63, .98, dark], [.78, .93, steel], [.82, .92, gold],
      [.93, .88, gold], [1, .8, rim], [1, .68, steel], [.94, .61, dark],
      [.96, .44, dark], [1, .39, violet, .85], [1.04, .22, violet, 1], [1.04, .001, violet, 1]]
    strip([...cap.slice(1).reverse().map(([y, ...rest]) => [-y, ...rest]), ...cap])
  } else {
    strip([[.085, .53, dark], [.115, .88, dark], [.14, .92, gold], [.18, .96, gold],
      [.192, .94, dark], [.216, .93, dark], [.225, 1, steel], [.27, 1.02, rim],
      [.31, 1, iris], [.54, .92, iris], [.68, .85, steel], [.708, .83, dark],
      [.716, .78, dark], [.73, .78, gold], [.755, .78, gold], [.764, .7, dark],
      [.78, .66, dark], [.88, .66, steel], [.9, .69, gold], [.935, .69, gold], [.96, .49, dark]])
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2
      strip([[.29, 1.03, steel, 0, .5], [.34, 1.021, dark, .1], [.59, .936, dark, .1],
        [.68, .87, dark, 0, .4]], .36, a)
      strip([[.313, 1.05, violet, .6, .2], [.353, 1.044, violet, .96],
        [.57, .97, violet, .88], [.656, .904, iris, .38, .18]], .17, a)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('power', new T.Float32BufferAttribute(glow, 1))
  g.setIndex(indices)
  if (pin) g.rotateZ(PI / 2)
  g.computeVertexNormals()
  return g
}

export function createLegs(scene, layer = 0) {
  const root = new T.Group(), energy = {value: 0}
  root.name = 'Bionic legs'; root.visible = false
  const metal = alloy({metalness: .6, roughness: .54})
  const before = metal.onBeforeCompile
  metal.customProgramCacheKey = () => 'bionic-legs'
  metal.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    shader.uniforms.energy = energy
    shader.vertexShader = 'attribute float power; varying float vPower;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPower = power;')
    shader.fragmentShader = 'uniform float energy; varying float vPower;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(.65, .36, 1.95) * energy * (vPower + .055 * diffuseColor.b);`)
  }
  function batch(pin, count) {
    const mesh = new T.InstancedMesh(turned(pin), metal, count)
    mesh.layers.set(layer)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false // world-space instances follow the spider's visibility
    root.add(mesh)
    return mesh
  }
  const sleeves = batch(false, 24), pins = batch(true, 16), m = new T.Matrix4(), size = new T.Vector3()
  scene.add(root)
  let progress = 0, seconds = 0
  function update(dt, spider, armed, visible) {
    progress = clamp(progress + dt * (armed ? 1 / 1.12 : -1 / .38), 0, 1)
    root.visible = visible && progress > 0
    if (!root.visible) return
    seconds += dt
    energy.value = .76 + .14 * cos(4 * seconds) + .8 * sin(progress * PI)
    sleeves.count = pins.count = 0
    for (const {row, side, bones, parts} of spider.legs) {
      // One paired wave from the waist to the toes. A short turn locks each
      // sleeve around the live joint while the next pin is opening.
      for (let j = 0; j < 3; j++) {
        const start = row * .107 + j * .151, k = ease(progress, start, start + .37)
        if (k < .001) continue
        const {r0, len} = parts[j], at = bones[j].matrixWorld
        const unfold = ease(k, 0, .65), swell = sin(PI * k)
        const r = (r0 * 1.16 + (j === 2 ? .19 : .31)) * (unfold + .052 * swell)
        m.makeRotationY(side * (.94 * (1 - k) - .04 * swell))
        m.scale(size.set(r, len * (.16 + .84 * k) * (j === 2 ? .72 : 1), r))
        sleeves.setMatrixAt(sleeves.count++, m.premultiply(at))
        if (j) {
          m.makeScale(r * 1.21, r * 1.07, r * 1.07)
          pins.setMatrixAt(pins.count++, m.premultiply(at))
        }
      }
    }
    sleeves.instanceMatrix.needsUpdate = pins.instanceMatrix.needsUpdate = true
  }
  function dispose() {
    root.removeFromParent()
    for (const mesh of [sleeves, pins]) { mesh.dispose(); mesh.geometry.dispose() }
    metal.dispose()
  }
  return {update, dispose}
}

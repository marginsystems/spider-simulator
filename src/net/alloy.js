// A brushed, cross-woven surface. The uninterrupted weave is common to all
// the armour. Each piece supplies its own UVs, enamel colour and bevels.
import * as T from 'three'
import {lit} from '../light.js'

let maps, users = 0
function weave() {
  const size = 1024, bytes = size * size * 4
  const base = new Uint8Array(bytes), normal = new Uint8Array(bytes), rough = new Uint8Array(bytes)
  const arc = Array.from({length: 32}, (_, i) => Math.cos((i + .5) * Math.PI / 32))
  let seed = 771
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    // Two diagonal sets of strands, alternately passing over and under.
    const u = x + y, v = x - y, over = (u ^ v) & 32
    const slope = arc[(over ? u : v) & 31]
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const grain = (seed >>> 24) / 255 - .5
    const valley = slope * slope
    const value = 250 - valley * 24 - (over ? 0 : 8) + grain * 9
    base[i] = base[i + 1] = base[i + 2] = value
    normal[i] = 128 - slope * 13 + grain * 10
    normal[i + 1] = 128 + slope * (over ? -13 : 13)
    normal[i + 2] = 254
    rough[i + 1] = 142 + valley * 69 + grain * 41 + (over ? 0 : 20)
    base[i + 3] = normal[i + 3] = rough[i + 3] = 255
  }
  function texture(data) {
    const t = new T.DataTexture(data, size, size)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.generateMipmaps = true
    t.magFilter = T.LinearFilter
    t.minFilter = T.LinearMipmapLinearFilter
    t.anisotropy = 16
    t.needsUpdate = true
    return t
  }
  const map = texture(base)
  map.colorSpace = T.SRGBColorSpace
  return {map, normalMap: texture(normal), roughnessMap: texture(rough)}
}

export function alloy(options) {
  maps ??= weave()
  users++
  const metal = lit(new T.MeshStandardMaterial({...maps, vertexColors: true, metalness: .52, roughness: .59, ...options}))
  const release = () => {
    metal.removeEventListener('dispose', release)
    if (--users === 0) {
      for (const t of Object.values(maps)) t.dispose()
      maps = null
    }
  }
  metal.addEventListener('dispose', release)
  return metal
}

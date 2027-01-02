import * as T from 'three'
import {wet} from './road.ts'
import type {Part} from './skin.ts'
export type ShadowMaker = (w: number, h: number, opacity?: number) => T.Object3D

export const NEARBY = 0.6
const STEP = 0.1,
  NARROW = 0.3

export function spare(scene: T.Object3D, whole: T.InstancedMesh) {
  const all = whole.count,
    places = whole.instanceMatrix.array,
    few = new T.InstancedMesh(whole.geometry, whole.material, all),
    centre = new T.Vector3(Infinity, 0, 0),
    at = new T.Vector3()
  let known = false,
    kept = 0
  few.instanceMatrix.setUsage(T.DynamicDrawUsage)
  few.castShadow = true
  few.frustumCulled = false
  few.matrixAutoUpdate = false
  few.count = 0
  few.onBeforeRender = () => {
    few.count = 0
  }
  const narrow = (eye: T.Camera) => known && (eye as T.OrthographicCamera).right < NARROW
  whole.onBeforeShadow = (renderer, object, camera, eye) => {
    whole.count = narrow(eye) ? 0 : all
  }
  whole.onAfterShadow = () => {
    whole.count = all
  }
  few.onBeforeShadow = (renderer, object, camera, eye) => {
    few.count = narrow(eye) ? kept : 0
  }
  few.onAfterShadow = () => {
    few.count = 0
  }
  scene.add(few)
  return (p: T.Vector3Like) => {
    if (known && Math.hypot(p.x - centre.x, p.z - centre.z) < STEP) return
    centre.set(p.x, 0, p.z)
    known = true
    kept = 0
    for (let i = 0; i < all; i++) {
      at.set(places[i * 16 + 12], 0, places[i * 16 + 14])
      if (at.distanceTo(centre) > NEARBY) continue
      for (let k = 0; k < 16; k++) few.instanceMatrix.array[kept * 16 + k] = places[i * 16 + k]
      kept++
    }
    if (!kept) return
    few.instanceMatrix.clearUpdateRanges()
    few.instanceMatrix.addUpdateRange(0, kept * 16)
    few.instanceMatrix.needsUpdate = true
  }
}

export function dress(scene: T.Object3D, assets: T.Object3D[], shadow: ShadowMaker) {
  const [chips, can, bag, lamp] = assets
  const followers: ((p: T.Vector3Like) => void)[] = []
  let seed = 191
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function put(template: T.Object3D, x: number, z: number, height: number, angle = 0, tilt = 0) {
    const obj = template.clone()
    obj.rotation.set(tilt, angle, 0, 'YXZ')
    const box = new T.Box3().setFromObject(obj, true)
    const scale = height / (box.max.y - box.min.y)
    obj.scale.multiplyScalar(scale)
    obj.position.set(
      x - ((box.min.x + box.max.x) * scale) / 2,
      -box.min.y * scale,
      z - ((box.min.z + box.max.z) * scale) / 2,
    )
    obj.traverse((m: Part) => {
      if (m.isMesh) {
        m.castShadow = true
        m.receiveShadow = true
      }
    })
    scene.add(obj)
    obj.updateMatrixWorld(true)
    obj.traverse(o => {
      o.matrixAutoUpdate = false
    })
    const sh = shadow((box.max.x - box.min.x) * scale * 1.48, (box.max.z - box.min.z) * scale * 1.48, 0.83)
    sh.position.set(x, 0.0007, z)
    sh.updateMatrix()
    sh.matrixAutoUpdate = false
    return obj
  }
  put(can, -0.83, -0.24, 0.082, -0.87, Math.PI / 2)
  put(can, 1.16, -3.1, 0.097, 0.44, Math.PI / 2)
  for (const side of [-1, 1]) {
    put(lamp, side * 1.94, -7.48, 4.9, side * 1.57)
    for (let i = 0; i < 3; i++)
      put(bag, side * (0.84 + 0.38 * i), -7.33 + random() * 0.33, 0.36 + random() * 0.26, random() * 6)
  }
  const stones = new T.IcosahedronGeometry(1, 0)
  const grit = new T.InstancedMesh(stones, new T.MeshStandardMaterial({roughness: 0.88}), 3200)
  const m = new T.Object3D()
  for (let i = 0; i < 3200; i++) {
    const x = (random() - 0.5) * 3.4,
      z = 0.4 - random() * 7.45
    let r = 0.00055 + random() ** 4 * 0.0029
    if (wet(x, z) || (Math.abs(x) < 0.65 && z > -0.4)) r *= 0.09
    m.scale.set(r, r * 0.61, r * 1.24)
    m.rotation.set(random(), random() * 6, 0)
    m.position.set(x, -0.00015, z)
    m.updateMatrix()
    grit.setMatrixAt(i, m.matrix)
    grit.setColorAt(i, new T.Color().setHSL(0.064 + random() * 0.05, 0.06 + random() * 0.21, 0.055 + random() * 0.18))
  }
  grit.castShadow = grit.receiveShadow = true
  grit.matrixAutoUpdate = false
  scene.add(grit)
  followers.push(spare(scene, grit))
  chips.updateMatrixWorld(true)
  chips.traverse((o: Part) => {
    if (!o.isMesh) return
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld)
    geo.center()
    geo.computeBoundingBox()
    const sz = geo.boundingBox!.getSize(new T.Vector3()),
      sc = 0.043 / Math.max(sz.x, sz.z)
    geo.scale(sc, sc, sc)
    const litter = new T.InstancedMesh(geo, o.material, 13)
    for (let j = 0; j < 13; j++) {
      let x = (random() - 0.5) * 2.55
      const z = random() * -6.78
      if (Math.abs(x) < 0.68 && z > -2.1) x = (x < 0 ? -1 : 1) * (0.7 + Math.abs(x))
      if (wet(x, z) || Math.abs(x) < 0.09) x *= 1.72
      const factor = 0.35 + random() * 0.84
      m.position.set(x, sz.y * sc * factor * 0.5, z)
      m.rotation.set(0, random() * 6.28, 0)
      m.scale.setScalar(factor)
      m.updateMatrix()
      litter.setMatrixAt(j, m.matrix)
    }
    litter.castShadow = litter.receiveShadow = true
    litter.matrixAutoUpdate = false
    scene.add(litter)
    followers.push(spare(scene, litter))
  })
  return (p: T.Vector3Like) => {
    for (const follow of followers) follow(p)
  }
}
type Drop = {x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number}

export function waterFX(scene: T.Object3D) {
  const drops = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardMaterial({color: 0xc6e1e8, metalness: 0.45, roughness: 0.09, transparent: true, opacity: 0.79}),
    220,
  )
  drops.frustumCulled = false
  drops.matrixAutoUpdate = false
  drops.count = 0
  scene.add(drops)
  const particles: Drop[] = [],
    obj = new T.Object3D()
  return {
    burst(x: number, z: number, large: boolean, sign = 1, width = 0.045, roll = false) {
      for (let i = 0; i < (large ? (roll ? 24 : 38) : 15); i++) {
        const a = Math.random() * Math.PI * 2,
          k = large ? 1.9 : 1,
          v = (0.05 + Math.random() * 0.22) * k
        const side = i % 2 ? 1 : -1
        const px = large ? x + (Math.random() - 0.5) * (roll ? 0.092 : 0.044) : x
        const pz = large ? z + side * width * (0.88 + 0.21 * Math.random()) : z
        if (large && !wet(px, pz)) continue
        particles.push({
          x: px,
          z: pz,
          y: 0.002,
          vx: v * Math.cos(a) + (large ? 0.09 * sign : 0),
          vz: large ? side * v : v * Math.sin(a),
          vy: (0.2 + Math.random() * 0.55) * k,
          r: (0.0005 + 0.0013 * Math.random()) * k,
        })
      }
    },
    tick(dt: number) {
      if (!particles.length) {
        drops.count = 0
        return
      }
      drops.count = 0
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]
        p.vy -= 5.2 * dt
        p.y += p.vy * dt
        p.x += p.vx * dt
        p.z += p.vz * dt
        if (p.y < 0 || drops.count >= 220) {
          particles.splice(i, 1)
          continue
        }
        obj.position.set(p.x, p.y, p.z)
        obj.scale.set(p.r, p.r * (1 + Math.abs(p.vy)), p.r)
        obj.updateMatrix()
        drops.setMatrixAt(drops.count++, obj.matrix)
      }
      if (drops.count > 0) drops.instanceMatrix.needsUpdate = true
    },
  }
}

import * as T from 'three'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {prepare, groundedWalk} from './walk.ts'
import {fit, tuck, poseShoes, soleShadow} from './shoes.ts'
import {walkerSkin} from './walker-skin.ts'
import soles from './soles.json' with {type: 'json'}
import {wet} from './road.ts'

import {itinerary, travel, pathZ, streetLength} from './traffic.ts'
import {footfalls, sampleWalker} from './footfalls.ts'
import {crowd as people, colors} from './remix.config.ts'
import type {Rest} from '../picture.ts'
import type {Place} from '../raiders.ts'
import type {ShadowMaker} from './dressing.ts'
import type {Footprint, WalkerSample, WalkerShape} from './footfalls.ts'
import type {Part, Skinned} from './skin.ts'

const {wardrobe} = people

export interface FootEffects {
  step?(dx: number, dz: number): void
  splash(x: number, z: number, big: boolean, sign: number, width: number, roll?: boolean): void
}

interface WalkerCopy {
  model: T.Object3D
  settle(): void
  mixer: T.AnimationMixer
  surfaces: (() => void)[]
  contacts: ReturnType<typeof soleShadow>[]
  head: T.Object3D
  pose?: T.Quaternion
}

interface WarnedFoot extends Footprint {
  warning: T.Mesh<T.RingGeometry, T.MeshBasicMaterial>
  glow: number
  wasDown?: boolean
  rolled?: boolean
}

interface Walker extends WalkerShape, WalkerSample {
  source: T.Object3D
  copies: WalkerCopy[]
  walk: T.AnimationClip
  glance: number
  feet: WarnedFoot[]
}

export function shadows(scene: T.Object3D): ShadowMaker {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!,
    grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [p, a] of [
    [0, 1],
    [0.38, 0.82],
    [0.78, 0.19],
    [1, 0],
  ])
    grad.addColorStop(p, 'rgba(0,0,0,' + a + ')')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const map = new T.CanvasTexture(c),
    geo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  return (w, h, opacity = 0.75) => {
    const o = new T.Mesh(geo, new T.MeshBasicMaterial({transparent: true, opacity, map, depthWrite: false}))
    o.scale.set(w, 1, h)
    o.position.y = 0.0006
    scene.add(o)
    return o
  }
}

export async function crowd(
  scene: T.Object3D,
  cast: T.Object3D,
  bytes: ArrayBuffer,
  shadow: ShadowMaker | null,
  fx: FootEffects,
  scans: T.Object3D,
  rest: Rest = () => {},
) {
  const templates = ['man', 'woman'].map(k => prepare(cast.getObjectByName(k)!))
  const walks = templates.map(model => groundedWalk(model, bytes))
  function instance(source: T.Object3D, walk: T.AnimationClip): WalkerCopy {
    const model = clone(source)
    const parts: Skinned[] = []
    model.traverseVisible((o: Part) => {
      if (o.isSkinnedMesh) parts.push(o)
    })
    const surfaces = parts.map(o => (o.name === 'Footwear' ? poseShoes(o) : walkerSkin(o)))
    const contacts = [0, 1].map(() => {
      const patch = soleShadow(model)
      patch.rotation.y = Math.PI / 2
      return patch
    })
    const mixer = new T.AnimationMixer(model)
    mixer.clipAction(walk).play()
    scene.add(model)
    const settle = model.updateMatrixWorld.bind(model, true)
    model.updateMatrixWorld = () => {}
    return {model, settle, mixer, surfaces, contacts, head: model.getObjectByName('DEF-head')!}
  }
  const {shirts, trousers, skin: complexions, hair} = colors
  const actors: Walker[] = []
  const ring = new T.RingGeometry(0.88, 1, 56).rotateX(-Math.PI / 2)
  for (let lane = 0; lane < people.lanes.length; lane++) {
    for (const j of [0, 2, 4]) {
      await rest()
      const i = lane * 6 + j,
        female = (j + lane) % 2 === 0,
        model = clone(templates[+female])
      const size = (female ? 0.89 : 0.96) + (0.12 * ((i * 7) % 13)) / 13
      const route = itinerary(lane, j, size)
      const {sign} = route
      const style = wardrobe[lane][j / 2]
      const skin = complexions[(i * 5 + lane) % complexions.length]
      let skeleton: T.Skeleton | undefined
      model.traverse((o: Part) => {
        if (!o.isMesh) return
        if (o.name.startsWith('Hair_'))
          o.visible =
            o.name ===
            'Hair_' +
              (female ? ['short03', 'braid01', 'ponytail01'] : ['short02', 'short04', 'short01'])[(i + lane) % 3]
        if (!o.visible) return
        if (o.isSkinnedMesh) {
          o.userData.pedestrian = true
          skeleton ??= o.skeleton
          o.skeleton = skeleton
          const [y, r] = /Head|Eyes|Eyebrows|Hair_/.test(o.name)
            ? [1.57, 0.67]
            : o.name === 'Footwear'
              ? [0.2, 0.8]
              : o.name === 'Trousers'
                ? [0.6, 0.96]
                : [1, 1.26]
          o.boundingSphere = new T.Sphere(new T.Vector3(0, y, 0), r)
        }
        o.material = o.material.clone()
        if (o.name === 'Shirt') o.material.color.setHex(shirts[(i + lane) % shirts.length])
        if (o.name === 'Trousers') o.material.color.setHex(trousers[(i + lane) % trousers.length])
        if (o.name === 'Footwear') fit(o as Skinned, female, style, scans)
        if (o.name === 'Trousers') tuck(o as Skinned, female, style)
        if (o.name === 'Head' || o.name === 'Hands') o.material.color.setHex(skin)
        if (o.name.startsWith('Hair_')) o.material.color.setHex(hair[(i * 7 + lane) % hair.length])
        o.castShadow = true
        o.receiveShadow = true
      })
      model.scale.setScalar(size)
      model.rotation.y = (sign * Math.PI) / 2
      const walk = walks[+female]
      const feet = [0, 1].map(() => {
        const warning = new T.Mesh(
          ring,
          new T.MeshBasicMaterial({color: colors.ring, transparent: true, depthWrite: false}),
        )
        warning.scale.set(0.146, 1, 0.065)
        scene.add(warning)
        return {warning, glow: 0} as WarnedFoot
      })
      actors.push({
        walker: i,
        style,
        source: model,
        copies: [instance(model, walk)],
        walk,
        feet,
        route,
        size,
        poses: soles[female ? 'woman' : 'man'][style],
      } as Walker)
    }
  }
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    bounds = new T.Box3()
  function present(camera: T.PerspectiveCamera) {
    camera.updateMatrixWorld()
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(scene.matrixWorld)
    frustum.setFromProjectionMatrix(matrix)
    const eyeX = camera.matrixWorld.elements[12] - scene.matrixWorld.elements[12]
    for (const {copies, source, x, z, cycle, floor, size, walk, glance, feet} of actors) {
      let used = 0
      for (let offset = -1; offset <= 1; offset++) {
        const worldX = x + offset * streetLength
        bounds.min.set(worldX - 0.86, -2.35, z - 0.67)
        bounds.max.set(worldX + 0.86, 2.35, z + 0.67)
        if (!frustum.intersectsBox(bounds) && Math.abs(worldX - eyeX) > 2.6) continue
        if (!copies[used]) copies.push(instance(source, walk))
        const {model, settle, mixer, head, surfaces, contacts} = copies[used++]
        if (!model.parent) scene.add(model)
        model.visible = true
        model.position.set(worldX, -floor * size, z)
        const copy = copies[used - 1]
        if (copy.pose) head.quaternion.copy(copy.pose)
        mixer.setTime(cycle)
        copy.pose ??= new T.Quaternion()
        copy.pose.copy(head.quaternion)
        head.rotateY(glance)
        for (let k = 0; k < 2; k++) {
          const f = feet[k],
            contact = contacts[k]
          contact.position.set(f.across, floor + 0.00018 / size, f.along)
          contact.scale.set((f.length * 2.48 + 0.032 + f.lift) / size, 1, (f.width * 2.64 + 0.034 + f.lift) / size)
          contact.material.uniforms.strength.value = 0.97 * Math.exp(-f.lift * 43)
        }
        settle()
        for (const apply of surfaces) apply()
      }
      for (let i = used; i < copies.length; i++) {
        copies[i].model.visible = false
        copies[i].model.removeFromParent()
      }
    }
  }
  let before = 0
  const impacts = footfalls(actors)
  const warning = {sign: 1, strength: 0}
  function advance(t: number, p: Place) {
    const dt = T.MathUtils.clamp(t - before, 0, 0.02),
      ease = 1 - Math.exp(-dt * 16)
    before = t
    warning.strength = 0
    for (const a of actors) {
      const {feet, size, route, poses} = a
      const {sign} = route
      const playing = route.lane < 2
      const time = t
      sampleWalker(a, a, time)
      const {distance, x, z, cycle} = a
      const near = Math.hypot(p.x - x, p.z - z)
      a.glance = 0.11 * Math.sin(time * 1.84 + route.z * 7 + route.phase * 6)
      for (let k = 0; k < 2; k++) {
        const f = feet[k]
        const {lift: h, x: px, z: pz, length, width} = f
        if (near > 3.2) {
          f.warning.visible = f.wasDown = false
          f.glow = 0
          continue
        }
        const down = h <= 0.002
        if (down && !f.wasDown) f.rolled = false
        const roll = down && f.wasDown && !f.rolled && length > 0.082
        if (down && (!f.wasDown || roll) && near < 2.7) {
          if (!roll) fx.step?.(px - p.x, pz - p.z)
          const sx = px + (roll ? sign * length * 0.74 : 0)
          if (wet(sx, pz) || wet(sx, pz - width) || wet(sx, pz + width)) fx.splash(sx, pz, true, sign, width, roll)
          if (roll || length > 0.082) f.rolled = true
        }
        f.wasDown = down
        if (!playing) {
          f.warning.visible = false
          continue
        }
        const remaining = (k * 0.5 - cycle + 1) % 1
        const target = distance + remaining * route.stride,
          impact = poses[k * 50][k]
        const tx = x + sign * (impact[2] * size + remaining * route.stride)
        const inReach = (x: number, z: number) => playing && Math.abs(x - p.x) < 0.48 && Math.abs(z - p.z) < 0.65
        let coming = false
        if (
          playing &&
          Math.abs(tx - p.x) < 0.48 &&
          Math.abs(z - p.z) < 1 &&
          travel(route, time + people.warning) >= target
        ) {
          let lo = 0,
            hi = people.warning
          for (let n = 0; n < 9; n++) {
            const mid = (lo + hi) / 2
            if (travel(route, time + mid) < target) lo = mid
            else hi = mid
          }
          const tz = pathZ(route, target, time + hi) - sign * impact[0] * size
          coming = inReach(tx, tz)
          if (coming) {
            f.warning.position.set(tx, 0.001, tz)
            f.glow = 0.96 - hi * 0.92
            const reach = Math.hypot((tx - p.x) / 0.24, (tz - p.z) / 0.15)
            const urgency =
              (1 - T.MathUtils.smoothstep(reach, 0.45, 1)) * (1 - T.MathUtils.smoothstep(hi, 0.04, people.warning))
            if (urgency > warning.strength) {
              warning.strength = urgency
              warning.sign = sign
            }
          }
        }
        if (!coming) {
          const sx = f.centerX,
            sz = f.centerZ
          const flat = down
          if (flat) f.warning.position.set(px, 0.001, pz)
          f.glow += ((flat && inReach(sx, sz) ? 0.8 : 0) - f.glow) * ease
        }
        f.warning.material.opacity = f.glow
        f.warning.visible = f.glow > 0.01
      }
    }
    return impacts.advance(t, p)
  }
  return {advance, present, warning, resetContacts: impacts.resetContacts}
}

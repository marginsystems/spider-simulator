import * as T from 'three'
import {field} from '../src/light.ts'
import {illuminate} from './passage.ts'
import {ORIGIN} from './world.ts'
import type {Sun} from '../src/sun.ts'
import type {Passage} from './passage.ts'
import type {Street} from './street/index.ts'

type Sky = Pick<
  T.Scene,
  | 'background'
  | 'backgroundIntensity'
  | 'backgroundRotation'
  | 'environment'
  | 'environmentIntensity'
  | 'environmentRotation'
>
interface Film {
  texture: T.Texture
  dispose(): void
}
interface Shade {
  settle(target: T.Vector3, light: T.Vector3, steady: boolean): void
  rest(): void
}
interface Sides {
  world: T.Scene
  kitchen: T.Object3D
  outdoors: Sky
  street: Pick<Street, 'hemi' | 'probes' | 'sun'>
  path: Pick<Passage, 'activate'>
  daylight: Pick<Sun, 'sun' | 'turn'>
  shade: Shade
  film(): Film
}

const V = T.Vector3
const {lerp, smoothstep} = T.MathUtils
const table = new V()

export function createThreshold({world, kitchen, outdoors, street, path, daylight, shade, film}: Sides) {
  const {sun} = daylight
  const room: Parameters<typeof illuminate> = [
    field.probeA.value,
    field.probeB.value,
    field.probeOrigin.value.toArray(),
    field.probeStep.value.toArray(),
    field.probeCount.value.toArray(),
    field.probeRange.value,
  ]
  const sunlight = sun.position.clone().sub(sun.target.position).normalize()
  const outDir = street.sun.position.clone().normalize(),
    lightDir = new V(),
    closeDir = new V()
  const originalColor = sun.color.clone(),
    kitchenTarget = sun.target.position.clone()
  const backdrop = world.background,
    skyYaw = world.backgroundRotation.y,
    roomYaw = world.environmentRotation.y
  const streetOrigin = new V(-2, 0.015, -7.5).add(ORIGIN).toArray()
  const p = new V()
  let kitchenMap = world.environment,
    streetMap = film(),
    lit: 'kitchen' | 'pipes' | 'street' | null = null,
    indoorPower: number | null = null,
    exterior = false
  const away = () => !!lit && (lit !== 'kitchen' || indoorPower !== null)
  function light(at: T.Vector3) {
    p.subVectors(at, ORIGIN)
    const amount = smoothstep(-p.z, -0.58, -0.16)
    const outside = amount > 0.01
    if (outside !== exterior) {
      exterior = outside
      if (outside) kitchenMap = world.environment
      world.environment = outside ? streetMap.texture : kitchenMap
      world.environmentRotation.y = outside ? outdoors.environmentRotation.y : roomYaw
      world.background = outside ? outdoors.background : backdrop
      world.backgroundRotation.y = outside ? outdoors.backgroundRotation.y : skyYaw
      world.backgroundIntensity = outside ? outdoors.backgroundIntensity : (world.userData as {sky: number}).sky
    }
    const zone = p.y > 0.17 && p.z > 1.65 ? 'kitchen' : p.z > 0.126 || p.z < -1.73 ? 'pipes' : 'street'
    if (zone !== lit) {
      lit = zone
      if (zone === 'kitchen') illuminate(...room)
      else if (zone === 'pipes') path.activate()
      else
        illuminate(
          street.probes.streetDirection.value,
          street.probes.streetColor.value,
          streetOrigin,
          [0.125, 0.25, 0.25],
          [33, 9, 33],
          1,
        )
    }
    if (indoorPower === null && p.y < 0.25) indoorPower = sun.intensity
    world.environmentIntensity = lerp(1, outdoors.environmentIntensity, amount)
    daylight.turn(
      indoorPower !== null && amount > 0 ? closeDir.lerpVectors(sunlight, outDir, amount).normalize() : null,
    )
    street.hemi.intensity = 0.59 * amount
    if (indoorPower !== null) {
      lightDir.lerpVectors(sunlight, outDir, amount).normalize()
      const follows = smoothstep(0.55 - p.y, 0, 0.48)
      sun.target.position.lerpVectors(kitchenTarget, at, follows)
      shade.settle(sun.target.position, lightDir, follows === 1)
      sun.position.copy(sun.target.position).addScaledVector(lightDir, 2.2)
      sun.color.lerpColors(originalColor, street.sun.color, amount)
      sun.intensity = lerp(indoorPower, street.sun.intensity, amount)
      sun.shadow.needsUpdate = true
      if (p.y > 0.66) {
        indoorPower = null
        shade.rest()
      }
    }
  }
  return {
    update(at: T.Vector3) {
      if (at.y - ORIGIN.y < 0.6 || indoorPower !== null || lit !== 'kitchen') light(at)
    },
    indoors(work: () => void) {
      if (!away()) return work()
      const at = p.clone().add(ORIGIN),
        power = indoorPower,
        shown = kitchen.visible
      light(table)
      kitchen.visible = true
      try {
        work()
      } finally {
        kitchen.visible = shown
        indoorPower = power
        light(at)
      }
    },
    renew() {
      const old = streetMap
      streetMap = film()
      if (exterior) world.environment = streetMap.texture
      old.dispose()
    },
    dispose() {
      if (away()) light(table)
      streetMap.dispose()
    },
  }
}

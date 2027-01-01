import {HemisphereLight, PointLight} from 'three'
import {ORIGIN} from './world.ts'

export function createLamps() {
  const hemi = new HemisphereLight(0xb6d6ff, 0xbba094, 0)
  const windowLight = new PointLight(0xffe2b6, 0.76, 0.96, 2)
  windowLight.position.set(-0.52, 0.32, 1.81).add(ORIGIN)
  const gapLight = new PointLight(0xffbe69, 0.009, 0.185, 2)
  gapLight.position.set(0.006, 0.045, 1.641).add(ORIGIN)
  return {hemi, all: [hemi, windowLight, gapLight]}
}

export type Lamps = ReturnType<typeof createLamps>

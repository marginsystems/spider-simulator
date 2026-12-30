import {HemisphereLight, PointLight} from 'three'
import {ORIGIN} from './world.js'

// The lights of the way down. three.js builds every material for the number of
// lights in the scene, so these hang there from the first picture on, long before
// there is anything to see of the street. Otherwise the whole kitchen would be
// built a second time the moment it arrives.
export function createLamps(){
  const hemi=new HemisphereLight(0xb6d6ff,0xbba094,0)
  // Direct spill from the same window and crack used by the Cycles bake.
  // Their bounce is already in the probe grid. Local attenuation confines
  // the highlights to the wet boards, spoon and splintered edge.
  const windowLight=new PointLight(0xffe2b6,.76,.96,2)
  windowLight.position.set(-.52,.32,1.81).add(ORIGIN)
  const gapLight=new PointLight(0xffbe69,.009,.185,2)
  gapLight.position.set(.006,.045,1.641).add(ORIGIN)
  return {hemi,all:[hemi,windowLight,gapLight]}
}

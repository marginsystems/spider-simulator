import {MathUtils, Vector3} from 'three'
import {createStrands} from '../src/silk.js'
import {ORIGIN} from './world.js'

const {smoothstep}=MathUtils
export const CAST=.2, ARRIVE=1.54

// The regular dragline shader takes world coordinates. The far end sticks
// to the boards, a body radius below the player's landing position.
export function createSling(scene,hero,land){
  const {mesh,set,upload}=createStrands(scene,1)
  const anchor=land.clone().add(ORIGIN)
  anchor.y=ORIGIN.y+.0001
  const grip=new Vector3(),tip=new Vector3()
  mesh.name='Stream crossing silk'
  mesh.visible=false
  let leg
  return {
    start(){
      // Pick the reaching foot once. If casting backwards, pay out a
      // dragline from the spinnerets instead of crossing the body.
      const aim=hero.root.worldToLocal(tip.copy(anchor))
      leg=aim.z<0 ? null : hero.legs[aim.x>=0 ? 0 : 1]
    },
    update(seconds){
      const alpha=smoothstep(seconds,0,.055)*(1-smoothstep(seconds,1.24,1.42))
      mesh.visible=alpha>0
      if(!mesh.visible)return
      if(leg)leg.bones[2].localToWorld(grip.set(0,leg.bone[2]*.96,0))
      else hero.tail.localToWorld(grip.copy(hero.spinneret))
      const cast=Math.min(1,seconds/CAST),loose=Math.sin(Math.PI*cast)
      tip.lerpVectors(grip,anchor,cast)
      // The loose end arcs over the wood, then the span takes the load.
      tip.y+=.009*loose
      const sag=Math.min(.0015,Math.max(0,grip.y-anchor.y)*.2)
      set(0,grip,tip,sag-.004*loose,.67*alpha,.12*loose,.000095)
      upload(seconds)
    }
  }
}

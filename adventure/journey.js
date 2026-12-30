import {createTrail,EXIT} from './trail.js'
import {record} from './travel.js'
import {loadPath} from './outside.js'
import './journey.css'

export async function createJourney(context) {
  const {player,game,net}=context
  const trail=createTrail(context)
  let memory
  try {memory=localStorage} catch {}
  const book=record(memory)
  const path=await loadPath(context,book)
  let told=book.far>0
  // Back on the table the kitchen's own view takes over from where the lens is.
  function release(){
    trail.reset()
    player.useGround(context.bvh)
    context.resume(trail.target)
  }
  function step(real){
    const playing=game.screen==='play'&&!game.over&&net.status==='online'
    const was=trail.descending
    const edge=trail.update(real,playing)
    path.idle(real)
    if(!was&&trail.descending)context.clear()
    if(edge==='floor'){
      trail.reset()
      path.enter()
    }else if(edge==='table')release()
    // Once, for somebody who has never been down there.
    if(!told&&playing&&!game.lesson&&!trail.descending&&player.mode==='ground'&&trail.on()){
      told=true
      context.toast('This towel hangs to the floor. Walk on over the edge.',false,3200)
    }
  }
  return {step,exit:EXIT,ready:true,get active(){return net.street},
    get descending(){return trail.descending},get surface(){return trail.surface},
    // A leap from the cloth on the table is a leap like any other.
    leap(){if(trail.level)release();return !trail.descending},
    // Still over the table, where the swatter can reach it.
    get level(){return trail.level},
    move(dt){if(path.update(dt))trail.climb()},
    cast:path.cast,path,reflect:path.reflect,
    dispose(){trail.dispose();path.dispose()}}
}

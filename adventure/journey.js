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
  function feed(){book.feed()}
  function step(real){
    const playing=game.screen==='play'&&!game.over&&net.status==='online'
    const unlocked=book.caught>=2, was=trail.descending
    const edge=trail.update(real,unlocked,playing)
    path.idle(real)
    if(!was&&trail.descending)context.clear()
    if(edge==='floor'){
      trail.reset()
      path.enter()
    }else if(edge==='table'){
      trail.reset()
      player.useGround(context.bvh)
    }
  }
  return {step,feed,exit:EXIT,ready:true,get active(){return net.street},
    get descending(){return trail.descending},get surface(){return trail.surface},
    move(dt){if(path.update(dt))trail.climb()},
    cast:path.cast,path,reflect:path.reflect,
    dispose(){trail.dispose();path.dispose()}}
}

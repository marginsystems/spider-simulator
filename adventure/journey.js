import {createTrail,EXIT} from './trail.js'
import {record} from './travel.js'
import './journey.css'

// How near to the towel somebody has to come for the way down to be fetched.
const NEAR=.4

// The towel hangs there from the start. What lies at its foot, the gap below the
// cupboard, the street and everybody on it, is three times as much to load as the
// kitchen, and most visitors never go there. So nobody waits for it at the menu:
// it is fetched when somebody comes near, or once the main program has nothing left to do.
export function createJourney(context) {
  const {player,game,net}=context
  const trail=createTrail(context)
  let memory
  try {memory=localStorage} catch {}
  const book=record(memory)
  let path=null,coming=null,part=0,again=0,gone=false,said=''
  let told=book.far>0
  const near=()=>Math.hypot(player.pos.x-EXIT.x,player.pos.z-EXIT.z)<NEAR
  function prepare(){
    if(path||gone)return Promise.resolve(path)
    return coming??=import('./outside.js').then(({loadPath})=>loadPath(context,book,{
      hurried:()=>trail.descending,closed:()=>gone,calm:()=>context.calm?.(()=>trail.descending||near()),onPart:p=>{part=p}
    })).then(made=>{
      if(gone)made.dispose()
      else {path=made;performance.mark?.('way down')}
      return path
    }).catch(e=>{
      coming=null;again=6;part=0
      if(!gone)console.info('The way down is not there yet:',e.message)
      return null
    })
  }
  // Back on the table the kitchen's own view takes over from where the lens is.
  function release(){
    trail.reset()
    player.useGround(context.bvh)
    context.resume(trail.target)
  }
  function wait(on){
    const text=!on?'':`The way down is still loading. ${Math.floor(part*10)*10} %`
    if(text===said)return
    said=text
    context.say(text,0)
  }
  function step(real){
    const playing=game.screen==='play'&&!game.over&&net.status==='online'
    const was=trail.descending
    again=Math.max(0,again-real)
    if(!path&&!coming&&!again&&playing&&near())prepare()
    const edge=trail.update(real,playing,!!path)
    path?.idle(real)
    if(!was&&trail.descending)context.clear()
    wait(edge==='wait'||said&&!path&&trail.descending&&trail.far>.7)
    if(edge==='floor'){
      trail.reset()
      path.enter()
    }else if(edge==='table')release()
    // Once, for somebody who has never been down there.
    if(!told&&playing&&!game.lesson&&!trail.descending&&player.mode==='ground'&&trail.on()){
      told=true
      context.say('This towel hangs to the floor. Walk on over the edge.',4600)
    }
  }
  return {step,prepare,exit:EXIT,get ready(){return !!path},get active(){return net.street},
    get descending(){return trail.descending},get surface(){return trail.surface},
    // A leap from the cloth on the table is a leap like any other.
    leap(){if(trail.level)release();return !trail.descending},
    // Still over the table, where the swatter can reach it.
    get level(){return trail.level},
    move(dt){if(path.update(dt))trail.climb()},
    cast(){path?.cast()},get path(){return path},reflect(){path?.reflect()},
    // The cupboard's shade at the foot of the cloth looks the same before the rest is there.
    exposure:()=>path?path.exposure():1.48,
    dispose(){gone=true;trail.dispose();path?.dispose()}}
}

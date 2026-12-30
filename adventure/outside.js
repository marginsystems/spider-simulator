import * as T from 'three'
import {createWardrobe} from '../src/coats.js'
import {resolveRoaches} from './raiders.mjs'
import {pipeView} from './pipes.js'
import {scavenger,gardenView} from './gutter.js'
import {createSling} from './sling.js'
import {ORIGIN} from './world.js'
import {createPip, NEST} from './pip.js'
import {LOOK} from '../src/phone.js'
import {caster,compileView,drawables,slices} from '../src/warmup.js'
import {field} from '../src/light.js'
import {disposeScene} from '../src/lifecycle.js'
import {createRoachArt} from './roach-art.js'
import {createStreet} from './street/index.js'
import {waterView} from './optics.js'
import {createSpiderContact} from './contact.js'
import {createPassage,illuminate} from './passage.js'
import {createGarden} from './garden.js'
import {constrain,letter,hemCrossed,inDrain} from './travel.js'
import {WAIT} from './trail.js'

const $=s=>document.querySelector(s), V=T.Vector3
const {clamp,smoothstep,damp}=T.MathUtils
const ahead=new V(0,0,-1)
const opening=-.395,refuge=-1.065
const place=new V()
function pin(el,at,camera,h){
  place.copy(at);place.y+=h;place.project(camera)
  el.hidden=place.z>=1||Math.abs(place.x)>1||Math.abs(place.y)>1
  if(el.hidden)return
  el.style.left=(place.x*.5+.5)*100+'%'
  el.style.top=(.5-place.y*.5)*100+'%'
}
function dress(spider,n){
  const coat=createWardrobe(spider)
  coat.wear(n);coat.update(1)
}

function spiderBody(scene,make){
  const s=make()
  s.root.traverse(o=>o.layers.set(4))
  scene.add(s.root)
  s.shadow=createSpiderContact(scene)
  return s
}
function pose(s,dt,pos,q,vel,flight=0,charge=0,wave=0,extra={}){
  if(s.root.position.distanceToSquared(pos)>.025||!s.root.visible){
    s.root.position.copy(pos);s.root.quaternion.copy(q);s.plant(extra.surface)
  }
  s.root.visible=s.shadow.visible=true
  s.root.position.copy(pos);s.root.quaternion.copy(q)
  s.update(dt,{grounded:pos.y<.006&&!flight,velocity:vel,flight,wave,ready:charge,crouch:charge,...extra})
  s.shadow.update(s,true,extra.grounded?pos.y-.0052:s.root.parent.isScene?ORIGIN.y:0)
}


// All meshes out there use one survey transform. The player never inherits that transform.
async function buildExtension({scene:world,camera,lens,coarse,lamps},rest,tally){
  const {renderer}=lens,scene=new T.Group()
  scene.name='Under the kitchen and out to the crossing'
  const water=waterView(lens,world,camera,coarse),{reflection}=water
  const roaches=createRoachArt(scene)
  const parts=await Promise.allSettled([
    createStreet({scene,renderer,camera,reflection,hemi:lamps.hemi,rest,tally}),createPassage(scene,renderer,reflection,{rest,tally}),
    createGarden(scene,{rest,tally}),roaches.ready])
  const [street,path,garden]=parts.map(part=>part.value),failed=parts.find(part=>part.status==='rejected')
  if(failed){
    // What the others had finished by then goes as well.
    roaches.dispose();garden?.dispose?.();water.dispose();path?.grids.forEach(t=>t.dispose());disposeScene(scene)
    throw failed.reason
  }
  scene.position.copy(ORIGIN)
  return {scene,street,path,garden,roaches,water}
}

// The crumbs down there are drawn with the croissant's own pictures. Those stay with the croissant.
function giveBack(scene,kitchen){
  const lent=new Set()
  const each=(root,f)=>root?.traverse(o=>{for(const m of o.material?[].concat(o.material):[])for(const k in m)if(m[k]?.isTexture)f(m,k)})
  each(kitchen,(m,k)=>lent.add(m[k]))
  each(scene,(m,k)=>{if(lent.has(m[k]))m[k]=null})
}

// What is only half there when something fails is taken away again, or the next try would put a second one beside it.
export async function loadPath(ctx,book,options={}){
  const undo=[],clear=()=>{while(undo.length)undo.pop()()}
  try {return await build(ctx,book,options,undo,clear)}
  catch(e){clear();throw e}
}
// It comes while somebody plays, in small steps. `hurried` says whether they already hang there waiting
// for it, `closed` whether the game is gone, `calm` waits for a better moment, `onPart` hears how much of it is there, 0 to 1.
async function build(ctx,book,{hurried=()=>false,closed=()=>false,calm=()=>{},onPart=()=>{}},undo,clear){
  const {net,cam,player,spider:hero,lens,game,input,toast,learn,earn,audio,camera,daylight,scene:world}=ctx
  const wait=slices(ctx.pause,()=>hurried()?14:5)
  const rest=()=>{
    if(closed())throw new Error('The game is closed')
    return wait()?.then(calm)
  }
  // The files are most of the way there. What is left is building it.
  const got=new Map(),whole=typeof __WAY_DOWN__==='undefined'?1:__WAY_DOWN__
  const tally=name=>e=>{
    got.set(name,e.loaded)
    let sum=0
    for(const n of got.values())sum+=n
    onPart(.7*Math.min(1,sum/whole))
  }
  const {scene,street,path,garden,roaches,water}=await buildExtension(ctx,rest,tally)
  undo.push(()=>{
    giveBack(scene,ctx.kitchen)
    roaches.dispose();garden.dispose?.();water.dispose();scene.removeFromParent();disposeScene(scene)
    path.ground?.geometry.dispose();path.grids.forEach(t=>t.dispose())
  })
  performance.mark?.('way: files')
  await path.decorate(ctx.kitchen,garden)
  await rest()
  street.stage.userData.step=(dx,dz)=>audio.streetEvent('step',dx,dz,cam.yaw)
  const {sun,close}=daylight
  world.add(scene)
  scene.visible=false
  camera.layers.enable(4)
  for(const light of [sun,close])light.shadow.camera.layers.enable(4)
  const p=new V(),local=()=>p.subVectors(player.pos,ORIGIN)
  // Whoever is at breakfast stands on this floor too, wherever the last strike left them.
  const shoes=[]
  function underfoot(){
    const now=ctx.shoes?.()??[]
    shoes.length=now.length
    now.forEach((shoe,i)=>{Object.assign(shoes[i]??={},shoe,{x:shoe.x-ORIGIN.x,z:shoe.z-ORIGIN.z})})
  }
  const pip=createPip(world,path.ground,ctx.twin)
  undo.push(pip.dispose)
  await rest()
  const friends=new Map(),pool=[]
  const ring=document.createElement('i');ring.id='threadAim';ring.hidden=true
  undo.push(()=>ring.remove())
  const weave=$('#weave'),label=weave.querySelector('strong'),oldTitle=weave.title
  let found=false,checkpoint=0,hurt=0,skipUntil=0,lit=null,returning=false
  const collect=scavenger(scene,book,ctx)
  const reunited=book.far>=7
  let hp=3,immunity=0,greeting=0,clue=false
  function damage(cost,d){
    if(immunity>0)return
    hp=Math.max(0,hp-cost)
    hurt=.38
    immunity=hp?1.2:2.2
    const shoe=cost===2
    audio.play(shoe?'squash':'struck')
    ctx.struckFrom(Math.atan2(-d.x,d.z)+cam.yaw)
    if(shoe)audio.streetEvent('shoe')
    const reason=shoe?'Stepped on':'Roach bite'
    if(!hp||shoe){
      // The boot stays planted for part of the stride. Pull clear on
      // our silk instead of landing the spider inside a second collider.
      plant(clamp(p.x,-.36,.36),checkpoint?refuge:(shoe?opening:.025))
      toast(reason+(hp?' · −2 HP':checkpoint?' · Back at the centre line':' · Back at the curb'),true,1650)
    }else{
      player.knock(d.multiplyScalar(.42).setY(.41))
      toast('Roach bite · −1 HP',true,1150)
    }
  }
  const kitchen=[field.probeA.value,field.probeB.value,field.probeOrigin.value.toArray(),field.probeStep.value.toArray(),field.probeCount.value.toArray(),field.probeRange.value]
  const sunlight=sun.position.clone().sub(sun.target.position).normalize()
  const outDir=street.sun.position.clone().normalize(),lightDir=new V()
  const originalColor=sun.color.clone(),kitchenTarget=sun.target.position.clone()
  const backdrop=world.background,skyYaw=world.backgroundRotation.y
  const mirrorHidden=[street.road.plane,...path.hidden]
  const streetOrigin=new V(-2,.015,-7.5).add(ORIGIN).toArray()
  // Keep the same material variants in play as the light changes.
  let kitchenMap=world.environment
  const roomYaw=world.environmentRotation.y
  // Three specializes standard materials for the size of the filtered cube.
  // Match the kitchen's reflection atlas so turning toward the vent only
  // updates uniforms and never recompiles every visible material.
  const cube=new T.WebGLCubeRenderTarget(LOOK.film,{type:T.HalfFloatType})
  const filter=new T.PMREMGenerator(lens.renderer)
  let streetMap
  try {
    cube.fromEquirectangularTexture(lens.renderer,scene.environment)
    streetMap=filter.fromCubemap(cube.texture)
  } finally {cube.dispose();filter.dispose()}
  undo.push(()=>streetMap.dispose())
  await rest()
  const shadow=createSpiderContact(world)
  undo.push(shadow.dispose)
  const startY=ORIGIN.y+.0052
  let indoorPower=null,exterior=false
  function light(){
    const amount=smoothstep(-p.z,-.58,-.16)
    const outside=amount>.01
    if(outside!==exterior){
      exterior=outside
      if(outside)kitchenMap=world.environment // the room may have been filmed again since
      world.environment=outside?streetMap.texture:kitchenMap
      world.environmentRotation.y=outside?scene.environmentRotation.y:roomYaw
      world.background=outside?scene.background:backdrop
      world.backgroundRotation.y=outside?scene.backgroundRotation.y:skyYaw
      world.backgroundIntensity=outside?scene.backgroundIntensity:world.userData.sky
    }
    const zone=p.y>.17&&p.z>1.65?'kitchen':p.z>.126||p.z< -1.73?'pipes':'street'
    if(zone!==lit){
      lit=zone
      if(zone==='kitchen')illuminate(...kitchen)
      else if(zone==='pipes')path.activate()
      else illuminate(street.probes.streetDirection.value,street.probes.streetColor.value,streetOrigin,[.125,.25,.25],[33,9,33],1)
    }
    if(indoorPower===null&&p.y<.25)indoorPower=sun.intensity
    world.environmentIntensity=T.MathUtils.lerp(1,scene.environmentIntensity,amount)
    street.hemi.intensity=.59*amount
    if(indoorPower!==null){
      lightDir.lerpVectors(sunlight,outDir,amount).normalize()
      sun.target.position.lerpVectors(kitchenTarget,player.pos,smoothstep(.55-p.y,0,.48))
      sun.position.copy(sun.target.position).addScaledVector(lightDir,2.2)
      sun.color.lerpColors(originalColor,street.sun.color,amount)
      sun.intensity=T.MathUtils.lerp(indoorPower,street.sun.intensity,amount)
      sun.shadow.needsUpdate=true
      if(p.y>.66)indoorPower=null
    }
  }
  // The cabinet occludes the trees from the table. Once the vent is in
  // sight the garden and road have independent, per-view frustum culling.
  function surroundings(dt,frame){
    local()
    street.stage.visible=p.z<1.58
    garden.visible=p.z<1.72
    ctx.kitchen.visible=p.z>.44
    visitors(dt,frame.players)
    pip.update(dt,ctx,frame)
    if(p.z<1.62)roaches.update(dt,frame.actors)
    if(p.y<.6||indoorPower!==null||lit!=='kitchen')light()
    if(p.y<.24){
      water.reflection.scissorTest=false
      water.fit()
      path.update(frame.time,p,camera)
    }
  }
  const silk=createSling(scene,hero)
  let clawTime=0
  function cast(){
    if(weave.hidden||silk.active||player.mode!=='ground'||net.status!=='online')return
    silk.begin(player)
    target=null
  }
  function cross(dt){
    silk.step(player,dt,name=>audio.play(name))
    local()
    if(!silk.active){
      player.useGround(path.ground)
      toast('Your first long cast!');learn('line')
    }
  }
  function plant(x,z){
    player.relocate(path.ground,new V(x,.0052,z).add(ORIGIN),ahead)
    street.resetContacts()
    local();cameraHeight=startY
    hero.root.position.copy(player.pos);hero.root.quaternion.copy(player.orientation)
    hero.plant(player.surface)
  }
  function enter(){
    document.body.classList.add('below');document.body.append(ring)
    player.outside=true
    player.useGround(path.ground)
    hero.shadow=shadow
    cameraHeight=player.pos.y
    net.setStreet(true)
    weave.title='Cast a silk bridge and climb over the boards'
    checkpoint=0;stage='';returning=false;hp=3;immunity=0;street.resetContacts()
    book.reach(1)
  }
  function leave(){
    shadow.visible=false;hero.shadow=null
    ctx.nerve(null);audio.route(null)
    player.outside=false
    net.setStreet(false)
    document.body.classList.remove('below');ring.remove()
    label.textContent='Weave';weave.title=oldTitle;weave.hidden=true
    game.trail='';returning=false
  }
  const lastPhase=[]
  function event(e,ours){
    if(e.kind==='win'){
      if(ours)earn(25,player.pos)
      if(!found&&p.z>opening-.05&&p.z<.17)toast(ours?'You chased it off!':'A spider chased one off!')
    }
    if(!ours)return
    const d=new V(e.dx,0,e.dz)
    if(e.kind==='bump'){
      damage(1,d)
    }else{
      audio.streetEvent('shell')
      if(player.mode==='air')player.bounce(d.negate())
      if(e.kind==='hit')toast('One more pounce!')
    }
  }

  const mark=new V(), look=new V(), lead=new V()
  let stage='', target=null, cameraHeight=.0052
  function aim(bugs){
    let best=Infinity,chosen=null
    for(const r of bugs){
      if(!r.visible||!r.hp)continue
      const dx=r.x-p.x,dz=r.z-p.z,d=Math.hypot(dx,dz)
      const ahead=(-dx*Math.sin(cam.yaw)-dz*Math.cos(cam.yaw))/Math.max(.001,d)
      if(d>.132||d>.038&&ahead<.56||d*(1.6-ahead)>=best)continue
      best=d*(1.6-ahead);chosen=r
    }
    if(!chosen)return null
    const dx=chosen.x-p.x,dz=chosen.z-p.z,len=Math.hypot(dx,dz)
    if(len<.009)return null
    return mark.set(p.x+dx*clamp(.097/len,0,1),.0052,p.z+dz*clamp(.097/len,0,1)).add(ORIGIN)
  }

  // Feet are requested in world coordinates, including when their rig
  // is parented to the offset passage. Probe the same triangles as the hero.
  const closeFoot={point:new V()}
  function floorAt(want,out){
    const hit=path.ground.closestPointToPoint(want,closeFoot,0,.016)
    if(!hit)return false
    out.copy(hit.point)
    return true
  }
  function visitors(dt,poses){
    for(const [id,s] of friends)if(!poses.has(id)){
      s.root.visible=s.shadow.visible=false;pool.push(s);friends.delete(id)
    }
    for(const [id,p] of poses){
      if(!friends.has(id)){
        const s=pool.pop()||spiderBody(scene,ctx.twin)
        dress(s,p.colour);friends.set(id,s)
      }
      const friend=friends.get(id)
      const riding=silk.visitor(p.riding)
      pose(friend,dt,p.pos,p.q,p.vel,p.flight,p.charge,0,{surface:floorAt,riding,grounded:!p.flight&&!riding})
    }
  }

  function story(dt,time){
    const {x,z}=p
    if(!found&&pip.arrived&&p.distanceTo(NEST)<.061){
      found=true;pip.settle();book.reach(7);game.wave=1.65;learn('nest')
      hp=3;greeting=2;audio.streetEvent('home')
      toast('Pip waved twice. You waved back.')
    }
    if(greeting>0&&(greeting-=dt)<=0&&book.gems!==7)
      toast('A glint in the stones to the right of Pip’s leaf…',false,3200)
    if(!clue&&z<.17&&z>-.31&&x>.052){
      clue=true;toast('Dodge the rush. Two pounces chase a roach off.',false,2600)
    }
    collect(p,time)
    if(z>opening)checkpoint=0
    if(z<=refuge+.02&&z>=refuge-.08&&player.mode==='ground')checkpoint=1
    if(z<1.635)book.reach(2)
    if(z<.485)book.reach(3)
    if(z<.11)book.reach(4)
    if(z<opening)book.reach(5)
    if(checkpoint)book.reach(6)
    const [next]=letter(p,found,reunited)
    if(stage!==next){stage=next;game.trail=next}
    weave.hidden=!(Math.hypot(x-.036,z-1.214)<.062&&!silk.active)
    if(!weave.hidden){
      weave.disabled=false;label.textContent='Cast silk';weave.querySelector('small').hidden=true
    }
    game.wave=Math.max(0,(game.wave||0)-dt)
  }
  let accumulator=0,arm=1
  const eye=new V(),sample=new V(),offset=new V()
  // Sweep from the player to the desired eye. Retract immediately to keep
  // pillars, the back of the towel and low rails out of the shot. Ease out
  // when an obstruction passes rather than popping to full distance.
  function orbit(dt){
    eye.subVectors(camera.position,ORIGIN)
    offset.subVectors(eye,p)
    let clear=1
    for(let i=1;i<=22;i++){
      const k=i/22
      sample.copy(p).addScaledVector(offset,k)
      const x=sample.x,z=sample.z
      constrain(sample,p.z+offset.z*(i-1)/22,shoes,true)
      pip.resolve(sample,true)
      if(Math.abs(sample.x-x)+Math.abs(sample.z-z)+Math.abs(sample.y-p.y-offset.y*k)>.00001){
        clear=(i-1)/22
        break
      }
    }
    arm=Math.min(clear,damp(arm,clear,11,dt))
    if(arm<1){
      camera.position.copy(player.pos).addScaledVector(offset,Math.max(.055,arm))
      camera.position.y+=.062*(1-arm)
      sample.subVectors(camera.position,ORIGIN)
      constrain(sample,p.z,shoes,true)
      pip.resolve(sample,true)
      camera.position.copy(sample).add(ORIGIN)
      look.lerp(player.pos,1-arm)
    }
    pipeView(p,camera.position,ORIGIN,dt)
  }
  function update(dt){
    const frame=net.streetView(),playing=game.screen==='play'&&net.status==='online'
    local()
    underfoot()
    const t=frame.time
    if(playing){
      immunity=Math.max(0,immunity-dt)
      if(!hp&&immunity<1.55)hp=3
      for(const e of frame.events)if(p.z<.16)event(e,e.id===net.me)
      for(let i=0;i<frame.actors.length;i++){
        const a=frame.actors[i]
        if(a.phase!==lastPhase[i]&&(a.phase==='windup'||a.phase==='flee'))
          audio.streetEvent('scuttle',a.x-p.x,a.z-p.z)
        lastPhase[i]=a.phase
      }
      accumulator+=dt
      while(accumulator>=1/120){
        const last=p.z
        if(silk.active)cross(1/120)
        else{
          target=player.charging?aim(frame.actors):null
          if(player.mode==='ground')player.plan(input,cam.yaw,target)
          player.update(1/120,input,cam.yaw)
          const rise=player.pos.y
          constrain(local(),last,shoes)
          resolveRoaches(p,frame.actors,player.leaping)
          pip.resolve(p)
          if(p.y+ORIGIN.y<rise-.000001&&player.vel.y>0)player.vel.y=0
          if(inDrain(p)){
            plant(Math.sign(p.x)*1.4,checkpoint?refuge:opening)
            skipUntil=t+.75
          }else{
            player.pos.copy(p).add(ORIGIN)
            if(hemCrossed(p,last)&&player.mode==='ground'&&
               input.y*Math.cos(cam.yaw)+input.x*Math.sin(cam.yaw)<-.05){
              returning=true;accumulator=0;break
            }
          }
        }
        accumulator-=1/120
      }
    }
    const angle=cam.yaw,pitch=clamp(cam.pitch,.06,1.15)
    const distance=camera.aspect<1?.099:.082
    const fov=camera.aspect<1?73:58
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    const streetView=smoothstep(-p.z,.25,.52)*(1-smoothstep(-p.z,1.62,1.79))
    cameraHeight=damp(cameraHeight,player.pos.y,18,dt)
    lead.set(-Math.sin(angle),0,-Math.cos(angle))
    const height=pitch+streetView*.28
    camera.position.set(player.pos.x,cameraHeight,player.pos.z).addScaledVector(lead,-distance*(1+streetView*.53))
    camera.position.y+=distance*height*(1+streetView*.9)
    look.set(player.pos.x,cameraHeight,player.pos.z).addScaledVector(lead,.034+streetView*.036)
    // Rise smoothly over the stone partitions without losing mouse yaw.
    const overhead=gardenView(p)
    if(overhead){
      eye.copy(player.pos).addScaledVector(lead,-.028)
      eye.y+=.15
      camera.position.lerp(eye,overhead)
      look.lerp(player.pos,overhead)
    }
    orbit(dt)
    camera.lookAt(look);camera.updateMatrixWorld()
    surroundings(dt,frame)
    const steppedOn=street.stage.visible&&street.update(t,dt,p)
    if(playing&&steppedOn&&!silk.active&&t>skipUntil){
      damage(2,new V(steppedOn.sign,0,0))
    }
    if(playing)story(dt,t)
    ctx.nerve(p.z<.22&&p.z> -1.76?{most:3,left:hp,safe:immunity>0}:null)
    audio.route(p,cam.yaw,playing,t,player.vel.length())
    if(returning){leave();return true}
    hurt=Math.max(0,hurt-dt)
    const riding=player.streamRide
    pose(hero,playing?dt:0,player.pos,player.orientation,player.vel,player.mode==='air'?player.airTime/Math.max(.02,player.flight):0,
      silk.active?0:player.charge,!silk.active&&game.wave>0?1:0,{
        grounded:!riding&&(player.mode==='ground'||player.mode==='push'),push:player.mode==='push',
        near:player.near,hurt,open:player.open,surface:player.foothold,riding,
        crouch:silk.active?silk.brace*.72:player.charge})
    silk.draw(playing?dt:0)
    if(playing&&riding){
      clawTime+=dt
      if(hero.gait.taken()&&clawTime>.055){clawTime=0;audio.play('claw',.5)}
    }
    ring.hidden=!player.charging
    if(player.charging){ring.classList.toggle('lock',!!target);pin(ring,target||player.aim,camera,target?.011:.001)}
  }
  // Upload the materials and prepare the main lens before anybody can get there,
  // one picture at a time and out of sight.
  const ready=new Set()
  scene.traverse(o=>{
    if(!o.material)return
    for(const m of [].concat(o.material))for(const t of Object.values(m))
      if(t?.isTexture&&!t.isRenderTargetTexture)ready.add(t)
  })
  performance.mark?.('way: built')
  let sent=0
  for(const t of ready){
    await rest()
    lens.renderer.initTexture(t);t.userData.sent?.()
    onPart(.7+.05*++sent/ready.size)
  }
  const meshes=[scene,...pip.parts].flatMap(drawables)
  // Reuse the kitchen's offscreen warmup, including the animated shoes,
  // insect rigs and both shadow and reflection material variants.
  let drawn=0
  // Whatever the graphics card has to build waits its turn, also what the game
  // needs this very moment. So it never gets more than a few at a time.
  const kinds=new Map()
  for(const o of meshes)for(const m of [].concat(o.material))kinds.set(m,[...kinds.get(m)??[],o])
  performance.mark?.('way: pictures')
  const lots=[...kinds.values()].flatMap(list=>{
    const cast=list.filter(o=>o.castShadow&&!Array.isArray(o.material))
    return cast.length?[list,cast.map(caster)]:[list]
  })
  for(const all=lots.length;lots.length;onPart(.75+.2*(1-lots.length/all))){
    await lens.warm(compileView(lots.splice(0,hurried()?10:3).flat()),()=>{},ctx.pause)
    await rest()
  }
  performance.mark?.('way: shaders')
  await lens.rehearse(meshes,[...daylight.lights,...ctx.lamps.all],
    scene.background,ctx.pause,{shadows:true,most:()=>hurried()?22:8,tell:()=>onPart(.95+.05*++drawn/meshes.length)})
  await rest()
  performance.mark?.('way: drawn')
  water.fit()
  street.stage.visible=garden.visible=false
  // Three.js goes through hidden objects every frame as well. These two are hundreds, and from the table nobody sees one of them.
  for(const part of [street.stage,garden]){
    const go=part.updateMatrixWorld
    part.updateMatrixWorld=function(force){if(this.visible)go.call(this,force)}
  }
  // The gap below the cupboard opens while nobody looks that way.
  const gap=new V(0,.06,1.68).add(ORIGIN),at=new V()
  const seen=()=>at.copy(gap).project(camera).z<1&&Math.abs(at.x)<1.3&&Math.abs(at.y)<1.3
  for(let i=0;i<600&&!hurried()&&seen();i++)await ctx.pause()
  await rest()
  scene.visible=true
  path.installed(true)
  undo.push(()=>path.installed(false))
  // Pip climbs up over the edge of the table, or waits further down for whoever is on the way.
  pip.arrive(hurried()?WAIT+.24:.3)
  return {enter,update,cast,get crossing(){return silk.active},camera,scene:world,root:scene,street,reflection:water.reflection,ground:path.ground,get stage(){return stage},
    idle(dt){surroundings(dt,net.streetView())},
    reflect(){if(p.y<.24)water.reflect(mirrorHidden,path.surfaces,street.stage.visible&&street.road.plane.visible)},
    exposure(){return T.MathUtils.lerp(1.48,1.04,smoothstep(-p.z,-.76,-.22))},
    dispose:clear}
}

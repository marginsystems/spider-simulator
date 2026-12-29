import * as T from 'three'
import {createSpider} from '../src/spider.js'
import {createWardrobe} from '../src/coats.js'
import {resolveRoaches} from './raiders.mjs'
import {pipeView} from './pipes.js'
import {scavenger,gardenView} from './gutter.js'
import {ORIGIN} from './world.js'
import {createPip, NEST} from './pip.js'
import {LOOK} from '../src/phone.js'
import {compileView,drawables} from '../src/warmup.js'
import {field} from '../src/light.js'
import {disposeScene} from '../src/lifecycle.js'
import {createRoachArt} from './roach-art.js'
import {createStreet} from './street/index.js'
import {waterView} from './optics.js'
import {createSpiderContact} from './contact.js'
import {createPassage,illuminate} from './passage.js'
import {createGarden} from './garden.js'
import {cookFootprints} from './cook.js'
import {constrain,letter,hemCrossed,inDrain} from './travel.js'

const $=s=>document.querySelector(s), V=T.Vector3
const {clamp,smoothstep,damp}=T.MathUtils
const up=new V(0,1,0),ahead=new V(0,0,-1)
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

function spiderBody(scene,density,coat){
  const s=createSpider({density})
  if(coat)dress(s,coat)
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


// Build the extension alongside the kitchen during the initial boot. All of its
// meshes use one survey transform. The player never inherits that transform.
export async function buildExtension({scene:world,camera,lens,coarse}){
  const {renderer}=lens,scene=new T.Group()
  scene.name='Under the kitchen and out to the crossing'
  const water=waterView(lens,world,camera,coarse),{reflection}=water
  const roaches=createRoachArt(scene)
  const [street,path,garden]=await Promise.all([
    createStreet({scene,renderer,camera,reflection}),createPassage(scene,renderer,reflection),
    createGarden(scene),roaches.ready])
  scene.position.copy(ORIGIN)
  return {scene,street,path,garden,roaches,water}
}

export async function loadPath(ctx,book){
  const {net,cam,player,spider:hero,lens,game,input,toast,learn,earn,audio,camera,daylight,scene:world}=ctx
  const {scene,street,path,garden,roaches,water}=await ctx.extension
  path.decorate(ctx.kitchen,garden)
  street.stage.userData.step=(dx,dz)=>audio.streetEvent('step',dx,dz,cam.yaw)
  const {sun,close}=daylight
  world.add(scene)
  scene.visible=false
  camera.layers.enable(4)
  for(const light of [sun,close])light.shadow.camera.layers.enable(4)
  const p=new V(),local=()=>p.subVectors(player.pos,ORIGIN)
  const pip=createPip(world,path.ground)
  const friends=new Map(),pool=[]
  const ring=document.createElement('i');ring.id='threadAim';ring.hidden=true
  const weave=$('#weave'),label=weave.querySelector('strong'),oldTitle=weave.title
  let found=false,checkpoint=0,hurt=0,skipUntil=0,hasThread=false,lit=null,returning=false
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
  const kitchenMap=world.environment,roomYaw=world.environmentRotation.y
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
  world.add(street.hemi);street.hemi.intensity=0
  // Direct spill from the same window and crack used by the Cycles bake.
  // Their bounce is already in the probe grid. Local attenuation confines
  // the highlights to the wet boards, spoon and splintered edge.
  const windowLight=new T.PointLight(0xffe2b6,.76,.96,2)
  windowLight.position.set(-.52,.32,1.81)
  const gapLight=new T.PointLight(0xffbe69,.009,.185,2)
  gapLight.position.set(.006,.045,1.641)
  scene.add(windowLight,gapLight)
  const shadow=createSpiderContact(world)
  const startY=ORIGIN.y+.0052
  let indoorPower=null,exterior=false
  function light(){
    const amount=smoothstep(-p.z,-.58,-.16)
    const outside=amount>.01
    if(outside!==exterior){
      exterior=outside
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
    pip.update(dt,ctx,frame,book.caught>=2)
    if(p.z<1.62)roaches.update(dt,frame.actors)
    if(p.y<.6||indoorPower!==null||lit!=='kitchen')light()
    if(p.y<.24){
      water.reflection.scissorTest=false
      water.fit()
      path.update(frame.time,p,camera)
    }
  }
  const launch=new V(),land=new V(.013,.0052,.87)
  const silk=new T.Mesh(new T.CylinderGeometry(.00028,.00036,1,8),new T.MeshStandardMaterial({color:0xffefd0,emissive:0xffdeb0,emissiveIntensity:.68}))
  silk.visible=false;scene.add(silk)
  let firing=0
  function cast(){
    if(weave.hidden||firing||player.mode!=='ground'||net.status!=='online')return
    player.calm();launch.copy(local());firing=.001
    audio.play('thwip');silk.visible=true
  }
  function sling(dt){
    firing+=dt
    const to=new V().lerpVectors(launch,land,Math.min(1,firing/.2))
    silk.position.lerpVectors(launch,to,.5)
    silk.scale.y=to.distanceTo(launch)
    silk.quaternion.setFromUnitVectors(up,to.sub(launch).normalize())
    const t=smoothstep(firing,.2,1.54)
    p.lerpVectors(launch,land,t)
    const arch=Math.sin(Math.PI*t)
    // The held thread pulls taut, then bends at the spider over the stream.
    p.x+=.119*arch;p.y+=.022*arch
    player.pos.copy(p).add(ORIGIN)
    if(t>0){
      silk.position.lerpVectors(p,land,.5)
      silk.scale.y=Math.max(.0005,p.distanceTo(land))
      silk.quaternion.setFromUnitVectors(up,to.subVectors(land,p).normalize())
    }
    player.vel.set(0,0,-.23)
    if(firing>1.54){
      firing=0;player.vel.set(0,0,0);silk.visible=false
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
    weave.title='Use the silk sling to cross the stream'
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
  function event(e,ours){
    if(e.kind==='win'){
      if(ours)earn(25,player.pos)
      if(!found&&p.z>opening-.05&&p.z<.17)toast(ours?'You got the thread!':'A spider chased one off!')
      if(ours&&p.z<.17)hasThread=true
    }
    if(!ours)return
    const d=new V(e.dx,0,e.dz)
    if(e.kind==='bump'){
      damage(1,d)
    }else{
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
        const s=pool.pop()||spiderBody(scene,.7,0)
        dress(s,p.colour);friends.set(id,s)
      }
      const friend=friends.get(id)
      pose(friend,dt,p.pos,p.q,p.vel,p.flight,p.charge,0,{surface:floorAt,grounded:!p.flight})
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
      clue=true;toast('Pounce twice on a roach to steal the thread.',false,2600)
    }
    collect(p,time)
    if(z>opening)checkpoint=0
    if(z<=refuge+.02&&z>=refuge-.08&&player.mode==='ground')checkpoint=1
    if(z<1.635)book.reach(2)
    if(z<.485)book.reach(3)
    if(z<.11)book.reach(4)
    if(z<opening)book.reach(5)
    if(checkpoint)book.reach(6)
    const [next]=letter(p,found,reunited,hasThread)
    if(stage!==next){stage=next;game.trail=next}
    weave.hidden=!(Math.hypot(x-.036,z-1.214)<.062&&!firing)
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
      constrain(sample,p.z+offset.z*(i-1)/22,cookFootprints,true)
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
      constrain(sample,p.z,cookFootprints,true)
      pip.resolve(sample,true)
      camera.position.copy(sample).add(ORIGIN)
      look.lerp(player.pos,1-arm)
    }
    pipeView(p,camera.position,ORIGIN,dt)
  }
  function update(dt){
    const frame=net.streetView(),playing=game.screen==='play'&&net.status==='online'
    local()
    const t=frame.time
    if(playing){
      immunity=Math.max(0,immunity-dt)
      if(!hp&&immunity<1.55)hp=3
      for(const e of frame.events)if(p.z<.16)event(e,e.id===net.me)
      accumulator+=dt
      while(accumulator>=1/120){
        const last=p.z
        if(firing)sling(1/120)
        else{
          target=player.charging?aim(frame.actors):null
          if(player.mode==='ground')player.plan(input,cam.yaw,target)
          player.update(1/120,input,cam.yaw)
          const rise=player.pos.y
          constrain(local(),last,cookFootprints)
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
    if(playing&&steppedOn&&t>skipUntil){
      damage(2,new V(steppedOn.sign,0,0))
    }
    if(playing)story(dt,t)
    ctx.nerve(p.z<.22&&p.z> -1.76?{most:3,left:hp,safe:immunity>0}:null)
    audio.route(p,cam.yaw,playing,t,player.vel.length())
    if(returning){leave();return true}
    hurt=Math.max(0,hurt-dt)
    pose(hero,dt,player.pos,player.orientation,player.vel,firing?.56:player.mode==='air'?player.airTime/Math.max(.02,player.flight):0,player.charge,
      game.wave>0?1:0,{grounded:!firing&&(player.mode==='ground'||player.mode==='push'),push:player.mode==='push',near:player.near,hurt,open:player.open,surface:player.foothold})
    ring.hidden=!player.charging
    if(player.charging){ring.classList.toggle('lock',!!target);pin(ring,target||player.aim,camera,target?.011:.001)}
  }
  // Upload the route materials and prepare the main lens before Play opens.
  const ready=new Set()
  scene.traverse(o=>{
    if(!o.material)return
    for(const m of [].concat(o.material))for(const t of Object.values(m))
      if(t?.isTexture&&!t.isRenderTargetTexture)ready.add(t)
  })
  for(const t of ready)lens.renderer.initTexture(t)
  scene.visible=true
  const meshes=drawables(scene)
  // Reuse the kitchen's offscreen warmup, including the animated shoes,
  // insect rigs and both shadow and reflection material variants.
  await lens.warm(compileView(meshes))
  await lens.rehearse(meshes,[...daylight.lights,street.hemi,windowLight,gapLight],
    scene.background,ctx.pause,{shadows:true})
  water.fit()
  street.stage.visible=garden.visible=false
  path.installed(true)
  return {enter,update,cast,camera,scene:world,root:scene,street,reflection:water.reflection,ground:path.ground,get stage(){return stage},
    idle(dt){surroundings(dt,net.streetView())},
    reflect(){if(p.y<.24)water.reflect(mirrorHidden,path.surfaces,street.stage.visible&&street.road.plane.visible)},
    exposure(){return T.MathUtils.lerp(1.48,1.04,smoothstep(-p.z,-.76,-.22))},
    dispose(){
      path.installed(false)
      ring.remove();shadow.dispose();pip.dispose();street.hemi.removeFromParent()
      roaches.dispose();garden.dispose?.();water.dispose();scene.removeFromParent();disposeScene(scene)
      // disposeScene already releases and clears both scene textures.
      streetMap.dispose()
      path.ground.geometry.dispose();path.grids.forEach(t=>t.dispose())
    }}
}

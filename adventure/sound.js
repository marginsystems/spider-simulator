import {MathUtils} from 'three'
import {leaks,footprint} from './leaks.js'
import {wet} from './street/road.js'

const {smoothstep,lerp,clamp}=MathUtils
const {min,max,sin,cos,hypot}=Math
// Street sound enters through the grille. A turn away shadows the high
// frequencies, while the opening continues to follow the listener in stereo.
export function acoustics(x,z,yaw){
  const d=hypot(x,z-.49)
  const open=1-smoothstep(z,.25,1.62)
  const outside=1-smoothstep(z,.1,.59)
  const maze=smoothstep(x,.23,.39)*smoothstep(-z,1.68,1.88)
  const direct=outside*(1-.77*maze),vent=smoothstep(z,.4,.63)*(1-smoothstep(z,1.56,1.84))
  const dx=-x/max(.002,d),dz=(.49-z)/max(.002,d)
  const front=clamp(.5-.5*(dx*sin(yaw)+dz*cos(yaw)),0,1)
  return {
    gain:lerp(.31*open,.99,outside)*(1-.66*maze),
    hz:lerp(315+open*(220+840*front),17400,direct),
    pan:(dx*cos(yaw)-dz*sin(yaw))*(1-outside)*.78,
    music:1-.64*open-.29*vent+.36*maze,
    vent,maze,open
  }
}

const street=['queue','tap','latte','maps','gary','umbrella','tuesday','rent']
const replies={shoe:['oops','receipt','sole'],home:['clap','legend']}
export function createStreetSound(ctx,master,music,level,tone,hiss){
  const all=ctx.createGain(),port=ctx.createBiquadFilter(),pan=ctx.createStereoPanner(),bus=ctx.createGain()
  port.type='lowpass';port.Q.value=-3
  bus.gain.value=all.gain.value=0
  bus.connect(port).connect(pan).connect(all).connect(master)
  const buffers=new Map(),loading=new Set(),loops=new Map(),retry=new Map()
  let off=false,playing=false,voice,next=0,reactAt=0,lastFoot=0,lastWater=0,wetAt=false
  let pending='',clock=0,phrase=0,beat=0,deck=[],enabled=false
  const counter={shoe:0,home:0}
  const target=(param,value,time=.09)=>param.setTargetAtTime(value,ctx.currentTime,time)
  async function load(id){
    if(off||buffers.has(id)||loading.has(id)||ctx.currentTime<retry.get(id))return
    loading.add(id)
    try{
      const r=await fetch(new URL('sound/'+id+'.mp3',document.baseURI))
      if(!r.ok)throw Error(r.status)
      const buffer=await ctx.decodeAudioData(await r.arrayBuffer())
      if(!off){buffers.set(id,buffer);retry.delete(id)}
    }catch{if(!off)retry.set(id,ctx.currentTime+3)}
    finally{loading.delete(id)}
  }
  function start(id,gain,side=0,loop=false,rate=1){
    const buffer=buffers.get(id)
    if(!buffer||off)return
    const s=ctx.createBufferSource(),volume=ctx.createGain(),ear=ctx.createStereoPanner()
    volume.gain.value=gain;ear.pan.value=side;s.buffer=buffer;s.loop=loop;s.playbackRate.value=rate
    s.connect(volume).connect(ear).connect(bus)
    s.onended=()=>{s.disconnect();volume.disconnect();ear.disconnect();if(voice===s)voice=null}
    s.start()
    return s
  }
  function prepare(){
    if(deck.length===0){
      // The first crossing gets a spider-specific line, then a full deck
      // without repeats. Do not replay it on every reload.
      let first=0
      try{first=Number(localStorage.getItem('spider-voice'))%street.length||0}catch{}
      deck=street.slice(first).concat(street.slice(0,first))
    }
    load(deck[0])
    for(const id in replies)load(replies[id][counter[id]%replies[id].length])
  }
  function silence(){
    if(!enabled)return
    enabled=playing=false
    target(all.gain,0,.045);target(music.gain,level)
    voice?.stop(ctx.currentTime+.08);voice=null;pending=''
  }
  function event(kind,dx=0,dz=0,yaw=0){
    if(!playing)return
    const now=ctx.currentTime
    if(kind==='step'){
      const d=hypot(dx,dz)
      if(now-lastFoot>.095&&d<1.3){
        start('step',.48/(1+14*d*d),.85*(dx*cos(yaw)-dz*sin(yaw))/max(.05,d),false,.88+Math.random()*.21)
        lastFoot=now
      }
    }else if(kind==='scuttle'){
      // A short dry scrape and uneven footfalls from the nearby shell.
      const v=.115*max(0,1-hypot(dx,dz)/.21)
      if(v>0){
        hiss({f0:2950,f1:980,d:.114,v:v*.68,to:all})
        for(const dt of [0,.022,.061,.077,.108,.15]){
          hiss({f0:4650-7500*dt,f1:1850,d:.022,v,t:now+dt,to:all})
        }
      }
    }else if(kind==='shell'){
      hiss({f0:3100,f1:540,d:.081,v:.19,to:all})
      tone({f:235,f1:102,d:.068,v:.12,to:all})
    }else if(kind in replies&&now>=reactAt){
      pending=kind;reactAt=now+9;next=now+.42
    }
  }
  function update(p,yaw,run,t,speed){
    if(!p||!run){silence();return}
    const now=ctx.currentTime,{x,y,z}=p
    const a=acoustics(x,z,yaw)
    if(!enabled){
      enabled=true
      for(const id of ['city','chatter','step','splash'])load(id)
      prepare();target(all.gain,1);next=now+1.2;phrase=now+.17
    }
    for(const [id,g] of [['city',.38],['chatter',.19]]){
      if(!buffers.get(id))load(id)
      else if(!loops.has(id))loops.set(id,start(id,g,0,true))
    }
    target(bus.gain,a.gain)
    target(port.frequency,a.hz);target(pan.pan,a.pan)
    target(music.gain,level*a.music*(voice?.56:1),.19)
    playing=z<.57
    if(playing&&z<.15&&now>=next&&!voice){
      const key=pending,id=key?replies[key][counter[key]%replies[key].length]:deck[0]
      if(!buffers.get(id)){
        // A failed download isn't a spoken line. Keep its place across a retry.
        load(id)
      }else{
        voice=start(id,.64,(Math.random()-.5)*.66)
        next=now+buffers.get(id).duration+7+Math.random()*4
        if(key){counter[key]++;pending=''}
        else{
          deck.shift()
          try{localStorage.setItem('spider-voice',String((street.indexOf(id)+1)%street.length))}catch{}
        }
        prepare()
      }
    }
    // Rhythm of condensation, at exactly the same room times as the splashes.
    for(const d of leaks){
      const phase=(t+d.offset)%d.period
      if(phase>=t-clock||t-clock>.18||clock<=0)continue
      const v=.117/(1+48*((x-d.x)**2+(z-d.z)**2))
      if(v>.009){
        tone({f:640,f1:1320,d:.069,v,to:all})
        tone({f:1440,f1:1050,d:.19,v:v*.32,t:now+.035,to:all})
      }
    }
    clock=t
    const w=footprint(x,y,z)||(z<.1&&y<.009&&wet(x,z))
    if(w&&(!wetAt||speed>.023&&now-lastWater>.19)){
      hiss({f0:1800,f1:830,d:.07,v:wetAt?.065:.14,to:all})
      if(!wetAt&&z<.1)start('splash',.14)
      lastWater=now
    }
    wetAt=w
    if(now>=phrase){
      const n=beat++%8
      if(a.vent>.02){
        hiss({f0:207,f1:194,d:2.4,a:.65,v:.048*a.vent,q:3,to:all})
        if(n%2===0)tone({f:[196,293.66,220,246.94][n/2],d:1.44,a:.14,v:.024*a.vent,to:all})
      }
      if(a.maze>.02)tone({f:[659,988,784,587,880,784,494,659][n],d:.77,v:.036*a.maze,to:all})
      phrase=now+(a.maze>.2?.38:.81)
    }
  }
  return {event,update,silence,dispose(){
    off=true;silence()
    for(const l of loops.values())l.stop()
    all.disconnect();buffers.clear();loops.clear();retry.clear()
  }}
}

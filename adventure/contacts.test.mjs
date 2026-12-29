import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {constrain,hemCrossed,inDrain,letter} from './travel.js'
import {streetPose,readStreet} from '../src/net/crossing.js'
import {pack,unpack} from '../src/net/track.js'
import {createFeet,home,solid} from '../src/cook/plan.js'
import {ORIGIN} from './world.js'

// Somebody at breakfast, as they stand between two strikes.
const cook=createFeet()
cook.put(home({x:0},{}))
const shoes=solid(cook.feet).map(f=>({...f,x:f.x-ORIGIN.x,z:f.z-ORIGIN.z}))

function step(p,x,z){
  const last=p.z
  p.x+=x;p.z+=z
  constrain(p,last,shoes)
  return hemCrossed(p,last)
}
test('The towel only catches a spider walking onto its leading hem',()=>{
  const p=new Vector3(.145,.0052,2.23)
  for(let i=0;i<210;i++)assert(!step(p,0,.0015))
  assert.ok(p.z>2.5)
  for(let i=0;i<100;i++)assert(!step(p,-.00145,0))
  assert(Math.abs(p.x)<1e-6)
  for(let i=0;i<200;i++)assert(!step(p,0,-.001))
  assert(p.z>2.35&&p.z<2.37)
  assert(!step(p,0,.001))
  p.set(.05,.0052,2.268)
  assert(step(p,0,.002))
})
test('Walk the back of the room along both sides and across the old width limit',()=>{
  for(const sign of [-1,1]){
    const p=new Vector3(sign*.15,.0052,2.27)
    for(let i=0;i<1900;i++)step(p,0,.0016)
    assert(p.z>5.12&&p.z<5.145)
    for(let i=0;i<1600;i++)step(p,sign*.0016,0)
    assert(sign<0?p.x< -2.15:p.x>1.27)
    assert.equal(letter(p,false,false,false).length,1)
  }
})
test('Fast contacts stay outside the lathed chair, table foot and bobbin',()=>{
  for(const [x,z,r] of [[-.204,1.944,.022],[-.77,2.011,.022],[.32,2.47,.035],[.036,1.214,.006]]){
    const p=new Vector3(x,.0052,z+.104)
    let nearest=1
    for(let i=0;i<40;i++){
      step(p,0,-.009)
      // A tilted bobbin deflects a glancing spider around its end.
      nearest=Math.min(nearest,Math.hypot(p.x-x,p.z-z))
    }
    assert(nearest>=r+.008&&nearest<r+.016,'closest contact at '+[x,z,nearest])
  }
})
test('Walk up to both slippers and trouser legs without entering the cloth',()=>{
  assert.equal(shoes.length,4)
  for(const foot of shoes){
    // Slippers are met at the toes, where the leg above them is not in the way.
    const c=Math.cos(foot.yaw),s=Math.sin(foot.yaw),toes=foot.halfLength>.12?.07:0
    const x=foot.x-s*toes,z=foot.z-c*toes
    const p=new Vector3(x+c*.09,.0052,z-s*.09)
    for(let i=0;i<80;i++)step(p,-c*.0015,s*.0015)
    const d=(p.x-x)*c-(p.z-z)*s
    assert(d>=foot.halfWidth+.01&&d<foot.halfWidth+.014,'stopped at '+d+' of '+foot.halfWidth)
  }
})
test('Use the side beam, move into the stream and reach the garden off the centre line',()=>{
  const p=new Vector3(0,.0052,1.45)
  for(let i=0;i<90;i++)step(p,-.002,0)
  assert(p.x<-.16)
  for(let i=0;i<182;i++)step(p,.002,0)
  assert(p.x>.16)
  for(let i=0;i<520;i++)step(p,0,-.002)
  assert(p.z<.45)
  assert(!inDrain(new Vector3(.71,0,-.5)))
  assert(inDrain(new Vector3(1.59,0,-.5)))
})
test('The 16-value network packet preserves the entire floor and both street edges',()=>{
  const base={t:100,mode:'ground',q:[0,0,0,1],flight:0,crouch:0,ready:0,here:true,score:0,run:2,colour:1}
  for(const at of [[-2.163,.0052,5.134],[1.28,.0052,2.24],[-1.56,.0052,-.58],[1.56,.0052,-2.1]]){
    const encoded=pack({...base,...streetPose(at,9,false)})
    assert.equal(encoded.length,16)
    const p=readStreet(unpack(encoded,100))
    assert.equal(p.seq,9)
    assert(p.at.every((x,i)=>Math.abs(x-at[i])<.000015))
  }
})

test('A return visit remembers the reunion at the far curb',()=>{
  const home={x:.139,z:-1.82}
  assert.deepEqual(letter(home,false,false,false),['home'])
  assert.deepEqual(letter(home,false,true,false),['reunion'])
  assert.deepEqual(letter(home,true,false,false),['reunion'])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {createScuttle} from './pip.js'
import {NEST,DEN,resolveNest} from './nest.js'
import {ORIGIN} from './world.js'

const plane={raycastFirst(ray){
  return {point:new Vector3(ray.origin.x,ORIGIN.y,ray.origin.z)}
}}

for(const fps of [20,60,120])test('Pip waves twice, backs into the left retreat and stays at '+fps+' Hz',()=>{
  const pip=createScuttle(plane),p=new Vector3()
  for(let i=0;i<fps*24&&!pip.arrived;i++)pip.step(1/fps,7)
  assert(pip.arrived)
  pip.settle()
  let n=0,phase=false,prev=NEST.z
  for(let i=0;i<fps*8;i++){
    pip.step(1/fps,0)
    pip.settle()
    p.subVectors(pip.pos,ORIGIN)
    if(pip.wave>.8&&!phase)n++
    phase=pip.wave>.8
    assert(p.z<=prev+1e-7&&prev-p.z<=.10/fps,'smooth backward retreat')
    if(p.z< -1.858)assert(Math.abs(p.x-DEN.x)<.001)
    prev=p.z
  }
  assert.equal(n,2)
  assert(p.distanceTo(DEN)<.00001)
  assert.equal(pip.velocity.length(),0)
  assert(new Vector3(0,0,1).applyQuaternion(pip.orientation).z>.99)
  for(let i=0;i<fps*3;i++)pip.step(1/fps,6)
  assert(p.subVectors(pip.pos,ORIGIN).distanceTo(DEN)<.00001)
})

test('The reunion trigger is reachable from the crosswalk and neither dome admits a spider or lens',()=>{
  const p=new Vector3(.09,.0052,-1.82)
  const start=p.clone()
  resolveNest(p,NEST)
  assert(p.equals(start)&&p.distanceTo(NEST)<.061)
  for(const camera of [false,true]){
    for(const x of [.124,.166]){
      p.set(x,.005,-1.812)
      for(let i=0;i<90;i++){
        p.z-=.002;resolveNest(p,DEN,camera)
        assert(p.z> -1.86)
      }
      p.set(x,.01,-1.962)
      for(let i=0;i<80;i++){
        p.z+=.002;resolveNest(p,DEN,camera)
        assert(p.z< -1.91)
      }
    }
  }
})

test('Pip has a finite footprint, including a direct overlap and a sliding contact',()=>{
  const p=NEST.clone()
  resolveNest(p,NEST)
  assert(p.distanceTo(NEST)>.022)
  p.set(.08,.005,-1.83)
  for(let i=0;i<100;i++){
    p.x+=.0015;resolveNest(p,NEST)
    assert(p.distanceTo(NEST)>.022&&p.z> -1.85)
  }
  assert(p.x>.19)
  p.set(.145,.066,-1.88)
  const high=p.clone()
  resolveNest(p,DEN,true)
  assert(p.equals(high))
})

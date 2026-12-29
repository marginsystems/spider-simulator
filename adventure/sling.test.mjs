import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {ORIGIN} from './world.js'
import {createSling,CAST,ARRIVE} from './sling.js'

test('the cast follows a moving foot, takes tension at the boards and releases before touchdown',()=>{
  const scene=new Group(),root=new Group(),tail=new Group()
  scene.position.copy(ORIGIN)
  root.position.copy(ORIGIN).add(new Vector3(.015,.0052,1.23))
  root.rotation.y=Math.PI
  root.scale.setScalar(.001)
  root.add(tail)
  const legs=[1,-1].map(side=>{
    const foot=new Group()
    root.add(foot)
    foot.position.set(7*side,-4,14)
    return {bones:[null,null,foot],bone:[0,0,4]}
  })
  const land=new Vector3(.013,.0052,.87),spinneret=new Vector3(0,.3,-12)
  const sling=createSling(scene,{root,legs,tail,spinneret},land)
  const [mesh]=scene.children
  const {from,to,look}=mesh.geometry.attributes
  const near=(attr,p)=>assert.ok(new Vector3().fromBufferAttribute(attr,0).distanceTo(p)<1e-6)
  const grip=()=>legs[0].bones[2].localToWorld(new Vector3(0,3.84,0))
  assert.equal(mesh.visible,false)
  sling.start()
  sling.update(CAST/2)
  assert.equal(mesh.visible,true)
  near(from,grip())
  assert.ok(to.getY(0)>from.getY(0)&&look.getX(0)<0)
  const anchor=land.clone().setY(.0001).add(ORIGIN)
  for(const t of [CAST,.51,.91,1.3]){
    root.position.z-=.05
    legs[0].bones[2].position.y+=.7
    sling.update(t)
    near(from,grip())
    near(to,anchor)
    assert.ok(look.getX(0)>0 && look.getY(0)>0 && look.getY(0)<1 && look.getW(0)<.0001)
  }
  for(const t of [ARRIVE-.05,0]){
    sling.update(t)
    assert.equal(mesh.visible,false)
  }
  root.rotation.y=0
  sling.start()
  sling.update(CAST)
  near(from,tail.localToWorld(spinneret.clone()))
  near(to,anchor)
})

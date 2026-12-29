import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {crowd} from './street/crowd.js'
import {footfalls,sampleWalker} from './street/footfalls.js'
import {itinerary} from './street/traffic.js'
import soles from './street/soles.json' with {type:'json'}
import {cookFootprints,poseCook} from './cook.js'
import {ORIGIN} from './world.js'

async function data(name) {
  const b=await readFile(new URL('static/street/'+name,import.meta.url))
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
}
async function fixtures(t) {
  for(const [key,value] of Object.entries({
    self:globalThis,createImageBitmap:async()=>({width:1024,height:1024,close(){}})
  })){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
    globalThis[key]=value
  }
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const load=async name=>(await loader.parseAsync(await data(name+'.glb'),'')).scene
  return Promise.all([load('civilians'),load('footwear')])
}
const point=new T.Vector3(), expected=new T.Vector3()
const rest=new T.Vector3(), weighted=new T.Vector3(), transform=new T.Matrix4()

function paletteFor(part){
  const read=(material,source)=>{
    const shader={vertexShader:source.vertexShader,fragmentShader:source.fragmentShader,uniforms:{}}
    material.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/mat4 pose=/)
    assert.match(shader.vertexShader,/transformed=\(pose\*vec4\(transformed,1\.\)\)\.xyz/)
    return shader.uniforms.walkPose.value
  }
  const palette=read(part.material,T.ShaderLib.standard)
  assert.equal(palette,read(part.customDepthMaterial,T.ShaderLib.depth))
  assert.ok(palette.length<=39*16)
  return palette
}

test('walkers draw both shoes and a complete posed body on the translated street',async t=>{
  const [cast,shoes]=await fixtures(t)
  const stage=new T.Group(),scene=new T.Scene(),eye=new T.PerspectiveCamera(58,1.8,.001,100)
  const walkers=crowd(stage,cast,await data('walk.bin'),null,{splash(){}},shoes)
  stage.position.copy(ORIGIN)
  scene.add(stage)
  scene.updateMatrixWorld(true)
  const seen=new Set()
  for(const time of [0,.182,1.32,3.09,6.9,12.2]){
    eye.position.copy(ORIGIN).add(new T.Vector3(0,.05,.3))
    eye.lookAt(ORIGIN.clone().add(new T.Vector3(0,.015,-1)))
    walkers.advance(time,new T.Vector3())
    walkers.present(eye)
    scene.updateMatrixWorld(true)
    let count=0
    for(const actor of stage.children.filter(k=>k.name==='man'||k.name==='woman')){
      count++
      seen.add(actor.name)
      let low=Infinity, high=-Infinity, soles=0, contacts=0
      const parts=new Set()
      actor.traverseVisible(o=>{
        if(o.name==='Sole contact'){
          contacts++
          assert.ok(Math.abs(o.getWorldPosition(point).y-ORIGIN.y-.00018)<1e-6)
        }
        if(!o.isMesh||!o.name.endsWith(' posed'))return
        assert.ok(!o.isSkinnedMesh && o.castShadow && o.receiveShadow)
        const name=o.name.slice(0,-6),source=actor.getObjectByName(name)
        parts.add(name)
        const {attributes,index,drawRange}=o.geometry
        const palette=attributes.walkJoints && paletteFor(o)
        assert.equal(attributes.position.usage,T.StaticDrawUsage)
        if(name==='Footwear')soles++
        const end=Math.min(index.count,drawRange.start+drawRange.count)
        for(let j=drawRange.start;j<end;j+=name==='Footwear'?1:31){
          const i=index.getX(j)
          point.fromBufferAttribute(attributes.position,i)
          if(palette){
            rest.copy(point)
            point.set(0,0,0)
            for(let k=0;k<4;k++){
              const slot=attributes.walkJoints.getComponent(i,k)
              const weight=attributes.walkWeights.getComponent(i,k)
              transform.fromArray(palette,slot*16)
              point.addScaledVector(weighted.copy(rest).applyMatrix4(transform),weight)
            }
          }
          point.applyMatrix4(o.matrixWorld)
          if(name==='Footwear')low=Math.min(low,point.y-ORIGIN.y)
          if(name==='Head')high=Math.max(high,point.y-ORIGIN.y)
          if(j%31===0){
            source.getVertexPosition(i,expected).applyMatrix4(source.matrixWorld)
            if(point.distanceTo(expected)>1e-5)assert.fail('Pose mismatch on '+name)
          }
        }
      })
      for(const name of ['Head','Eyes','Hands','Shirt','Trousers'])assert.ok(parts.has(name),name)
      assert.equal(soles,2)
      assert.equal(contacts,2)
      assert.ok(high>1.45 && high<2.1,'head height '+high)
      assert.ok(Math.abs(low)<.001,'sole gap '+low)
    }
    assert.ok(count>=2)
  }
  assert.equal(seen.size,2)
})

test('a planted scan hits once across a dropped frame, while jumping and respawning remain safe',()=>{
  const actor={walker:0,style:1,size:.89,route:itinerary(0,0,.89),poses:soles.woman[1],feet:[{},{}]}
  const steps=footfalls([actor])
  const at=(t,x,z,y=.0052)=>{
    sampleWalker(actor,actor,t)
    return steps.advance(t,{x,y,z})
  }
  let mid=0
  for(;mid<8;mid+=.01){
    sampleWalker(actor,actor,mid)
    if(actor.feet[0].length>.09 && actor.feet[0].lift<.001)break
  }
  assert.ok(mid<8)
  const {x,z}=actor.feet[0]
  assert.equal(at(mid-.06,x,z-.09),false)
  const swept=at(mid+.06,x,z+.09)
  assert.ok(swept && swept.impactTime<mid+.06 && swept.impactTime>mid-.06)
  assert.equal(swept.foot,0)
  assert.equal(swept.lane,0)
  assert.ok(swept.lift<.01)
  assert.equal(at(mid+.12,x,z),false)
  steps.resetContacts()
  assert.equal(at(mid-.06,x,z-.09,.03),false)
  assert.equal(at(mid+.06,x,z+.09,.03),false)
  steps.resetContacts()
  assert.equal(at(mid-.06,x,z-.09),false)
  steps.resetContacts()
  assert.equal(at(mid+.06,x,z+.09),false)
  steps.resetContacts()
  assert.ok(at(mid,x,z))
  assert.equal(at(mid+.01,x,z),false)
})

test('fitted cook shoes and shadows match the two collision footprints during a swat',async t=>{
  const [cast,scans]=await fixtures(t),swatter={}
  const {model,update}=poseCook(cast,null,swatter,scans)
  const footwear=model.getObjectByName('Footwear posed')
  const contacts=model.children.filter(o=>o.name==='Sole contact')
  assert.equal(contacts.length,2)
  for(const visible of [false,true,false]){
    swatter.g={visible}
    update(.34,new T.Vector3())
    model.updateMatrixWorld(true)
    const positions=footwear.geometry.attributes.position
    for(const [side,foot] of cookFootprints.entries()){
      contacts[side].getWorldPosition(point).sub(ORIGIN)
      assert.ok(Math.hypot(point.x-foot.x,point.z-foot.z)<1e-6)
      let low=Infinity
      for(let i=side*positions.count/2;i<(side+1)*positions.count/2;i++){
        point.fromBufferAttribute(positions,i).applyMatrix4(footwear.matrixWorld).sub(ORIGIN)
        low=Math.min(low,point.y)
        const x=point.x-foot.x,z=point.z-foot.z
        const c=Math.cos(foot.yaw),s=Math.sin(foot.yaw)
        assert.ok(Math.abs(x*c-z*s)<=foot.halfWidth+.0001)
        assert.ok(Math.abs(x*s+z*c)<=foot.halfLength+.0001)
        assert.ok(point.y<=foot.height+.0001)
      }
      assert.ok(Math.abs(low)<.00001)
    }
  }
})

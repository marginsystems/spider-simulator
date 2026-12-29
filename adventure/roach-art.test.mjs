import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {createRoachArt} from './roach-art.js'
import {createRaid} from './raiders.mjs'
import {ORIGIN} from './world.js'

test('both visible shell meshes follow the shipped rig in the translated street',async t=>{
  const bytes=await readFile(new URL('./static/street/roach.glb',import.meta.url))
  const baseURI='https://example.invalid/game/'
  const readBlob=globalThis.fetch
  const fetch=async url=>{
    if(String(url).startsWith('blob:'))return readBlob(url)
    assert.equal(url,baseURI+'street/roach.glb')
    return new Response(bytes)
  }
  for(const [key,value] of Object.entries({self:globalThis,document:{baseURI},fetch,
    createImageBitmap:async()=>({width:1024,height:1024,close(){}})})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
    globalThis[key]=value
  }
  const stage=new T.Group(), scene=new T.Scene(), art=createRoachArt(stage)
  await art.ready
  const {actors}=createRaid(), camera=new T.PerspectiveCamera(58,1.8,.001,10)
  stage.position.copy(ORIGIN)
  scene.add(stage)
  // Simulate the warm-up, which requests bounds before any active patrol.
  stage.traverse(o=>{if(o.name.endsWith(' posed'))o.geometry.computeBoundingSphere()})
  const p=new T.Vector3(), expected=new T.Vector3(), bounds=new T.Box3()
  const disposed=new Set()
  for(let tick=0;tick<12;tick++){
    for(const actor of actors){
      actor.yaw+=.45
      actor.speed=.09
      actor.x+=.001
    }
    art.update(1/60,actors)
    scene.updateMatrixWorld(true)
    for(const [index,actor] of actors.entries()){
      const root=stage.getObjectByName('Crumb raider '+(index+1))
      const rig=root.getObjectByProperty('isSkinnedMesh',true)
      let mesh
      root.traverseVisible(o=>{if(o.name.endsWith(' posed'))mesh=o})
      assert.ok(mesh && !mesh.isSkinnedMesh && mesh.castShadow && mesh.receiveShadow)
      if(!tick)mesh.geometry.addEventListener('dispose',()=>disposed.add(mesh))
      const {geometry:g,material:m}=mesh
      assert.ok(m.map && m.normalMap && m.roughnessMap && m.visible && m.opacity===1)
      assert.equal(g.index.count,88362)
      const center=root.getWorldPosition(new T.Vector3())
      camera.position.copy(center).add(new T.Vector3(0,.045,.1))
      camera.lookAt(center)
      camera.updateMatrixWorld()
      const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      assert.ok(frustum.intersectsObject(mesh))
      bounds.makeEmpty()
      for(let i=0;i<g.attributes.position.count;i+=17){
        rig.getVertexPosition(i,expected).applyMatrix4(rig.matrixWorld)
        p.fromBufferAttribute(g.attributes.position,i)
        assert.ok(g.boundingSphere.containsPoint(p))
        p.applyMatrix4(mesh.matrixWorld)
        if(p.distanceTo(expected)>.00001)assert.fail('street transform applied twice')
        bounds.expandByPoint(p.sub(center))
        assert.equal(g.attributes.tangent.getW(i),rig.geometry.attributes.tangent.getW(i))
      }
      assert.ok(bounds.min.y>-.0001 && bounds.min.y<.002 && bounds.max.y>.008)
      assert.ok(bounds.max.x>.011 && bounds.min.x<-.011)
    }
  }
  actors[0].visible=false
  art.update(.01,actors)
  assert.equal(stage.getObjectByName('Crumb raider 1').visible,false)
  art.dispose()
  assert.equal(disposed.size,2)
  assert.equal(stage.children.length,0)
})

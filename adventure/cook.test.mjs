import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {poseCook} from './cook.js'

test('the cook, including both hands, follows the loaded rig in the kitchen',async t=>{
  for(const [key,value] of Object.entries({self:globalThis,createImageBitmap:async()=>({width:1024,height:1024,close(){}})})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
    globalThis[key]=value
  }
  const bytes=await readFile(new URL('static/street/civilians.glb',import.meta.url))
  const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  const swatter={}
  const {model,update}=poseCook(scene,null,swatter)
  const a=new T.Vector3(),b=new T.Vector3()
  for(const live of [false,true,false]){
    swatter.g={visible:live}
    update(.34,new T.Vector3(.44,.0052,-.44))
    model.updateMatrixWorld(true)
    for(const name of ['Shirt','Footwear','Head','Hands','Trousers']){
      const source=model.getObjectByName(name),drawn=model.getObjectByName(name+' posed')
      assert.ok(drawn.visible&&!source.visible)
      const attr=drawn.geometry.attributes.position
      for(let i=0;i<attr.count;i+=7){
        source.getVertexPosition(i,a).applyMatrix4(source.matrixWorld)
        b.fromBufferAttribute(attr,i).applyMatrix4(drawn.matrixWorld)
        assert(a.distanceTo(b)<1e-6,name+' vertex '+i+' at '+b.toArray()+' expected '+a.toArray())
      }
    }
  }
})

import {jobs} from './heavy.js'

// Long sums are done beside the game, by a worker that is there only as long
// as there is work. Where none can be had they are done here, all in one go.
let worker=null,count=0
const asked=new Map()
function lost(){
  worker?.terminate();worker=null
  for(const {reject} of asked.values())reject(new Error('The worker stopped'))
  asked.clear()
}
async function hire(){
  const {default:Builder}=await import('./builder.js?worker&inline')
  if(worker)return
  worker=new Builder()
  worker.onerror=worker.onmessageerror=lost
  worker.onmessage=({data:{id,done,why}})=>{
    const job=asked.get(id)
    asked.delete(id)
    if(!asked.size){worker.terminate();worker=null}
    if(why)job?.reject(new Error(why))
    else job?.resolve(done)
  }
}
export async function aside(job,parts){
  if(typeof Worker!=='undefined')try {
    if(!worker)await hire()
    return await new Promise((resolve,reject)=>{
      const id=++count
      asked.set(id,{resolve,reject})
      worker.postMessage({id,job,parts})
    })
  } catch(e){console.info('Built in place instead:',e.message)}
  return jobs[job](parts)[0]
}

import {jobs} from './heavy.ts'
import type {Reply} from './builder.ts'
import type {Asks, Gives, Job} from './heavy.ts'

interface Asked {
  resolve(done: Gives[Job] | PromiseLike<Gives[Job]>): void
  reject(why: Error): void
}

let worker: Worker | null = null,
  count = 0
const asked = new Map<number, Asked>()
function lost() {
  worker?.terminate()
  worker = null
  for (const {reject} of asked.values()) reject(new Error('The worker stopped'))
  asked.clear()
}
async function hire() {
  const {default: Builder} = await import('./builder.ts?worker&inline')
  if (worker) return
  worker = new Builder()
  worker.onerror = worker.onmessageerror = lost
  worker.onmessage = ({data: {id, done, why}}: MessageEvent<Reply<Job>>) => {
    const job = asked.get(id)
    asked.delete(id)
    if (!asked.size) {
      worker!.terminate()
      worker = null
    }
    if (why) job?.reject(new Error(why))
    else job?.resolve(done!)
  }
}
export async function aside<J extends Job>(job: J, parts: Asks[J]): Promise<Gives[J]> {
  if (typeof Worker !== 'undefined')
    try {
      if (!worker) await hire()
      return await new Promise<Gives[J]>((resolve, reject) => {
        const id = ++count
        asked.set(id, {resolve, reject})
        worker!.postMessage({id, job, parts})
      })
    } catch (e) {
      console.info('Built in place instead:', (e as Error).message)
    }
  return jobs[job](parts)[0]
}

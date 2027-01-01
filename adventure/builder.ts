import {jobs} from './heavy.ts'
import type {Asks, Gives, Job} from './heavy.ts'

export type Errand<J extends Job> = {id: number; job: J; parts: Asks[J]}
export type Reply<J extends Job> = {id: number; done?: Gives[J]; why?: string}
declare function postMessage(reply: Reply<Job>, give?: ArrayBuffer[]): void

onmessage = <J extends Job>({data: {id, job, parts}}: MessageEvent<Errand<J>>) => {
  try {
    const [done, give] = jobs[job](parts)
    postMessage({id, done}, give)
  } catch (e) {
    postMessage({id, why: (e as Error).message})
  }
}

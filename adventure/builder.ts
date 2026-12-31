// @ts-nocheck
import {jobs} from './heavy.ts'

onmessage = ({data: {id, job, parts}}) => {
  try {
    const [done, give] = jobs[job](parts)
    postMessage({id, done}, give)
  } catch (e) {
    postMessage({id, why: e.message})
  }
}

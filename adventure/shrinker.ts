import {shrink} from './shrink.ts'
import type {Order, Shrunk} from './shrink.ts'

declare function postMessage(reply: Shrunk, give?: ImageBitmap[]): void

onmessage = async ({data}: MessageEvent<Order>) => {
  try {
    const image = await shrink(data)
    postMessage({image}, [image])
  } catch (e) {
    postMessage({why: (e as Error).message})
  }
}

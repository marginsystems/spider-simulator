// @ts-nocheck
import * as T from 'three'
import {unpack} from './pictures.ts'
import {PHONE} from './phone.ts'
export function createSky(
  renderer,
  file,
  {
    decode = unpack,
    createCanvas = () => document.createElement('canvas'),
    makeCube = size => new T.WebGLCubeRenderTarget(size, {depthBuffer: false}),
  } = {},
) {
  let cube = null,
    resets = 0,
    full = -1,
    disposed = false,
    pending = null
  const onRestored = () => {
    resets++
  }
  renderer?.domElement?.addEventListener?.('webglcontextrestored', onRestored)
  async function upload(turn) {
    const b = await decode(file)
    if (disposed || turn !== resets) {
      b?.close?.()
      return
    }
    cube ||= makeCube(PHONE ? b.width / 4 : b.height)
    const canvas = createCanvas()
    canvas.width = b.width
    canvas.height = b.height
    canvas.getContext('2d').drawImage(b, 0, 0)
    b.close?.()
    const panorama = Object.assign(new T.CanvasTexture(canvas), {
      mapping: T.EquirectangularReflectionMapping,
      colorSpace: T.SRGBColorSpace,
    })
    cube.fromEquirectangularTexture(renderer, panorama)
    panorama.dispose()
    canvas.width = canvas.height = 0
    full = turn
  }
  return {
    get texture() {
      return cube?.texture ?? null
    },
    async fill() {
      while (!disposed && full !== resets) {
        if (pending?.turn !== resets) pending = {turn: resets, work: upload(resets)}
        const job = pending
        try {
          await job.work
        } finally {
          if (pending === job) pending = null
        }
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      renderer?.domElement?.removeEventListener?.('webglcontextrestored', onRestored)
      cube?.dispose()
      cube = null
    },
  }
}

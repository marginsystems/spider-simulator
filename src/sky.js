// The sky outside the window. It is packed as one wide panorama and drawn as a cube. Only the cube stays
// on the graphics card: left to itself three.js keeps the panorama there too, and a depth buffer for
// every side of the cube that nothing ever reads, together 139 MB.
import * as T from 'three'
import {unpack} from './pictures.js'
import {PHONE} from './phone.js'
export function createSky(renderer, file, {decode = unpack, createCanvas = () => document.createElement('canvas'), makeCube = size => new T.WebGLCubeRenderTarget(size, {depthBuffer: false})} = {}) {
  let cube = null, resets = 0, full = -1, disposed = false, pending = null
  const onRestored = () => { resets++ }
  renderer?.domElement?.addEventListener?.('webglcontextrestored', onRestored)
  // Both the shader warm-up and the texture uploader need this same cube.
  async function upload(turn) {
    // The same 4096-wide panorama everywhere. Four 90° faces span its full width on phones.
    const b = await decode(file)
    if (disposed || turn !== resets) { b?.close?.(); return }
    cube ||= makeCube(PHONE ? b.width / 4 : b.height)
    // Bitmaps cannot be flipped on upload, a canvas can.
    const canvas = createCanvas(); canvas.width = b.width; canvas.height = b.height; canvas.getContext('2d').drawImage(b, 0, 0); b.close?.()
    const panorama = Object.assign(new T.CanvasTexture(canvas), {mapping: T.EquirectangularReflectionMapping, colorSpace: T.SRGBColorSpace})
    cube.fromEquirectangularTexture(renderer, panorama); panorama.dispose(); canvas.width = canvas.height = 0; full = turn
  }
  return {
    get texture() { return cube?.texture ?? null },
    async fill() {
      while (!disposed && full !== resets) {
        if (pending?.turn !== resets) pending = {turn: resets, work: upload(resets)}
        const job = pending
        try { await job.work } finally { if (pending === job) pending = null }
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      renderer?.domElement?.removeEventListener?.('webglcontextrestored', onRestored)
      cube?.dispose()
      cube = null
    }
  }
}

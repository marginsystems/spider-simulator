// The sky outside the window. It is packed as one wide panorama and drawn as a cube. Only the cube stays
// on the graphics card: left to itself three.js keeps the panorama there too, and a depth buffer for
// every side of the cube that nothing ever reads, together 139 MB.
import * as T from 'three'
export function createSky(renderer, bitmap) {
  // Bitmaps cannot be flipped on upload, a canvas can. It stays in memory for after a graphics reset.
  const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height
  canvas.getContext('2d').drawImage(bitmap, 0, 0); bitmap.close()
  const panorama = Object.assign(new T.CanvasTexture(canvas), {mapping: T.EquirectangularReflectionMapping, colorSpace: T.SRGBColorSpace})
  const cube = new T.WebGLCubeRenderTarget(canvas.height, {depthBuffer: false})
  return {texture: cube.texture, fill() { cube.fromEquirectangularTexture(renderer, panorama); panorama.dispose() }}
}

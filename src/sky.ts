import * as T from 'three'
import {unpack} from './pictures.ts'
import {PHONE} from './phone.ts'

interface Canvas {
  width: number
  height: number
  getContext(kind: '2d'): Pick<CanvasRenderingContext2D, 'drawImage'> | null
}
interface Cube {
  texture: T.Texture
  fromEquirectangularTexture(renderer: T.WebGLRenderer, panorama: T.Texture): void
  dispose(): void
}
interface SkyTools {
  decode?: (file: Blob) => Promise<ImageBitmap>
  createCanvas?: () => Canvas
  makeCube?: (size: number) => Cube
}

export function createSky(
  renderer: {domElement: EventTarget},
  file: Blob | null,
  {
    decode = unpack,
    createCanvas = () => document.createElement('canvas'),
    makeCube = size => new T.WebGLCubeRenderTarget(size, {depthBuffer: false}),
  }: SkyTools = {},
) {
  let cube: Cube | null = null,
    resets = 0,
    full = -1,
    disposed = false,
    pending: {turn: number; work: Promise<void>} | null = null
  const onRestored = () => {
    resets++
  }
  renderer?.domElement?.addEventListener?.('webglcontextrestored', onRestored)
  async function upload(turn: number) {
    const b = await decode(file!)
    if (disposed || turn !== resets) {
      b?.close?.()
      return
    }
    cube ||= makeCube(PHONE ? b.width / 4 : b.height)
    const canvas = createCanvas()
    canvas.width = b.width
    canvas.height = b.height
    canvas.getContext('2d')!.drawImage(b, 0, 0)
    b.close?.()
    const panorama = Object.assign(new T.CanvasTexture(canvas as HTMLCanvasElement), {
      mapping: T.EquirectangularReflectionMapping,
      colorSpace: T.SRGBColorSpace,
    })
    cube.fromEquirectangularTexture(renderer as T.WebGLRenderer, panorama)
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

export type Sky = ReturnType<typeof createSky>

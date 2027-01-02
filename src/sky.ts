import * as T from 'three'
import {flipBitmap, unpack, unpackAside} from './pictures.ts'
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
  decode?: (file: Blob, flip?: boolean) => Promise<ImageBitmap>
  createCanvas?: () => Canvas
  makeCube?: (size: number) => Cube
  direct?: boolean
}

export function createSky(
  renderer: {domElement: EventTarget},
  file: Blob | null,
  {
    decode = (blob: Blob, flip = false) => (PHONE && flip ? unpackAside(blob, true) : unpack(blob, flip)),
    createCanvas = () => document.createElement('canvas'),
    makeCube = size => new T.WebGLCubeRenderTarget(size, {depthBuffer: false}),
    direct = flipBitmap,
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
    const b = await decode(file!, direct)
    if (disposed || turn !== resets) {
      b?.close?.()
      return
    }
    cube ||= makeCube(PHONE ? b.width / 4 : b.height)
    if (direct) {
      const panorama = Object.assign(new T.Texture(b), {
        flipY: false,
        mapping: T.EquirectangularReflectionMapping,
        colorSpace: T.SRGBColorSpace,
        needsUpdate: true,
      })
      try {
        cube.fromEquirectangularTexture(renderer as T.WebGLRenderer, panorama)
      } finally {
        panorama.dispose()
        b?.close?.()
        panorama.image = null
      }
    } else {
      const canvas = createCanvas()
      canvas.width = b.width
      canvas.height = b.height
      canvas.getContext('2d')!.drawImage(b, 0, 0)
      b?.close?.()
      const panorama = Object.assign(new T.CanvasTexture(canvas as HTMLCanvasElement), {
        mapping: T.EquirectangularReflectionMapping,
        colorSpace: T.SRGBColorSpace,
      })
      try {
        cube.fromEquirectangularTexture(renderer as T.WebGLRenderer, panorama)
      } finally {
        panorama.dispose()
        canvas.width = canvas.height = 0
      }
    }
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

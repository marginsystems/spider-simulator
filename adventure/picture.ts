import {FileLoader, Texture, TextureLoader} from 'three'
import type {Loader} from 'three'
import {LOOK} from '../src/phone.ts'

export type Tally = (name: string) => (event: ProgressEvent) => void
export type Pause = () => Promise<void>
export type Rest = () => void | Promise<void>
export type Sent = {sent?: () => void}
export type Closable = Partial<Pick<ImageBitmap, 'close'>> | null | undefined
export type Slot = Texture | {isTexture?: undefined} | null | undefined
export type Resource = {dispose(): void; image?: Closable}
export type Size = [width: number, height: number]
interface PictureOptions {
  flip?: boolean
  size?: Size | null
  whole?: boolean
  tally?: Tally
}

const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent
const old =
  (/^((?!chrome|android).)*safari/i.test(agent) && Number(agent.match(/Version\/(\d+)/)?.[1] ?? 0) < 17) ||
  Number(agent.match(/Firefox\/(\d+)/)?.[1] ?? 98) < 98

export async function picture(
  url: string,
  {flip = false, size = null, whole = false, tally}: PictureOptions = {},
): Promise<Texture> {
  const file = (await (new FileLoader().setResponseType('blob') as Loader).loadAsync(url, tally?.(url))) as Blob
  if (typeof createImageBitmap !== 'undefined' && !old)
    try {
      return await unpacked(file, flip, size, whole)
    } catch (e) {
      console.info('Unpacked in place instead:', (e as Error).message)
    }
  const from = URL.createObjectURL(file)
  try {
    const {image} = (await new TextureLoader().loadAsync(from)) as {image: HTMLImageElement}
    check(image, size)
    return Object.assign(new Texture(), {
      image: LOOK.from && !whole ? halved(image) : image,
      flipY: flip,
      needsUpdate: true,
    })
  } finally {
    URL.revokeObjectURL(from)
  }
}
function check({width, height}: {width: number; height: number}, size: Size | null) {
  if (size && (width !== size[0] || height !== size[1])) throw new Error('Expected a picture of ' + size.join(' by '))
}
function halved(image: HTMLImageElement) {
  const small = document.createElement('canvas')
  small.width = image.width / 2
  small.height = image.height / 2
  const g = small.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(image, 0, 0, small.width, small.height)
  return small
}
async function unpacked(file: Blob, flip: boolean, size: Size | null, whole: boolean) {
  const how: ImageBitmapOptions = {
    imageOrientation: flip ? 'flipY' : 'none',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  }
  let image = await createImageBitmap(file, how)
  try {
    check(image, size)
    if (LOOK.from && !whole) {
      const {width, height} = image,
        full = image
      image = await createImageBitmap(full, {
        ...how,
        imageOrientation: 'none',
        resizeWidth: width / 2,
        resizeHeight: height / 2,
        resizeQuality: 'high',
      })
      full.close()
    }
  } catch (e) {
    image.close()
    throw e
  }
  const texture = Object.assign(new Texture(), {image, flipY: false, needsUpdate: true})
  if (!LOOK.from)
    texture.userData.sent = () => {
      const still = new Image(),
        from = URL.createObjectURL(file)
      still.onload = () => {
        URL.revokeObjectURL(from)
        if (texture.image !== image) return
        texture.image = still
        texture.flipY = flip
        image.close()
      }
      still.src = from
    }
  return texture
}

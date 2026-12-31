// @ts-nocheck
import {FileLoader, Texture, TextureLoader} from 'three'
import {LOOK} from '../src/phone.ts'

const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent
const old =
  (/^((?!chrome|android).)*safari/i.test(agent) && Number(agent.match(/Version\/(\d+)/)?.[1] ?? 0) < 17) ||
  Number(agent.match(/Firefox\/(\d+)/)?.[1] ?? 98) < 98

export async function picture(url, {flip = false, size = null, whole = false, tally} = {}) {
  const file = await new FileLoader().setResponseType('blob').loadAsync(url, tally?.(url))
  if (typeof createImageBitmap !== 'undefined' && !old)
    try {
      return await unpacked(file, flip, size, whole)
    } catch (e) {
      console.info('Unpacked in place instead:', e.message)
    }
  const from = URL.createObjectURL(file)
  try {
    const {image} = await new TextureLoader().loadAsync(from)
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
function check({width, height}, size) {
  if (size && (width !== size[0] || height !== size[1])) throw new Error('Expected a picture of ' + size.join(' by '))
}
function halved(image) {
  const small = document.createElement('canvas')
  small.width = image.width / 2
  small.height = image.height / 2
  const g = small.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(image, 0, 0, small.width, small.height)
  return small
}
async function unpacked(file, flip, size, whole) {
  const how = {imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none'}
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

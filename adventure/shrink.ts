export interface Order {
  file: Blob
  flip: boolean
  most: number
  size: [width: number, height: number] | null
}
export interface Shrunk {
  image?: ImageBitmap
  why?: string
}
export async function shrink({file, flip, most, size}: Order) {
  const how: ImageBitmapOptions = {
      imageOrientation: flip ? 'flipY' : 'none',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    },
    full = await createImageBitmap(file, how),
    {width, height} = full
  let kept = false
  try {
    if (size && (width !== size[0] || height !== size[1])) throw new Error('Expected a picture of ' + size.join(' by '))
    const share = most === Infinity ? 1 : Math.max(2, width / most)
    if (share === 1) {
      kept = true
      return full
    }
    return await createImageBitmap(full, {
      ...how,
      imageOrientation: 'none',
      resizeWidth: width / share,
      resizeHeight: height / share,
      resizeQuality: 'high',
    })
  } finally {
    if (!kept) full.close()
  }
}

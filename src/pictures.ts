// @ts-nocheck
import {CompressedTexture} from 'three'

export const unpack = file => createImageBitmap(file, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})
export const later = {
  load(url, done) {
    done(new CompressedTexture([], 1, 1))
  },
}

export function owner({json, associations}) {
  const found = new Map()
  for (const [o, {textures} = {}] of associations)
    if (o.isCompressedTexture) {
      const {source, extensions} = json.textures[textures]
      found.set(o.source, extensions?.KHR_texture_basisu?.source ?? source)
    }
  return texture => found.get(texture.source)
}
const empty = buffer => {
  if (buffer?.byteLength) buffer.transfer?.(0)
}
export const packed = (texture, file, decode) => ({
  texture,
  file,
  async read() {
    return decode(await this.file.arrayBuffer())
  },
  waste({mipmaps}) {
    for (const m of mipmaps) empty(m.data.buffer)
  },
  place({image, mipmaps, format, type, colorSpace}) {
    if (texture.image?.width > 1 && texture.image.width !== image.width) texture.dispose()
    Object.assign(texture, {
      image,
      mipmaps,
      format,
      type,
      colorSpace: texture.colorSpace || colorSpace,
      needsUpdate: true,
    })
  },
  drop() {
    for (const m of texture.mipmaps) {
      empty(m.data.buffer)
      m.data = null
    }
  },
})
export const plain = (texture, file, decode = unpack) => ({
  texture,
  read() {
    return decode(file)
  },
  waste(bitmap) {
    bitmap.close()
  },
  place(bitmap) {
    texture.image = bitmap
    texture.needsUpdate = true
  },
  drop() {
    texture.image.close()
  },
})

export function createPictures(list, send) {
  let turn = 0,
    last = Promise.resolve()
  return (...how) => {
    const run = all(how[2] ? turn : ++turn, last, ...how)
    last = run.catch(() => {})
    return run
  }
  async function all(mine, before, pause = () => {}, tell = () => {}, some = list, hands = 4) {
    await before
    const left = [...some]
    let line = Promise.resolve(),
      sent = 0
    const put = async (p, fresh) => {
      if (mine !== turn) return p.waste(fresh)
      p.place(fresh)
      send(p.texture)
      p.drop()
      tell(++sent / some.length)
      await pause()
    }
    try {
      await Promise.all(
        Array.from({length: hands}, async () => {
          while (left.length && mine === turn) {
            const p = left.shift(),
              fresh = await p.read()
            await (line = line.then(() => put(p, fresh)))
          }
        }),
      )
    } catch (e) {
      if (mine === turn) {
        turn++
        throw e
      }
    }
    return mine === turn
  }
}

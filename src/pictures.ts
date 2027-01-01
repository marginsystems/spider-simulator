import {CompressedTexture} from 'three'
import type {Emptiable} from './fetch.ts'

export interface Pixels {
  buffer?: Emptiable
}
interface Mipmap {
  data: Pixels | null
}
export interface Unpacked {
  image?: {width: number}
  mipmaps: Mipmap[]
  format?: number
  type?: number
  colorSpace?: string
}
export interface Pictured {
  image?: {width: number}
  mipmaps: Mipmap[]
  colorSpace?: string
  dispose?(): void
}
export interface PackedFile<B> {
  arrayBuffer(): Promise<B>
}
interface Closable {
  close(): void
}
type Fresh = Unpacked | Closable
export interface Picture<X> {
  texture: X
  read(): Promise<Fresh>
  waste(fresh: Fresh): void
  place(fresh: Fresh): void
  drop(): void
}
export type Pause = () => Promise<void> | void
export type Tell = (share: number) => void
type Sending<X> = [pause?: Pause, tell?: Tell, some?: Picture<X>[], hands?: number]
export interface GltfTextures {
  textures: {source?: number; extensions?: {KHR_texture_basisu?: {source: number}}}[]
}
interface Gltf {
  json: GltfTextures
  associations: Iterable<[owner: object, reference: {textures?: number} | undefined]>
}

export const unpack = (file: Blob) => createImageBitmap(file, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})
export const later = {
  load(url: string, done: (texture: CompressedTexture) => void) {
    done(new CompressedTexture([], 1, 1))
  },
}

export function owner({json, associations}: Gltf) {
  const found = new Map<object, number | undefined>()
  for (const [o, {textures} = {}] of associations)
    if ((o as CompressedTexture).isCompressedTexture) {
      const {source, extensions} = json.textures[textures!]
      found.set((o as CompressedTexture).source, extensions?.KHR_texture_basisu?.source ?? source)
    }
  return (texture: {source: object}) => found.get(texture.source)
}
const empty = (buffer?: Emptiable) => {
  if (buffer?.byteLength) buffer.transfer?.(0)
}
export const packed = <X extends Pictured, B>(
  texture: X,
  file: PackedFile<B>,
  decode: (buffer: B) => Promise<Unpacked>,
) => ({
  texture,
  file,
  async read() {
    return decode(await this.file.arrayBuffer())
  },
  waste({mipmaps}: Unpacked) {
    for (const m of mipmaps) empty(m.data!.buffer)
  },
  place({image, mipmaps, format, type, colorSpace}: Unpacked) {
    if ((texture.image?.width as number) > 1 && texture.image!.width !== image!.width) texture.dispose!()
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
      empty(m.data!.buffer)
      m.data = null
    }
  },
})
export const plain = <X extends {image?: Closable; needsUpdate?: boolean}>(
  texture: X,
  file: Blob,
  decode: (file: Blob) => Promise<Closable> = unpack,
) => ({
  texture,
  read() {
    return decode(file)
  },
  waste(bitmap: Closable) {
    bitmap.close()
  },
  place(bitmap: Closable) {
    texture.image = bitmap
    texture.needsUpdate = true
  },
  drop() {
    texture.image!.close()
  },
})

export function createPictures<X>(list: Picture<X>[], send: (texture: X) => void) {
  let turn = 0,
    last: Promise<boolean | void> = Promise.resolve()
  return (...how: Sending<X>) => {
    const run = all(how[2] ? turn : ++turn, last, ...how)
    last = run.catch(() => {})
    return run
  }
  async function all(
    mine: number,
    before: Promise<boolean | void>,
    pause: Pause = () => {},
    tell: Tell = () => {},
    some = list,
    hands = 4,
  ) {
    await before
    const left = [...some]
    let line = Promise.resolve(),
      sent = 0
    const put = async (p: Picture<X>, fresh: Fresh) => {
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
            const p = left.shift()!,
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

export type Pictures = ReturnType<typeof createPictures>

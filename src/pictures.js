// The pictures of the kitchen. They stay packed, about a tenth of their size, and the browser may keep that on disk.
// A few at a time they are unpacked, sent to the graphics card and dropped again. So main memory never holds more than
// a few of them, where all of them would take over 400 MB on a computer. A graphics reset wipes the card: then all go again.
import {CompressedTexture} from 'three'

export const unpack = file => createImageBitmap(file, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})
// Stands in for the texture decoder while a .glb is read, and gives every texture out empty.
export const later = {load(url, done) { done(new CompressedTexture([], 1, 1)) }}

// Where each picture lies in a .glb file, by the texture it belongs to.
export function places(glb, {json, associations}) {
  const data = 20 + new DataView(glb).getUint32(12, true) + 8, found = new Map()
  for (const [o, ref] of associations) if (o.isCompressedTexture && ref.textures !== undefined) {
    const {source, extensions} = json.textures[ref.textures], {byteOffset = 0, byteLength} = json.bufferViews[json.images[extensions?.KHR_texture_basisu?.source ?? source].bufferView]
    found.set(o.source, [data + byteOffset, data + byteOffset + byteLength])
  }
  return found
}
// For one packed texture and for one made of a bitmap: `read` unpacks it, `place` puts that in and `drop` lets it go. What came too late to be used goes to `waste`.
// Emptying a buffer gives its memory back at once. Otherwise the browser lets hundreds of megabytes pile up before it cleans.
const empty = buffer => { if (buffer?.byteLength) buffer.transfer?.(0) }
export const packed = (texture, file, decode) => ({
  texture, async read() { return decode(await file.arrayBuffer()) }, waste({mipmaps}) { for (const m of mipmaps) empty(m.data.buffer) },
  place({image, mipmaps, format, type, colorSpace}) { Object.assign(texture, {image, mipmaps, format, type, colorSpace: texture.colorSpace || colorSpace, needsUpdate: true}) },
  drop() { for (const m of texture.mipmaps) { empty(m.data.buffer); m.data = null } }
})
export const plain = (texture, file, decode = unpack) => ({
  texture, read() { return decode(file) }, waste(bitmap) { bitmap.close() }, place(bitmap) { texture.image = bitmap; texture.needsUpdate = true }, drop() { texture.image.close() }
})

export function createPictures(list, send) {
  let turn = 0, last = Promise.resolve()
  // One goes to the card per `pause`, so the spider keeps moving. After a reset this is called again: that one
  // starts anew once the one before has stopped. True if it got to the end.
  return (...how) => { const run = all(++turn, last, ...how); last = run.catch(() => {}); return run }
  async function all(mine, before, pause = () => {}, tell = () => {}, hands = 4) {
    await before; const left = [...list]; let line = Promise.resolve(), sent = 0
    const put = async (p, fresh) => { if (mine !== turn) return p.waste(fresh); p.place(fresh); send(p.texture); p.drop(); tell(++sent / list.length); await pause() }
    try {
      await Promise.all(Array.from({length: hands}, async () => { while (left.length && mine === turn) { const p = left.shift(), fresh = await p.read(); await (line = line.then(() => put(p, fresh))) } }))
    } catch (e) { if (mine === turn) { turn++; throw e } } // the others need not go on
    return mine === turn
  }
}

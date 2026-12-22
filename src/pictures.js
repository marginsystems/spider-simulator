// The pictures of the kitchen. They stay packed, about a tenth of their size, and the browser may keep that on disk.
// A few at a time they are unpacked, sent to the graphics card and dropped again. So main memory never holds more than
// a few of them, where all of them would take over 400 MB on a computer. A graphics reset wipes the card: then all go again.
import {CompressedTexture} from 'three'

export const unpack = file => createImageBitmap(file, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})
// Stands in for the texture decoder while a .glb is read, and gives every texture out empty.
export const later = {load(url, done) { done(new CompressedTexture([], 1, 1)) }}

// Cuts a .glb file in two: `rest` is the same file without its pictures, `cuts` says where each picture lies in the whole one.
export function split(glb) {
  const size = new DataView(glb).getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, size))), data = 28 + size, kept = []; let length = 0
  const cuts = json.images.map(({bufferView}) => { const v = json.bufferViews[bufferView], from = data + (v.byteOffset || 0), to = from + v.byteLength; v.byteOffset = v.byteLength = 0; return [from, to] })
  for (const view of json.bufferViews) {
    const v = view.extensions?.EXT_meshopt_compression || view; if (v.buffer !== 0 || !v.byteLength) continue
    kept.push([new Uint8Array(glb, data + (v.byteOffset || 0), v.byteLength), length]); v.byteOffset = length; length += v.byteLength + 3 & ~3
  }
  json.buffers[0].byteLength = length
  const text = new TextEncoder().encode(JSON.stringify(json)), pad = -text.length & 3, all = new Uint8Array(28 + text.length + pad + length).fill(32, 20, 20 + text.length + pad), head = new DataView(all.buffer)
  for (const [i, n] of [0x46546c67, 2, all.length, text.length + pad, 0x4e4f534a].entries()) head.setUint32(i * 4, n, true)
  all.set(text, 20); head.setUint32(20 + text.length + pad, length, true); head.setUint32(24 + text.length + pad, 0x4e4942, true); for (const [part, at] of kept) all.set(part, 28 + text.length + pad + at)
  return {rest: all.buffer, cuts}
}
// Which of those pictures belongs to which texture. A copy of a texture shares its source, so that is asked for.
export function owner({json, associations}) {
  const found = new Map()
  for (const [o, {textures} = {}] of associations) if (o.isCompressedTexture) { const {source, extensions} = json.textures[textures]; found.set(o.source, extensions?.KHR_texture_basisu?.source ?? source) }
  return texture => found.get(texture.source)
}
// For one packed texture and for one made of a bitmap: `read` unpacks it, `place` puts that in and `drop` lets it go. What came too late to be used goes to `waste`.
// Emptying a buffer gives its memory back at once. Otherwise the browser lets hundreds of megabytes pile up before it cleans.
export const empty = buffer => { if (buffer?.byteLength) buffer.transfer?.(0) }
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

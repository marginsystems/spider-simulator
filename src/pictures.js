// The pictures of the kitchen. Once one is on the graphics card its copy in main memory goes, which saves over
// 400 MB on a computer. A graphics reset wipes the card, so the packed file stays, about a tenth of that size. The
// browser may keep it on disk. After a reset the pictures are unpacked from it again, a few at a time.
export const unpack = file => createImageBitmap(file, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})

// Where each picture lies in a .glb file, by the texture it belongs to.
export function places(glb, {json, associations}) {
  const data = 20 + new DataView(glb).getUint32(12, true) + 8, found = new Map()
  for (const [o, ref] of associations) if (o.isCompressedTexture && ref.textures !== undefined) {
    const {source, extensions} = json.textures[ref.textures], {byteOffset = 0, byteLength} = json.bufferViews[json.images[extensions?.KHR_texture_basisu?.source ?? source].bufferView]
    found.set(o.source, [data + byteOffset, data + byteOffset + byteLength])
  }
  return found
}
// For one packed texture and for one made of a bitmap: `drop` lets the copy go, `read` gets it again, and `place` puts that in. What came too late to be used goes to `waste`.
export const packed = (texture, file, decode) => ({
  texture, drop() { for (const m of texture.mipmaps) m.data = null },
  async read() { return (await decode(await file.arrayBuffer())).mipmaps }, place(mipmaps) { texture.mipmaps.forEach((m, i) => { m.data = mipmaps[i].data }) }, waste() {}
})
export const plain = (texture, file, decode = unpack) => ({
  texture, drop() { texture.image.close() },
  read() { return decode(file) }, place(bitmap) { texture.image = bitmap }, waste(bitmap) { bitmap.close() }
})

export function createPictures(list, send) {
  let turn = 0
  const put = p => { send(p.texture); p.drop() }
  return {
    // The first time they are all there. One goes to the card per `pause`, so the spider keeps moving.
    // After a reset meanwhile `again` sends all of them, and what it sent is no longer here to send twice.
    async first(pause, tell) { for (const [i, p] of list.entries()) { if (turn) break; put(p); tell((i + 1) / list.length); await pause() } },
    // After a reset. If another one comes before it is done, that one starts anew and this one stops. True if it got to the end.
    async again(hands = 4) {
      const mine = ++turn, left = [...list]
      await Promise.all(Array.from({length: hands}, async () => { while (left.length && mine === turn) { const p = left.shift(), fresh = await p.read(); if (mine === turn) { p.place(fresh); put(p) } else p.waste(fresh) } }))
      return mine === turn
    }
  }
}

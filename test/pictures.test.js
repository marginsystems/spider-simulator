// Pictures leave main memory once the graphics card has them, and come back from the packed file after a reset.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createPictures, owner, packed, plain, split} from '../src/pictures.js'

const tick = () => new Promise(r => setTimeout(r, 1)), slowly = () => new Promise(r => setTimeout(r, 15))
// A card that takes what is there at that moment, and pictures whose data is their own name.
function table(n, slow = tick) {
  const card = new Map(), live = {now: 0, most: 0}, list = Array.from({length: n}, (_, i) => {
    const texture = {name: 'p' + i, mipmaps: []}, p = packed(texture, {arrayBuffer: async () => { live.most = Math.max(live.most, ++live.now); await slow(i); return i }}, async k => ({format: 7, mipmaps: [{data: `p${k}.0`}, {data: `p${k}.1`}]}))
    return {...p, drop() { live.now--; p.drop() }, waste() { live.now-- }}
  })
  const send = t => { const data = t.mipmaps.map(m => m.data); assert.ok(data.length && data.every(Boolean) && t.format === 7 && t.needsUpdate, t.name + ' was sent empty'); card.set(t.name, data.join()) }
  return {card, live, send: createPictures(list, send), kept: () => list.filter(p => p.texture.mipmaps.some(m => m.data)).length}
}
const full = (t, n) => { assert.equal(t.card.size, n); for (const [k, v] of t.card) assert.equal(v, `${k}.0,${k}.1`); assert.equal(t.kept(), 0); assert.equal(t.live.now, 0) }

test('every picture is sent, one per pause, and then nothing of it stays', async () => {
  const t = table(9), told = []; let pauses = 0, busy = 0
  assert.equal(await t.send(async () => { pauses++; assert.equal(++busy, 1); await tick(); busy-- }, n => told.push(n)), true)
  full(t, 9); assert.equal(pauses, 9); assert.deepEqual(told, Array.from({length: 9}, (_, i) => (i + 1) / 9))
})
test('only a few are ever unpacked at once, also when the card is slow', async () => {
  const t = table(20); await t.send(() => new Promise(r => setTimeout(r, 4))); full(t, 20); assert.ok(t.live.most <= 4, t.live.most + ' at once')
})
test('after a reset all of them come back', async () => {
  const t = table(20); await t.send(); t.card.clear(); assert.equal(await t.send(), true); full(t, 20)
})
test('a second reset halfway starts anew, and only that one gets to the end', async () => {
  const t = table(20); await t.send(); t.card.clear(); const one = t.send(); await tick(); await tick()
  t.card.clear(); const two = t.send(); assert.equal(await one, false); assert.equal(await two, true); full(t, 20)
})
test('also right after a reset only a few are unpacked at once, and one goes per pause', async () => {
  const t = table(20, () => new Promise(r => setTimeout(r, 5))); let busy = 0; const pause = async () => { assert.equal(++busy, 1); await tick(); busy-- }
  const one = t.send(pause); await new Promise(r => setTimeout(r, 8)); t.card.clear(); const two = t.send(pause), three = t.send(pause)
  assert.deepEqual([await one, await two, await three], [false, false, true]); full(t, 20); assert.ok(t.live.most <= 4, t.live.most + ' at once')
})
test('a reset while they are sent for the first time leaves the rest to that reset', async () => {
  const t = table(20); let n = 0, back; assert.equal(await t.send(async () => { if (++n === 5) { t.card.clear(); back = t.send() } await tick() }), false)
  assert.equal(await back, true); assert.equal(n, 5); full(t, 20)
})
test('a bitmap is closed once it is sent, and also when it comes too late', async () => {
  let open = 0, made = 0; const texture = {}, send = createPictures([plain(texture, 'file', async from => { await slowly(); open++; made++; return {from, close() { open-- }} })], t => assert.equal(t.image.from, 'file'))
  await send(); assert.equal(open, 0); const one = send(); await tick(); const two = send(); assert.deepEqual([await one, await two], [false, true]); assert.equal(made, 3); assert.equal(open, 0)
})
test('a picture that cannot be read is reported, but not by a turn that is over', async () => {
  let bad = true; const t = table(6, async i => { const b = bad; await new Promise(r => setTimeout(r, i === 3 ? 20 : 1)); if (b && i === 3) throw new Error('gone') })
  await assert.rejects(t.send(), /gone/); const one = t.send(); await tick(); bad = false; const two = t.send(); assert.equal(await one, false); assert.equal(await two, true)
})
test('once a picture cannot be read, the rest is left alone', async () => {
  let asked = 0; const t = table(20, async i => { asked++; await tick(); if (i === 2) throw new Error('gone') }); await assert.rejects(t.send(), /gone/)
  const sent = t.card.size, before = asked; await new Promise(r => setTimeout(r, 40)); assert.equal(asked, before); assert.equal(t.card.size, sent); assert.equal(t.kept(), 0)
})
test('the memory of a picture is given back at once, sent or too late', {skip: !ArrayBuffer.prototype.transfer}, async () => {
  const made = [], texture = {mipmaps: []}, decode = async () => { await slowly(); const mipmaps = [64, 16].map(n => ({data: new Uint8Array(n)})); made.push(...mipmaps.map(m => m.data)); return {mipmaps} }
  const send = createPictures([packed(texture, {arrayBuffer: async () => 0}, decode)], t => assert.deepEqual(t.mipmaps.map(m => m.data.length), [64, 16]))
  const one = send(); await tick(); const two = send(); assert.deepEqual([await one, await two], [false, true]); assert.equal(made.length, 4); assert.ok(made.every(d => d.buffer.byteLength === 0))
})
test('a texture keeps the colours the kitchen gave it, and otherwise takes those of its file', async () => {
  const put = async colorSpace => { const texture = {colorSpace, mipmaps: []}, p = packed(texture, {arrayBuffer: async () => 0}, async () => ({colorSpace: 'linear', mipmaps: []})); p.place(await p.read()); return texture.colorSpace }
  assert.equal(await put('srgb'), 'srgb'); assert.equal(await put(''), 'linear')
})
test('a file is cut in two: the shapes stay readable without the pictures, and each picture is found in the whole', () => {
  const meshopt = v => ({EXT_meshopt_compression: {buffer: 0, ...v}}), views = [{buffer: 0, byteLength: 4}, {buffer: 0, byteOffset: 4, byteLength: 3}, {buffer: 1, byteOffset: 40, byteLength: 99, extensions: meshopt({byteOffset: 8, byteLength: 5, count: 7})}, {buffer: 0, byteOffset: 16, byteLength: 4}, {buffer: 1, byteOffset: 0, byteLength: 40, extensions: meshopt({byteOffset: 20, byteLength: 4})}]
  const json = {bufferViews: views, buffers: [{byteLength: 24}, {byteLength: 139}], images: [{bufferView: 1}, {bufferView: 3}], textures: [{extensions: {KHR_texture_basisu: {source: 1}}}, {source: 0}], name: 'caf\u00e9'}
  const bytes = s => [...s].map(c => c.charCodeAt(0)), text = new TextEncoder().encode(JSON.stringify(json)), size = text.length + 3 & ~3, glb = new Uint8Array(28 + size + 24).fill(32)
  for (const [at, n] of [[0, 0x46546c67], [4, 2], [8, glb.length], [12, size], [16, 0x4e4f534a], [20 + size, 24], [24 + size, 0x4e4942]]) new DataView(glb.buffer).setUint32(at, n, true)
  glb.set(text, 20); glb.set(bytes('AAAA' + 'one.' + 'BBBBB...' + 'two!' + 'CCCC'), 28 + size)
  const {rest, cuts} = split(glb.buffer), read = (b, [from, to]) => new TextDecoder().decode(b.slice(from, to)); assert.deepEqual(cuts.map(c => read(glb, c)), ['one', 'two!'])
  const head = new DataView(rest), n = head.getUint32(12, true), small = JSON.parse(read(rest, [20, 20 + n])), at = 28 + n, piece = v => read(rest, [at + v.byteOffset, at + v.byteOffset + v.byteLength])
  assert.equal(head.getUint32(0, true), 0x46546c67); assert.equal(head.getUint32(8, true), rest.byteLength); assert.equal(head.getUint32(20 + n, true), small.buffers[0].byteLength); assert.equal(at + small.buffers[0].byteLength, rest.byteLength); assert.equal(n % 4, 0)
  assert.deepEqual([small.bufferViews[0], small.bufferViews[2].extensions.EXT_meshopt_compression, small.bufferViews[4].extensions.EXT_meshopt_compression].map(piece), ['AAAA', 'BBBBB', 'CCCC'])
  assert.deepEqual([small.name, small.bufferViews[2].byteOffset, small.bufferViews[1].byteLength, small.buffers[1].byteLength], ['caf\u00e9', 40, 0, 139])
  const a = {isCompressedTexture: true, source: {}}, b = {isCompressedTexture: true, source: {}}, whose = owner({json: small, associations: new Map([[a, {textures: 0}], [b, {textures: 1}], [{isMesh: true}, {meshes: 0}]])})
  assert.deepEqual([whose(a), whose(b), whose({source: a.source})], [1, 0, 1])
})

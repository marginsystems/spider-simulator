// Pictures leave main memory once the graphics card has them, and come back from the packed file after a reset.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createPictures, packed, places, plain} from '../src/pictures.js'

const tick = () => new Promise(r => setTimeout(r, 1))
// A card that takes what is there at that moment, and pictures whose data is their own name.
function table(n, slow = tick) {
  const card = new Map(), log = [], list = Array.from({length: n}, (_, i) => {
    const texture = {name: 'p' + i, mipmaps: [{data: `p${i}.0`}, {data: `p${i}.1`}]}
    return packed(texture, {arrayBuffer: async () => { log.push(i); await slow(i); return i }}, async k => ({mipmaps: [{data: `p${k}.0`}, {data: `p${k}.1`}]}))
  })
  const send = t => { const data = t.mipmaps.map(m => m.data); assert.ok(data.every(Boolean), t.name + ' was sent empty'); card.set(t.name, data.join()) }
  return {card, log, list, pictures: createPictures(list, send), kept: () => list.filter(p => p.texture.mipmaps.some(m => m.data)).length}
}
const full = (card, n) => { assert.equal(card.size, n); for (const [k, v] of card) assert.equal(v, `${k}.0,${k}.1`) }

test('every picture is sent once, and then nothing of it stays', async () => {
  const t = table(9), told = []; await t.pictures.first(tick, n => told.push(n)); full(t.card, 9); assert.equal(t.kept(), 0); assert.equal(told.at(-1), 1); assert.deepEqual(told, [...told].sort((a, b) => a - b))
})
test('after a reset all of them come back, a few at a time', async () => {
  let busy = 0, most = 0; const t = table(20, async () => { most = Math.max(most, ++busy); await tick(); busy-- }); await t.pictures.first(tick, () => {}); t.card.clear()
  assert.equal(await t.pictures.again(), true); full(t.card, 20); assert.equal(t.kept(), 0); assert.ok(most <= 4, most + ' at a time')
})
test('a second reset halfway starts anew, and only that one gets to the end', async () => {
  const t = table(20); await t.pictures.first(tick, () => {}); t.card.clear(); const one = t.pictures.again(); await tick(); await tick()
  t.card.clear(); const two = t.pictures.again(); assert.equal(await one, false); assert.equal(await two, true); full(t.card, 20); assert.equal(t.kept(), 0)
})
test('a reset while they are sent for the first time leaves the rest to that reset', async () => {
  const t = table(20); let n = 0, back; await t.pictures.first(async () => { if (++n === 5) { t.card.clear(); back = t.pictures.again() } await tick() }, () => {})
  assert.equal(await back, true); assert.equal(n, 5); full(t.card, 20); assert.equal(t.kept(), 0)
})
test('a bitmap that comes too late is closed', async () => {
  let open = 0; const bitmap = () => { open++; return {close() { open-- }} }, texture = {image: bitmap()}, pictures = createPictures([plain(texture, 'file', async () => { await tick(); return bitmap() })], () => {})
  await pictures.first(tick, () => {}); const one = pictures.again(), two = pictures.again(); assert.deepEqual([await one, await two], [false, true]); assert.equal(open, 0)
})
test('a picture that cannot be read again is reported', async () => {
  const t = table(6, async i => { await tick(); if (i === 3) throw new Error('gone') }); await t.pictures.first(tick, () => {}); await assert.rejects(t.pictures.again(), /gone/)
})
test('a bitmap is closed, and a new one takes its place', async () => {
  let closed = 0; const texture = {image: {close() { closed++ }}}, p = plain(texture, 'file', async f => ({from: f, close() { closed++ }})); p.drop(); assert.equal(closed, 1); p.place(await p.read()); assert.equal(texture.image.from, 'file')
})
test('it finds each picture in the file', () => {
  const json = {bufferViews: [{byteLength: 8}, {byteOffset: 8, byteLength: 4}, {byteOffset: 12, byteLength: 3}], images: [{bufferView: 1}, {bufferView: 2}], textures: [{extensions: {KHR_texture_basisu: {source: 1}}}, {source: 0}]}
  let head = JSON.stringify(json); while (head.length % 4) head += ' '
  const glb = new Uint8Array(20 + head.length + 8 + 15); new DataView(glb.buffer).setUint32(12, head.length, true); glb.set(new TextEncoder().encode(head), 20); glb.set([...'ignored!AAAABBB'].map(c => c.charCodeAt(0)), 28 + head.length)
  const a = {isCompressedTexture: true, source: {}}, b = {isCompressedTexture: true, source: {}}, where = places(glb.buffer, {json, associations: new Map([[a, {textures: 0}], [b, {textures: 1}], [{isMesh: true}, {meshes: 0}]])}), read = t => new TextDecoder().decode(glb.slice(...where.get(t.source)))
  assert.equal(read(a), 'BBB'); assert.equal(read(b), 'AAAA'); assert.equal(where.size, 2)
})

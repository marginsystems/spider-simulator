// Phones get smaller pictures of the same kitchen, and computers never do.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {statSync} from 'node:fs'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {isPhone, LOOKS, files} from '../src/phone.js'
import {largest, smaller} from '../tools/phone.mjs'

await MeshoptDecoder.ready
const read = f => new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder}).read('public/data/' + f)
const [full, phone] = (await Promise.all([read('world.glb'), read('phone/world.glb')])).map(d => d.getRoot())

test('a finger gets the phone version, a mouse the full one, and the address can ask for either', () => {
  assert.equal(isPhone('', true), true); assert.equal(isPhone('', false), false)
  assert.equal(isPhone('?phone=0', true), false); assert.equal(isPhone('?phone=1', false), true)
})
test('the full version is the full version', () => {
  assert.deepEqual(LOOKS.full, {from: '', dpr: 1.75, samples: 4, sun: 4096, close: 2048, film: 512})
  assert.deepEqual(files(LOOKS.full), ['world.glb', 'light.webp', 'sky.webp', 'probes.bin'])
})
test('the phone downloads less than 20 MB', () => {
  const bytes = files(LOOKS.phone).reduce((n, f) => n + statSync('public/data/' + f).size, 0)
  assert.ok(bytes < 20e6, `${(bytes / 1e6).toFixed(1)} MB`)
})
test('no phone texture is larger than it may be', () => {
  for (const m of phone.listMaterials()) for (const [t, kind] of [[m.getBaseColorTexture(), 'color'], [m.getNormalTexture(), 'normal'], [m.getMetallicRoughnessTexture(), 'data']]) if (t) assert.ok(Math.max(...t.getSize()) <= largest(m.getName(), kind), `${m.getName()} ${kind} ${t.getSize()}`)
})
test('both kitchens are the same shape, so the spider walks the same in both', () => {
  const shape = root => root.listMeshes().flatMap(m => m.listPrimitives().map(p => [p.getMaterial()?.getName(), p.getIndices()?.getCount(), p.getAttribute('POSITION').getCount()]))
  assert.deepEqual(shape(phone), shape(full))
})
test('leaving out the largest size keeps every other size as it was', () => {
  const was = Buffer.from(full.listTextures()[0].getImage()), now = smaller(was, 1), u64 = (b, o) => Number(b.readBigUInt64LE(o)), level = (b, i) => b.subarray(u64(b, 80 + i * 24), u64(b, 80 + i * 24) + u64(b, 88 + i * 24))
  assert.equal(now.readUInt32LE(20) * 2, was.readUInt32LE(20)); assert.equal(now.readUInt32LE(40), was.readUInt32LE(40) - 1)
  for (let i = 0; i < now.readUInt32LE(40); i++) assert.ok(level(now, i).equals(level(was, i + 1)), 'size ' + i)
  assert.equal(smaller(was, 0), was)
})

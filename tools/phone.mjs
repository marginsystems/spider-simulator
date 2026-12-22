// Cuts the phone files from the full ones: `node tools/phone.mjs`, after tools/pack.mjs.
// A phone closes the page when a game takes too much memory, and the full kitchen takes over a gigabyte.
// Basis textures carry every smaller size inside them, so the largest are left out and nothing is
// compressed a second time. The geometry is the same: the spider walks on it.
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder, MeshoptEncoder} from 'meshoptimizer'
import {execFileSync} from 'node:child_process'
import {mkdirSync, statSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

// The same KTX2 file without its `drop` largest sizes. Only for Basis ETC1S: one layer, one face.
export function smaller(ktx, drop) {
  const b = Buffer.from(ktx.buffer, ktx.byteOffset, ktx.byteLength), had = b.readUInt32LE(40), left = had - drop, u64 = o => Number(b.readBigUInt64LE(o))
  if (b.readUInt32LE(44) !== 1 || b.readUInt32LE(32) > 1 || b.readUInt32LE(36) !== 1) throw new Error('Not a plain Basis ETC1S texture')
  if (drop < 1 || left < 1) return ktx
  const part = (o, n) => b.subarray(o, o + n), HEAD = 80, ENTRY = 24, IMAGE = 20, INFO = 20
  const dfd = part(b.readUInt32LE(48), b.readUInt32LE(52)), kvd = part(b.readUInt32LE(56), b.readUInt32LE(60)), sgd = part(u64(64), u64(72))
  // The shared code book lists where each size starts, largest first.
  const book = Buffer.concat([sgd.subarray(0, INFO), sgd.subarray(INFO + drop * IMAGE)])
  const out = [Buffer.from(part(0, HEAD)), Buffer.alloc(left * ENTRY)], [head, index] = out
  let size = HEAD + left * ENTRY
  const put = (piece, align = 1) => { const gap = (align - size % align) % align; out.push(Buffer.alloc(gap), piece); size += gap + piece.length; return size - piece.length }
  head.writeUInt32LE(b.readUInt32LE(20) >> drop, 20); head.writeUInt32LE(b.readUInt32LE(24) >> drop, 24); head.writeUInt32LE(left, 40)
  head.writeUInt32LE(put(dfd, 4), 48); head.writeUInt32LE(kvd.length ? put(kvd, 4) : 0, 56)
  head.writeBigUInt64LE(BigInt(put(book, 8)), 64); head.writeBigUInt64LE(BigInt(book.length), 72)
  for (let i = left; i--;) { const from = HEAD + (i + drop) * ENTRY; part(from, ENTRY).copy(index, i * ENTRY); index.writeBigUInt64LE(BigInt(put(part(u64(from), u64(from + 8)))), i * ENTRY) }
  return Buffer.concat(out)
}

// The largest size a phone gets, in pixels. The table fills the picture from a spider's height, so it keeps more.
export const largest = (material, kind) => /^table/.test(material) ? (kind === 'data' ? 1024 : 2048) : kind === 'data' ? 512 : 1024

async function main() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder})
  const doc = await io.read('public/data/world.glb'), root = doc.getRoot(), size = new Map()
  for (const m of root.listMaterials()) for (const [t, kind] of [[m.getBaseColorTexture(), 'color'], [m.getEmissiveTexture(), 'color'], [m.getNormalTexture(), 'normal'], [m.getMetallicRoughnessTexture(), 'data'], [m.getOcclusionTexture(), 'data']]) if (t) size.set(t, Math.max(size.get(t) || 0, largest(m.getName(), kind)))
  let dots = 0
  for (const [t, most] of size) { t.setImage(smaller(t.getImage(), Math.max(0, Math.ceil(Math.log2(Math.max(...t.getSize()) / most))))); dots += t.getSize()[0] * t.getSize()[1] }
  mkdirSync('public/data/phone', {recursive: true})
  await io.write('public/data/phone/world.glb', doc)
  for (const [name, w, h, q] of [['light', 2048, 2048, 92], ['sky', 2048, 1024, 90]]) execFileSync('cwebp', ['-quiet', '-q', q, '-m', '6', '-resize', w, h, `public/data/${name}.webp`, '-o', `public/data/phone/${name}.webp`].map(String))
  for (const f of ['world.glb', 'light.webp', 'sky.webp']) console.log('phone/' + f, (statSync('public/data/phone/' + f).size / 1048576).toFixed(2), 'MB')
  console.log(size.size, 'textures,', (dots / 1e6).toFixed(0), 'million dots')
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await main()

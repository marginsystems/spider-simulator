import {createHash} from 'node:crypto'
import {readFile, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS, EXTMeshoptCompression} from '@gltf-transform/extensions'
import {dedup, prune, quantize, reorder} from '@gltf-transform/functions'
import {MeshoptEncoder, MeshoptDecoder} from 'meshoptimizer'

type PackedModel = {path: string; sha256: string; encoding?: string; source_sha256?: string}
type Scan = {model: PackedModel}

const directory = new URL('static/path/tree_small_02/', import.meta.url)
const manifest = new URL('scan.json', directory)
const scan = JSON.parse(await readFile(manifest, 'utf8')) as Scan
const path = fileURLToPath(new URL(scan.model.path, directory))
const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
if (hash(await readFile(path)) !== scan.model.sha256) throw Error('Unexpected tree source checksum')
if (!scan.model.encoding) {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': MeshoptEncoder,
    'meshopt.decoder': MeshoptDecoder,
  })
  const doc = await io.read(path)
  await doc.transform(
    dedup(),
    prune({keepAttributes: true}),
    reorder({encoder: MeshoptEncoder}),
    quantize({quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16}),
  )
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.QUANTIZE})
  const output = await io.writeBinary(doc)
  scan.model = {
    path: scan.model.path,
    source_sha256: scan.model.sha256,
    encoding: 'EXT_meshopt_compression',
    sha256: hash(output),
  }
  await writeFile(path, output)
  await writeFile(manifest, JSON.stringify(scan, null, 2) + '\n')
}
console.log(scan.model)

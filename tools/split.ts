import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder, MeshoptEncoder} from 'meshoptimizer'
import {execFileSync} from 'node:child_process'
import {statSync, writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {pack, rest, smaller} from '../src/ktx.ts'
import type {Material, Texture} from '@gltf-transform/core'

export type Kind = 'color' | 'normal' | 'data'

export const largest = (material: string, kind: Kind) =>
  /^table/.test(material) ? (kind === 'data' ? 1024 : 2048) : kind === 'data' ? 512 : 1024
export const kinds = (m: Material) =>
  (
    [
      [m.getBaseColorTexture(), 'color'],
      [m.getEmissiveTexture(), 'color'],
      [m.getNormalTexture(), 'normal'],
      [m.getMetallicRoughnessTexture(), 'data'],
      [m.getOcclusionTexture(), 'data'],
    ] as [Texture | null, Kind][]
  ).filter(([t]) => t) as [Texture, Kind][]

async function main(from: string) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder})
  const doc = await io.read(from),
    root = doc.getRoot(),
    most = new Map<Texture, number>(),
    steps: [small: Uint8Array[], first: Uint8Array[], later: Uint8Array[]] = [[], [], []]
  for (const m of root.listMaterials())
    for (const [t, kind] of kinds(m)) most.set(t, Math.max(most.get(t) || 0, largest(m.getName(), kind)))
  root.listTextures().forEach((t, i) => {
    const file = t.getImage() as Uint8Array<ArrayBuffer>,
      phone = Math.max(0, Math.ceil(Math.log2(Math.max(...t.getSize()!) / (most.get(t) ?? 512)))),
      first = phone + 1
    steps[0].push(smaller(file, first))
    steps[1].push(rest(file, phone, first))
    steps[2].push(rest(file, 0, phone))
    t.setImage(new Uint8Array(new Uint32Array([i]).buffer))
  })
  await io.write('public/data/kitchen.glb', doc)
  steps.forEach((s, i) => writeFileSync(`public/data/pictures-${i + 1}.bin`, pack(s)))
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '92',
    '-m',
    '6',
    '-resize',
    '2048',
    '2048',
    'public/data/light.webp',
    '-o',
    'public/data/phone/light.webp',
  ])
  for (const f of ['kitchen.glb', 'pictures-1.bin', 'pictures-2.bin', 'pictures-3.bin', 'phone/light.webp', 'sky.webp'])
    console.log(f, (statSync('public/data/' + f).size / 1048576).toFixed(2), 'MB')
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2] ?? 'assets-src/kitchen.glb')

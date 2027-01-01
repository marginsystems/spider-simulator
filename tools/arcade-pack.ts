import {createRequire} from 'node:module'
import {readFile, writeFile, mkdir} from 'node:fs/promises'
import {join, dirname, basename, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'

type Role = 'Diffuse' | 'nor_gl' | 'arm' | 'light'
type Job = {folder: string; role: Role; ext: 'jpg' | 'webp' | 'png'}
type Difference = {psnr: number; mae: number; p99: number; meanDegrees?: number} | {exact: true}
type Packed = Difference & {
  old: string
  path: string
  width: number
  height: number
  quality: number | 'lossless'
  bytes: number
  sourceBytes: number
  sha256: string
  sourceSha256: string
}
type Scan = {distribution?: {path: string; sha256: string; bytes: number; pixels: [number, number]; channels: string}[]}
interface Picture {
  metadata(): Promise<{width: number; height: number; hasAlpha: boolean; format: string}>
  stats(): Promise<{isOpaque: boolean}>
  extractChannel(channel: number): Picture
  removeAlpha(): Picture
  raw(): Picture
  webp(options: {lossless: boolean; effort: number}): Picture
  avif(options: {quality: number; effort: number; chromaSubsampling: '4:4:4'}): Picture
  toBuffer(): Promise<Buffer>
}
interface Sharp {
  (input: Buffer, options?: {raw: {channels: 1 | 3; width: number; height: number}}): Picture
  cache(on: boolean): void
  concurrency(threads: number): void
}

const sharp = createRequire(import.meta.url)('sharp') as Sharp
sharp.cache(false)
sharp.concurrency(1)
const [source = 'adventure/static', destination = 'dist-arcade', mode = 'all'] = process.argv.slice(2)
assert(['all', '--materials-only', '--light-only'].includes(mode))
assert.notEqual(resolve(source), resolve(destination), 'Choose a separate output directory to keep original encodings')
const mb = (n: number) => (n / 1048576).toFixed(2)
const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
async function save(path: string, data: string | Buffer) {
  const file = join(destination, path)
  await mkdir(dirname(file), {recursive: true})
  await writeFile(file, data)
}

function compare(input: Buffer, output: Buffer, normal: boolean): Difference {
  assert.equal(input.length, output.length)
  let error = 0,
    abs = 0,
    angle = 0
  const bins = new Uint32Array(256)
  for (let i = 0; i < input.length; i++) {
    const d = Math.abs(input[i] - output[i])
    error += d * d
    abs += d
    bins[d]++
  }
  if (normal)
    for (let i = 0; i < input.length; i += 3) {
      const a = input[i] - 127.5,
        b = input[i + 1] - 127.5,
        c = input[i + 2] - 127.5
      const x = output[i] - 127.5,
        y = output[i + 1] - 127.5,
        z = output[i + 2] - 127.5
      const cosine = (a * x + b * y + c * z) / Math.sqrt((a * a + b * b + c * c) * (x * x + y * y + z * z))
      angle += Math.acos(Math.max(-1, Math.min(1, cosine)))
    }
  let p99 = 0,
    n = bins[0]
  while (n < 0.99 * input.length) n += bins[++p99]
  return {
    psnr: +(10 * Math.log10((255 ** 2 * input.length) / error)).toFixed(2),
    mae: +(abs / input.length).toFixed(2),
    p99,
    ...(normal ? {meanDegrees: +((angle * 3 * 180) / Math.PI / input.length).toFixed(2)} : {}),
  }
}

function target(folder: string, role: Role): number | 'lossless' {
  if (role === 'light') return 'lossless'
  if (folder === 'street/towel') return 86
  if (folder === 'path/forest_floor') return 88
  if (folder === 'street') return role === 'arm' ? 65 : 79
  if (folder === 'path/rough_wood') return role === 'arm' ? 75 : 80
  if (folder === 'path/oak_wood_planks') return 80
  return 82
}

const folders = [
  'oak_wood_planks',
  'rough_wood',
  'rustic_stone_wall',
  'rusty_metal_02',
  'wood_peeling_paint_weathered',
  'forest_floor',
]
  .map(name => 'path/' + name)
  .concat('street', 'street/towel')
const jobs: Job[] =
  mode === '--light-only'
    ? []
    : folders.flatMap(folder =>
        (folder === 'street' ? (['nor_gl', 'arm'] as const) : (['Diffuse', 'nor_gl', 'arm'] as const)).map(
          (role): Job => ({
            folder,
            role,
            ext: folder === 'street/towel' ? 'jpg' : 'webp',
          }),
        ),
      )
if (mode !== '--materials-only') jobs.push({folder: 'path', role: 'light', ext: 'png'})
const report: Packed[] = []
async function pack({folder, role, ext}: Job) {
  const light = role === 'light'
  const old = join(folder, role + '.' + ext),
    path = join(folder, role + (light ? '.webp' : '.avif'))
  const buffer = await readFile(join(source, old))
  const sourceMap = sharp(buffer)
  const {width, height, hasAlpha} = await sourceMap.metadata()
  if (hasAlpha) {
    const {isOpaque} = await sourceMap.stats()
    assert(isOpaque, 'Unexpected transparency in ' + old)
  }
  const roughness = role === 'arm'
  const channels = roughness ? 1 : 3
  const decode = (m: Picture) => (roughness ? m.extractChannel(1) : m.removeAlpha()).raw().toBuffer()
  const original = await decode(sourceMap)
  assert.equal(original.length, width * height * channels)
  const quality = target(folder, role)
  const image = sharp(original, {raw: {channels, width, height}})
  const output = light
    ? await image.webp({lossless: true, effort: 5}).toBuffer()
    : await image.avif({quality: quality as number, effort: 3, chromaSubsampling: '4:4:4'}).toBuffer()
  const result = sharp(output),
    meta = await result.metadata()
  assert.equal(meta.width, width)
  assert.equal(meta.height, height)
  assert.equal(meta.format, light ? 'webp' : 'heif')
  const decoded = await decode(result)
  if (light) assert(original.equals(decoded), 'Light map must match the original decoded RGB')
  const values: Difference = light ? {exact: true} : compare(original, decoded, role === 'nor_gl')
  const row = {
    old,
    path,
    width,
    height,
    quality,
    bytes: output.length,
    sourceBytes: buffer.length,
    sha256: digest(output),
    sourceSha256: digest(buffer),
    ...values,
  }
  await save(path, output)
  console.log(path, width + 'x' + height, quality, mb(buffer.length), '->', mb(output.length), values)
  report.push(row)
}
await Promise.all(
  Array.from({length: 4}, async () => {
    while (jobs.length) await pack(jobs.shift()!)
  }),
)
report.sort((a, b) => a.path.localeCompare(b.path))
for (const folder of folders) {
  if (folder === 'street' || mode === '--light-only') continue
  const file = join(folder, 'scan.json')
  const scan = JSON.parse(await readFile(join(source, file), 'utf8')) as Scan
  scan.distribution = report
    .filter(r => dirname(r.path) === folder)
    .map(r => ({
      path: basename(r.path),
      sha256: r.sha256,
      bytes: r.bytes,
      pixels: [r.width, r.height],
      channels: basename(r.path) === 'arm.avif' ? 'roughness (source green)' : 'RGB',
    }))
  await save(file, JSON.stringify(scan, null, 2) + '\n')
}
await save(mode === '--light-only' ? 'light-report.json' : 'report.json', JSON.stringify(report, null, 2) + '\n')
const old = report.reduce((s, r) => s + r.sourceBytes, 0),
  total = report.reduce((s, r) => s + r.bytes, 0)
console.log(mb(old), 'MiB ->', mb(total), 'MiB, saved', mb(old - total), 'MiB')

import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS, EXTMeshoptCompression} from '@gltf-transform/extensions'
import {dedup, prune, quantize, reorder, resample, weld} from '@gltf-transform/functions'
import {MeshoptEncoder} from 'meshoptimizer'
import {mkdirSync, readFileSync, statSync} from 'node:fs'
import {dirname} from 'node:path'
import type {GLTF, Node, vec3, vec4} from '@gltf-transform/core'

interface Performance {
  turns: Record<string, vec4[]>
  hips: vec3[] | null
}
type Takes = Record<string, Performance>

const [from, to] = process.argv.slice(2)
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': MeshoptEncoder}),
  doc = await io.read(from),
  root = doc.getRoot()
const nodes = new Map(root.listNodes().map(n => [n.getName(), n])),
  buffer = root.listBuffers()[0],
  takes = JSON.parse(readFileSync(dirname(from) + '/takes.json', 'utf8')) as Takes,
  RATE = 15
const times = (n: number) => {
  const a = doc
    .createAccessor()
    .setType('SCALAR')
    .setBuffer(buffer)
    .setArray(Float32Array.from({length: n}, (_, i) => i / RATE))
  return a
}
const multiply = ([ax, ay, az, aw]: vec4, [bx, by, bz, bw]: vec4): vec4 => [
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
  aw * bw - ax * bx - ay * by - az * bz,
]
const spun = ([x, y, z, w]: vec4, v: vec3) => multiply(multiply([x, y, z, w], [...v, 0]), [-x, -y, -z, w]).slice(0, 3)
for (const [name, {turns, hips}] of Object.entries(takes)) {
  const a = doc.createAnimation(name),
    clock = times(Object.values(turns)[0].length)
  const track = (node: Node, path: GLTF.AnimationChannelTargetPath, type: GLTF.AccessorType, values: number[][]) => {
    const s = doc
      .createAnimationSampler()
      .setInput(clock)
      .setOutput(doc.createAccessor().setType(type).setBuffer(buffer).setArray(new Float32Array(values.flat())))
      .setInterpolation('LINEAR')
    a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s))
  }
  for (const [bone, qs] of Object.entries(turns)) {
    const n = nodes.get(bone)
    if (!n) throw new Error('No bone ' + bone)
    const rest = n.getRotation()
    track(
      n,
      'rotation',
      'VEC4',
      qs.map(q => multiply(rest, q)),
    )
  }
  if (hips) {
    const n = nodes.get('Pelvis')!,
      rest = n.getRotation(),
      t = n.getTranslation()
    track(
      n,
      'translation',
      'VEC3',
      hips.map(h => spun(rest, h).map((v, i) => v + t[i])),
    )
  }
}
await doc.transform(
  dedup(),
  weld(),
  resample({tolerance: 2e-4}),
  prune({keepAttributes: true, keepLeaves: true}),
  reorder({encoder: MeshoptEncoder}),
  quantize({quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 13, quantizeWeight: 8, quantizeGeneric: 8}),
)
doc
  .createExtension(EXTMeshoptCompression)
  .setRequired(true)
  .setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.FILTER})
mkdirSync(dirname(to), {recursive: true})
await io.write(to, doc)
const prims = root.listMeshes().flatMap(m => m.listPrimitives())
console.log(
  to,
  (statSync(to).size / 1024).toFixed(0),
  'KB',
  prims.reduce((n, p) => n + p.getIndices()!.getCount() / 3, 0),
  'triangles',
  prims.reduce((n, p) => n + p.getAttribute('POSITION')!.getCount(), 0),
  'corners',
  root
    .listAnimations()
    .map(a => `${a.getName()} ${Math.max(...a.listSamplers().map(s => s.getInput()!.getMax([])[0])).toFixed(2)} s`)
    .join(', '),
)
console.log(
  root
    .listNodes()
    .filter(n => n.getMesh())
    .map(n => n.getName())
    .join(' '),
  '|',
  root
    .listNodes()
    .filter(n => /grip/i.test(n.getName()))
    .map(n => `${n.getName()} in ${n.getParentNode?.()?.getName()} ${n.getTranslation().map(v => v.toFixed(4))}`)
    .join(' | '),
  '| joints',
  root
    .listSkins()
    .map(s => s.listJoints().length)
    .join(),
)

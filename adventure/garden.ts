import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lit} from '../src/light.ts'
import {aside} from './aside.ts'
import {NEST, spacing, depth as retreatDepth, lip} from './nest.ts'
import {small} from './picture.ts'
import {withMeshopt} from '../src/world.ts'
import type {Ids} from './heavy.ts'
import type {Resource, Rest, Slot, Tally} from './picture.ts'

export type Bare = T.Object3D & {
  isMesh?: undefined
  isInstancedMesh?: undefined
  geometry?: undefined
  material?: undefined
}
export type Piece = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> & {isInstancedMesh?: undefined}
export type Patch = T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>
export type Garden = T.Group & {dispose(): void}
type Placement = [x: number, z: number, scale: number, yaw: number, ground?: number, growth?: number]
type Fern = 'fern_02_a' | 'fern_02_b' | 'fern_02_c' | 'fern_02_d'
type Packed = T.BufferAttribute & Partial<Pick<T.InterleavedBufferAttribute, 'data' | 'offset'>>
type Point = (s: number, t: number) => T.Vector3

const beds: Record<Fern, Placement[]> = {
  fern_02_a: [
    [0.326, -1.947, 0.113, 0.75, 0],
    [0.777, -2.107, 0.18, 3.11, 0.071],
    [0.655, -1.799, 0.116, 1.55, 0.074],
    [-0.207, 0.403, 0.145, 0.81],
    [0.255, 0.166, 0.26, 5.1],
    [-0.327, 0.181, 0.33, 3.1],
    [0.344, 0.37, 0.26, 2.5],
    [0.056, -1.926, 0.16, 0.63, 0],
    [-0.55, -2.19, 0.17, 2.2, 0.07],
    [-0.93, -2.19, 0.2, 4.1, 0.07],
    [0.98, 0.36, 0.24, 1.1],
    [-0.86, 0.3, 0.26, 3.6],
  ],
  fern_02_b: [
    [-0.33, 0.255, 0.475, 4.91, -0.005, 1.4],
    [0.33, 0.255, 0.45, 2.95, -0.005, 1.4],
    [0.262, 0.334, 0.176, 4.53],
    [-0.276, 0.213, 0.204, 1.62],
    [-0.64, -2.19, 0.17, 0.9, 0.07],
    [1.18, 0.3, 0.4, 2.3, -0.005, 1.3],
  ],
  fern_02_c: [
    [-0.355, 0.388, 0.34, 2.5],
    [0.31, 0.195, 0.475, 1.57, -0.005, 1.33],
    [-0.231, 0.304, 0.16, 0.3],
    [-0.31, 0.195, 0.475, 1.96, -0.005, 1.31],
    [0.216, 0.391, 0.117, 1.2],
    [0.235, -1.917, 0.15, 1.3, 0],
    [-1.24, -2.19, 0.16, 5.0, 0.07],
    [-1.12, 0.33, 0.42, 0.6, -0.005, 1.3],
    [1.22, -2.17, 0.18, 2.7, 0.07],
  ],
  fern_02_d: [
    [0.464, -2.105, 0.189, 5.72, 0.069],
    [0.946, -1.794, 0.12, 5.34, 0.07],
    [0.337, -1.795, 0.105, 3.34, 0.074],
    [0.224, 0.244, 0.173, 4.64],
    [-0.196, 0.173, 0.105, 1.25],
    [0.471, 0.391, 0.25, 1.52],
    [-0.483, 0.155, 0.289, 4.48],
    [0.151, -1.946, 0.137, 3.68, 0],
    [-0.2, -2.19, 0.2, 1.9, 0.07],
    [-1.01, -2.2, 0.16, 0.4, 0.07],
    [0.86, 0.22, 0.26, 5.2],
    [-0.7, 0.4, 0.28, 2.4],
  ],
}
const stones: Placement[] = [
  [0.301, -1.922, 0.179, 0.78, -0.005],
  [0.353, -1.936, 0.148, 1.98, -0.006],
  [0.946, -1.767, 0.162, 0.145, -0.006],
  [-0.191, 0.392, 0.174, 0.11],
  [0.204, 0.412, 0.245, 1.55],
  [-0.237, 0.355, 0.318, 0.41],
  [0.259, 0.366, 0.423, 0.73],
  [-0.2, 0.261, 0.224, 0.66],
  [0.209, 0.299, 0.259, 3.11],
  [0.253, 0.23, 0.337, 5.4],
  [-0.394, 0.308, 0.421, 1.26],
  [-0.354, 0.164, 0.267, 4.8],
  [0.414, 0.188, 0.368, 2.77],
  [-0.228, 0.177, 0.249, 4.93],
  [0.196, 0.197, 0.183, 0.28],
  [0.077, -1.903, 0.18, 3.78, -0.004],
  [0.219, -1.909, 0.22, 0.38, -0.006],
  [0.245, -1.887, 0.132, 1.25, -0.003],
]

function plant(root: T.Object3D, mesh: Piece, positions: Placement[], ground: number, preserveTransform = false) {
  const cells = new Map<number, Placement[]>()
  for (const placement of positions) {
    const [x, z] = placement
    const key = 3 * Math.floor(z / 0.125) + (z < 0 && x > 0.275 ? 2 : x > 0 ? 1 : 0)
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key)!.push(placement)
  }
  for (const batch of cells.values()) {
    const group = new T.InstancedMesh(mesh.geometry, mesh.material, batch.length)
    group.name = mesh.name
    group.castShadow = group.receiveShadow = true
    const pose = new T.Matrix4()
    batch.forEach(([x, z, scale, yaw, y = ground, growth = 1], i) => {
      pose
        .makeRotationY(yaw)
        .scale(new T.Vector3(scale, scale * growth, scale))
        .setPosition(x, y, z)
      if (preserveTransform) pose.multiply(mesh.matrixWorld)
      group.setMatrixAt(i, pose)
    })
    group.computeBoundingSphere()
    group.matrixAutoUpdate = false
    root.add(group)
  }
}

async function treeCells(source: T.BufferGeometry, divisions: number) {
  const position = source.attributes.position as Packed
  const data = position.array,
    stride = position.data?.stride ?? position.itemSize
  if (!position.normalized || !(data instanceof Int16Array)) return [source]
  const {sorted, boxes} = await aside('crown', {
    data,
    stride,
    offset: position.offset ?? 0,
    ids: source.index!.array as Ids,
    divisions,
  })
  const index = new T.BufferAttribute(sorted, 1)
  return boxes.map(({start, count, low, high}) => {
    const part = new T.BufferGeometry()
    for (const [key, attr] of Object.entries(source.attributes)) part.setAttribute(key, attr)
    part.setIndex(index)
    part.setDrawRange(start, count)
    const box = new T.Box3(new T.Vector3().fromArray(low), new T.Vector3().fromArray(high))
    box.min.multiplyScalar(1 / 32767).clampScalar(-1, 1)
    box.max.multiplyScalar(1 / 32767).clampScalar(-1, 1)
    part.boundingBox = box.expandByScalar(0.000001)
    part.boundingSphere = box.getBoundingSphere(new T.Sphere())
    return part
  })
}

async function plantTrees(root: T.Object3D, tree: Piece) {
  const parts = await treeCells(tree.geometry, tree.material.alphaTest ? 6 : 3)
  for (const [x, z, scale, yaw] of [
    [-0.52, 0.24, 0.39, -0.37],
    [0.66, 0.16, 0.37, 2.38],
  ]) {
    const pose = new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(scale, scale, scale))
    pose.setPosition(x, -0.004, z).multiply(tree.matrixWorld)
    for (const geometry of parts) {
      const piece = new T.Mesh(geometry, tree.material)
      piece.name = tree.name
      piece.castShadow = piece.receiveShadow = true
      piece.matrixAutoUpdate = false
      piece.matrix.copy(pose)
      root.add(piece)
    }
  }
}

function addMesh(root: T.Object3D, name: string, geometry: T.BufferGeometry, material: T.MeshStandardMaterial) {
  const mesh = new T.Mesh(geometry, lit(material, {still: true}))
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  return mesh
}

function surface(w: number, h: number, point: Point, uv?: (s: number, t: number) => [u: number, v: number]) {
  const grid = new T.PlaneGeometry(1, 1, w, h)
  const a = grid.attributes
  for (let i = 0; i < a.position.count; i++) {
    const s = a.uv.getX(i),
      t = a.uv.getY(i)
    const p = point(s, t)
    a.position.setXYZ(i, p.x, p.y, p.z)
    if (uv) a.uv.setXY(i, ...uv(s, t))
  }
  grid.computeVertexNormals()
  return grid
}
const width = (s: number) => Math.pow(Math.sin(Math.PI * s), 0.59)
function leaf(s: number, t: number) {
  const r = width(s),
    v = 2 * t - 1
  const curl = 0.94 + 0.26 * v - 0.37 * v * v + 0.07 * Math.abs(v) + 0.022 * Math.sin(40 * s + v) * v
  return new T.Vector3(0.083 + 0.124 * s, 0.00015 + 0.041 * r * curl, -1.887 + 0.035 * r * v + 0.003 * Math.sin(7 * s))
}
function tube(points: T.Vector3[], radius: number, sides = 5) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points), points.length * 2, radius, sides)
}

async function keepsake(home: T.Object3D, rest: Rest) {
  const path = new T.CatmullRomCurve3(
    [
      [-22, 21, -6],
      [-21, 24, 0],
      [-18, 24, 1],
      [-12, 21, 2],
      [-6, 17.4, 3.6],
      [-1, 16, 4.3],
      [1, 16.4, 4.4],
      [5.6, 20.8, 4.1],
      [7, 24.4, 3.4],
      [5.3, 27, 3],
      [2.4, 26.8, 3.2],
      [0, 24.6, 3.6],
      [-2.7, 26.9, 4],
      [-5.4, 26.8, 4.3],
      [-7.1, 24.4, 4.6],
      [-5.8, 21, 5],
      [-1, 16.4, 5.7],
      [1.2, 15.9, 5.9],
      [6, 17.2, 5],
      [12, 21, 2.6],
      [18, 24, 1],
      [21, 24, 0],
      [22, 21, -6],
    ].map(([x, y, z]) => new T.Vector3(NEST.x + x * 0.001, y * 0.001, lip + z * 0.001)),
  )
  const n = 256,
    {normals, binormals} = path.computeFrenetFrames(n, false)
  const centers = path.getSpacedPoints(n),
    fibers: T.BufferGeometry[] = []
  function offset(i: number, angle: number, r: number) {
    return centers[i]
      .clone()
      .addScaledVector(normals[i], r * Math.cos(angle))
      .addScaledVector(binormals[i], r * Math.sin(angle))
  }
  function yarn(points: T.Vector3[], radius: number, sides: number, color: number) {
    const geo = tube(points, radius, sides)
    const colors = new Float32Array(geo.attributes.position.count * 3)
    const dye = new T.Color(color)
    for (let i = 0; i < colors.length; i += 3) dye.toArray(colors, i)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    fibers.push(geo)
  }
  const twist = (2 * Math.PI * 25) / n
  for (const [j, color] of [0xd62421, 0xb30e12, 0xeb4734].entries()) {
    const ply = centers.map((_, i) => offset(i, i * twist + (2 * Math.PI * j) / 3, 0.00029))
    yarn(ply, 0.000335, 8, color)
    await rest()
  }
  for (let j = 0; j < 72; j++) {
    if (j % 8 === 0) await rest()
    const k = (j * 79) % (n - 7)
    yarn(
      Array.from({length: 7}, (_, i) =>
        offset(
          k + i,
          j * 2.4 + i * 0.19,
          0.00041 + (0.00029 + 0.00018 * Math.sin(j) ** 2) * Math.sin((Math.PI * i) / 6),
        ),
      ),
      0.000027,
      4,
      0xf56a51,
    )
  }
  addMesh(
    home,
    'The red thread',
    mergeGeometries(fibers),
    new T.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.72,
      sheen: 0.77,
      sheenColor: 0xee7357,
      sheenRoughness: 0.59,
    }),
  )
}

function shelterShadow(home: T.Object3D) {
  const plane = new T.PlaneGeometry(0.145, 0.092).rotateX(-Math.PI / 2)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 mm;
      void main(){
        mm=position.xz*1000.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec2 mm;
      void main(){
        vec2 p=vec2(abs(mm.x)-21.,mm.y);
        float shade=1.-smoothstep(.55,1.22,length(mm/vec2(59.,37.)));
        float side=(1.-smoothstep(0.,6.,abs(abs(p.x)-18.)))*(1.-smoothstep(15.,24.,abs(p.y)));
        gl_FragColor=vec4(.01,.006,.003,.37*shade+.45*side);
      }`,
  })
  const shadow = new T.Mesh(plane, material)
  shadow.name = 'Shelter contact'
  shadow.position.set(NEST.x, 0.000025, lip - 0.02)
  shadow.renderOrder = -1
  home.add(shadow)
}
async function reunion(root: T.Object3D, leaves: T.MeshStandardMaterial, rest: Rest) {
  const home = new T.Group()
  home.name = 'Two silk retreats'
  root.add(home)
  shelterShadow(home)
  const blade = leaves.clone()
  blade.color.setRGB(2.15, 0.78, 0.26)
  blade.alphaTest = 0
  blade.alphaToCoverage = false
  const curl = surface(56, 28, leaf, (s, t) => [
    (256 + 144 * s) / 1024,
    (449 + 27 * s + 31 * (2 * t - 1) * width(s)) / 1024,
  ])
  addMesh(home, 'Curled shelter leaf', curl, blade)
  const stem = Array.from({length: 41}, (_, i) => leaf(i / 40, 0.5))
  stem.unshift(new T.Vector3(0.073, 0.0006, -1.878))
  const veins = [tube(stem, 0.00071, 7)]
  for (let i = 1; i < 10; i++)
    for (const sign of [-1, 1]) {
      const start = i * 0.086 + 0.022 * sign
      veins.push(
        tube(
          Array.from({length: 13}, (_, j) => {
            const p = leaf(start + (0.11 * j) / 12, 0.5 + (sign * 0.48 * j) / 12)
            p.y -= 0.00009
            return p
          }),
          0.00021,
        ),
      )
    }
  addMesh(home, 'Leaf veins', mergeGeometries(veins), new T.MeshStandardMaterial({color: 0xc28227, roughness: 0.77}))
  await rest()

  const webs: T.BufferGeometry[] = [],
    strands: T.BufferGeometry[] = []
  for (const sign of [-1, 1]) {
    const point = (s: number, t: number) => {
      const a = Math.PI * s
      const r =
        (1 - 0.115 * Math.sin(4 * t) + 0.016 * Math.cos(7 * a + sign * 3 * t) + 0.011 * Math.sin(13 * a + 9 * t)) *
        Math.sqrt(Math.max(0, 1 - t ** 6))
      const rim = 0.00048 * Math.sin(16 * a + sign) * Math.exp(-9 * t)
      return new T.Vector3(
        NEST.x + sign * spacing + 0.0187 * r * Math.cos(a),
        0.00008 + 0.024 * r * Math.sin(a),
        lip - retreatDepth * t + 0.002 * sign * Math.cos(a) + rim,
      )
    }
    webs.push(surface(48, 22, point))
    for (let i = 0; i < 42; i++) {
      const depth = i < 5 ? i * 0.008 : (i - 4) / 38
      strands.push(
        tube(
          Array.from({length: 24}, (_, j) => {
            const s = j / 23
            const bend = Math.min(0.058, depth, 1 - depth)
            return point(s, depth + bend * (0.73 * Math.sin(s * 8 + i * 17 + sign) + 0.23 * Math.sin(s * 19 + i * 0.8)))
          }),
          i < 5 ? 0.00019 : 0.000083,
        ),
      )
    }
    await rest()
    for (let i = 1; i < 28; i++) {
      strands.push(
        tube(
          Array.from({length: 13}, (_, j) =>
            point(
              i / 28 +
                0.029 * Math.sin(i * 7 + j * 0.6 + sign) +
                0.013 * Math.sin(j * 1.2 + i) * Math.sin((j * Math.PI) / 12),
              j / 12,
            ),
          ),
          0.000082,
        ),
      )
    }
    for (let i = 1; i < 7; i++) {
      const p = point(0.32 + i * 0.05, 0.2)
      const q = leaf((p.x - 0.083) / 0.124, 0.77)
      strands.push(tube([p, p.clone().lerp(q, 0.5).addScalar(-0.00045), q], 0.000074))
    }
    await rest()
    for (let i = 0; i < 13; i++) {
      strands.push(
        tube(
          Array.from({length: 19}, (_, j) => {
            const a = (Math.PI * 2 * j) / 18 + i * 0.32
            const r = 0.91 - 0.057 * i + 0.043 * Math.sin(5 * a + sign * i)
            return new T.Vector3(
              NEST.x + sign * spacing + 0.018 * r * Math.cos(a),
              0.00014 + 0.00008 * Math.sin(i * 4 + a * 5),
              lip - 0.02 + 0.02 * r * Math.sin(a),
            )
          }),
          0.000082,
          4,
        ),
      )
    }
  }
  const lace = addMesh(
    home,
    'Silk lining',
    mergeGeometries(webs),
    new T.MeshPhysicalMaterial({
      color: 0xfcedd1,
      transparent: true,
      opacity: 0.54,
      side: T.DoubleSide,
      depthWrite: false,
      roughness: 0.7,
      sheen: 0.75,
      sheenColor: 0xfff5e7,
    }),
  )
  lace.castShadow = false
  addMesh(home, 'Woven silk', mergeGeometries(strands), new T.MeshStandardMaterial({color: 0xfff8e6, roughness: 0.42}))

  await rest()
  await keepsake(home, rest)
  home.updateMatrixWorld(true)
  home.traverse(o => {
    o.matrixAutoUpdate = false
  })
}

export async function createGarden(
  scene: T.Object3D,
  {rest = () => {}, tally}: {rest?: Rest; tally?: Tally} = {},
): Promise<Garden> {
  const root = new T.Group() as Garden
  root.name = 'Garden'
  const loader = small(new GLTFLoader()).setMeshoptDecoder(MeshoptDecoder)
  const load = async (name: string) => {
    const {scene} = await loader.loadAsync(new URL('path/' + name + '/model.glb', document.baseURI).href, tally?.(name))
    scene.updateMatrixWorld(true)
    const meshes: Piece[] = []
    scene.traverse((o: Bare | Piece) => {
      if (o.isMesh) meshes.push(o)
    })
    for (const m of new Set(meshes.map(o => o.material))) {
      for (const t of Object.values(m) as Slot[]) if (t?.isTexture) t.anisotropy = 16
      if (m.transparent || m.alphaTest) {
        Object.assign(m, {
          transparent: false,
          depthWrite: true,
          alphaTest: 0.43,
          alphaToCoverage: true,
          side: T.DoubleSide,
        })
      }
      lit(m, {still: true})
    }
    return meshes
  }
  const [trees, ferns, rocks] = await withMeshopt(() => Promise.all(['tree_small_02', 'fern_02', 'rock_07'].map(load)))
  await Promise.all(trees.map(tree => plantTrees(root, tree)))
  await rest()
  for (const fern of ferns) plant(root, fern, beds[fern.name as Fern], -0.005)
  const bank = Array.from({length: 28}, (_, i): Placement => [
    0.202 + 0.017 * Math.sin(i * 1.87),
    0.565 + i * 0.039 + 0.014 * Math.sin(i * 11),
    0.126 + 0.083 * Math.cos(i * 1.65),
    i * 2.39,
    -0.012 - 0.006 * Math.sin(i * 3.3),
    1.28,
  ])
  for (const rock of rocks) plant(root, rock, [...stones, ...bank], -0.011, true)
  await rest()
  await reunion(root, trees.find(t => t.material.name === 'tree_small_02_leaves')!.material, rest)
  root.dispose = () => {
    root.removeFromParent()
    const resources = new Set<Resource>()
    root.traverse((o: Bare | Piece | Patch) => {
      if (!o.isMesh) return
      if (o.isInstancedMesh) o.dispose()
      resources.add(o.geometry)
      resources.add(o.material)
      for (const t of Object.values(o.material) as Slot[]) if (t?.isTexture) resources.add(t)
    })
    for (const r of resources) {
      r.dispose()
      r.image?.close?.()
    }
    root.clear()
  }
  root.matrixAutoUpdate = false
  scene.add(root)
  return root
}

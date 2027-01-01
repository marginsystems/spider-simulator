import {BackSide, DoubleSide, FrontSide, MeshDepthMaterial, Object3D, RGBADepthPacking} from 'three'
import type {BufferGeometry, Camera, Material, MeshStandardMaterial, Scene, Texture} from 'three'

interface Kinds {
  isMesh?: boolean
  isLine?: boolean
  isPoints?: boolean
  isSprite?: boolean
}
export type Drawable = Object3D &
  Kinds & {
    geometry: BufferGeometry
    material: Material | Material[]
    count?: number
  }
type Visit = (o: Object3D) => void
export interface CompileView {
  traverseVisible(visit: Visit): void
  traverse(visit: Visit): void
}
interface Renderer<Target> {
  shadowMap: {autoUpdate: boolean}
  getRenderTarget(): Target | null
  setRenderTarget(target: Target | null): void
  render(scene: Scene, camera: Camera): void
}

export async function batches<X>(things: X[], pause: () => Promise<void>, work: (batch: X[]) => void, most = () => 8) {
  let start = performance.now(),
    size = 1
  for (let i = 0; i < things.length;) {
    const before = performance.now()
    work(things.slice(i, i + size))
    i += size
    const now = performance.now(),
      whole = most(),
      left = whole - (now - start)
    if (left <= 0) {
      await pause()
      start = performance.now()
      size = 1
    } else size = left > whole / 4 && now - before <= whole / 4 ? Math.min(size * 2, whole / 2) : 1
  }
}

export function slices(pause: () => Promise<void>, most = () => 6) {
  let since = performance.now()
  return () =>
    performance.now() - since < most()
      ? null
      : pause().then(() => {
          since = performance.now()
        })
}

export function drawables(root: Pick<CompileView, 'traverse'>) {
  const list: Drawable[] = []
  root.traverse((o: Object3D & Kinds) => {
    if (o.isMesh || o.isLine || o.isPoints || o.isSprite) list.push(o as Drawable)
  })
  return list
}

export function compileView(batch: Object3D[]): CompileView {
  return {
    traverseVisible() {},
    traverse(visit: Visit) {
      batch.forEach(o => visit(o))
    },
  }
}

export function drawBatch<Target>(
  renderer: Renderer<Target>,
  scene: Scene,
  eye: Camera,
  lights: Object3D[],
  sky: Texture | null,
  spot: Target,
  plain: Target,
  batch: Drawable[],
  shadows: boolean,
) {
  const background = scene.background,
    auto = renderer.shadowMap.autoUpdate,
    target = renderer.getRenderTarget()
  const hidden: Object3D[] = [],
    ranges = new Map<BufferGeometry, number>(),
    masks = lights.map(l => l.layers.mask)
  const saved = batch.map((o): [mask: number, culled: boolean, count: number | undefined] => [
    o.layers.mask,
    o.frustumCulled,
    o.count,
  ])
  try {
    for (const l of lights) l.layers.enable(5)
    for (const o of batch) {
      for (let p: Object3D | null = o; p && p !== scene; p = p.parent)
        if (!p.visible) {
          p.visible = true
          hidden.push(p)
        }
      o.layers.enable(5)
      o.frustumCulled = false
      if (o.count === 0) o.count = 1
      const g = o.geometry
      if (
        o.isMesh &&
        !g.groups.length &&
        !Array.isArray(o.material) &&
        g.drawRange.count > 3 &&
        o.onBeforeRender === Object3D.prototype.onBeforeRender &&
        o.onBeforeShadow === Object3D.prototype.onBeforeShadow
      ) {
        ranges.set(g, g.drawRange.count)
        g.drawRange.count = 3
      }
    }
    scene.background = sky
    renderer.shadowMap.autoUpdate = shadows && batch.some(o => o.castShadow)
    renderer.setRenderTarget(spot)
    renderer.render(scene, eye)
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(plain)
    renderer.render(scene, eye)
  } finally {
    for (const [g, count] of ranges) g.drawRange.count = count
    for (const p of hidden) p.visible = false
    batch.forEach((o, i) => {
      const [mask, culled, count] = saved[i]
      o.layers.mask = mask
      o.frustumCulled = culled
      if (count === 0) o.count = 0
    })
    lights.forEach((l, i) => {
      l.layers.mask = masks[i]
    })
    scene.background = background
    renderer.shadowMap.autoUpdate = auto
    renderer.setRenderTarget(target)
  }
}

const turned = {[FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide}
export function caster(o: Drawable) {
  const m = o.material as MeshStandardMaterial
  const depth = o.customDepthMaterial ?? new MeshDepthMaterial({depthPacking: RGBADepthPacking})
  Object.assign(depth, {
    side: m.shadowSide ?? turned[m.side],
    map: m.map ?? null,
    alphaMap: m.alphaMap ?? null,
    alphaTest: m.alphaToCoverage ? 0.5 : m.alphaTest,
  })
  return Object.create(o, {material: {value: depth}}) as Drawable
}

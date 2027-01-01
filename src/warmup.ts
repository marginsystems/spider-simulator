// @ts-nocheck
import {BackSide, DoubleSide, FrontSide, MeshDepthMaterial, Object3D, RGBADepthPacking} from 'three'

export async function batches(things, pause, work, most = () => 8) {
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

export function slices(pause, most = () => 6) {
  let since = performance.now()
  return () =>
    performance.now() - since < most()
      ? null
      : pause().then(() => {
          since = performance.now()
        })
}

export function drawables(root) {
  const list = []
  root.traverse(o => {
    if (o.isMesh || o.isLine || o.isPoints || o.isSprite) list.push(o)
  })
  return list
}

export function compileView(batch) {
  return {
    traverseVisible() {},
    traverse(visit) {
      batch.forEach(o => visit(o))
    },
  }
}

export function drawBatch(renderer, scene, eye, lights, sky, spot, plain, batch, shadows) {
  const background = scene.background,
    auto = renderer.shadowMap.autoUpdate,
    target = renderer.getRenderTarget()
  const hidden = [],
    ranges = new Map(),
    masks = lights.map(l => l.layers.mask)
  const saved = batch.map(o => [o.layers.mask, o.frustumCulled, o.count])
  try {
    for (const l of lights) l.layers.enable(5)
    for (const o of batch) {
      for (let p = o; p && p !== scene; p = p.parent)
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
export function caster(o) {
  const m = o.material
  const depth = o.customDepthMaterial ?? new MeshDepthMaterial({depthPacking: RGBADepthPacking})
  Object.assign(depth, {
    side: m.shadowSide ?? turned[m.side],
    map: m.map ?? null,
    alphaMap: m.alphaMap ?? null,
    alphaTest: m.alphaToCoverage ? 0.5 : m.alphaTest,
  })
  return Object.create(o, {material: {value: depth}})
}

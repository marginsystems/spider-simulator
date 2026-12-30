import {BackSide, DoubleSide, FrontSide, MeshDepthMaterial, Object3D, RGBADepthPacking} from 'three'

// Keep the loading animation responsive while sharing scene traversal between nearby draws.
// No temporary render state may survive a yield: the visible scene uses this same renderer.
// `most` says how many ms of a frame it may take: more when somebody already waits for it.
export async function batches(things, pause, work, most = () => 8) {
  // Probe each frame with one draw. Only group more when the previous
  // submission was cheap, and return to single draws near the budget.
  let start = performance.now(), size = 1
  for (let i = 0; i < things.length;) {
    const before = performance.now()
    work(things.slice(i, i + size))
    i += size
    const now = performance.now(), whole = most(), left = whole - (now - start)
    if (left <= 0) { await pause(); start = performance.now(); size = 1 }
    else size = left > whole / 4 && now - before <= whole / 4 ? Math.min(size * 2, whole / 2) : 1
  }
}

// Long work in small steps while somebody plays: await it often. It gives way once a slice of the frame is used up.
export function slices(pause, most = () => 6) {
  let since = performance.now()
  return () => performance.now() - since < most() ? null : pause().then(() => { since = performance.now() })
}

// Three's compile(object, camera, targetScene) collects lights from targetScene. Give
// it a flat view of just the drawables, including hidden ones, without reparenting.
// Shared materials can still require distinct programs for different mesh types.
export function drawables(root) {
  const list = []
  root.traverse(o => { if (o.isMesh || o.isLine || o.isPoints || o.isSprite) list.push(o) })
  return list
}

export function compileView(batch) {
  return {traverseVisible() {}, traverse(visit) { batch.forEach(o => visit(o)) }}
}

// Each mesh needs its first real draw with and without MSAA. The shadow camera
// is identical for both, so update the close shadow just once per casting group.
export function drawBatch(renderer, scene, eye, lights, sky, spot, plain, batch, shadows) {
  const background = scene.background, auto = renderer.shadowMap.autoUpdate, target = renderer.getRenderTarget()
  const hidden = [], ranges = new Map(), masks = lights.map(l => l.layers.mask)
  const saved = batch.map(o => [o.layers.mask, o.frustumCulled, o.count])
  try {
    for (const l of lights) l.layers.enable(5)
    for (const o of batch) {
      for (let p = o; p && p !== scene; p = p.parent) if (!p.visible) { p.visible = true; hidden.push(p) }
      o.layers.enable(5); o.frustumCulled = false
      if (o.count === 0) o.count = 1
      // A single triangle binds the complete vertex/index buffers, attributes and
      // shader without transforming an entire kitchen mesh for four pixels across.
      // Leave groups and meshes with custom render or shadow callbacks alone.
      const g = o.geometry
      if (o.isMesh && !g.groups.length && !Array.isArray(o.material) && g.drawRange.count > 3 &&
          o.onBeforeRender === Object3D.prototype.onBeforeRender && o.onBeforeShadow === Object3D.prototype.onBeforeShadow) {
        ranges.set(g, g.drawRange.count); g.drawRange.count = 3
      }
    }
    scene.background = sky
    renderer.shadowMap.autoUpdate = shadows && batch.some(o => o.castShadow)
    renderer.setRenderTarget(spot); renderer.render(scene, eye)
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(plain); renderer.render(scene, eye)
  } finally {
    for (const [g, count] of ranges) g.drawRange.count = count
    for (const p of hidden) p.visible = false
    batch.forEach((o, i) => {
      const [mask, culled, count] = saved[i]
      o.layers.mask = mask; o.frustumCulled = culled
      if (count === 0) o.count = 0
    })
    lights.forEach((l, i) => { l.layers.mask = masks[i] })
    scene.background = background; renderer.shadowMap.autoUpdate = auto; renderer.setRenderTarget(target)
  }
}

// The shadow pass draws with materials of its own, which three.js picks at the first draw and builds on the spot.
// This is the same choice ahead of time: the drawable once more, with the material that will cast its shadow.
const turned = {[FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide}
export function caster(o) {
  const m = o.material
  const depth = o.customDepthMaterial ?? new MeshDepthMaterial({depthPacking: RGBADepthPacking})
  Object.assign(depth, {side: m.shadowSide ?? turned[m.side], map: m.map ?? null, alphaMap: m.alphaMap ?? null, alphaTest: m.alphaToCoverage ? .5 : m.alphaTest})
  return Object.create(o, {material: {value: depth}})
}

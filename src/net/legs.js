// Bionic legs: three pieces for each leg, made to its own measure, hardly thicker than the leg itself. They run along +Y of
// the live bones like the leg does. X is the axis every knee bends around and -Z is its outer side.
import * as T from 'three'
import {alloy, forge, TONES} from './alloy.js'
import {SLEEVES, LAMPS, extends_, eased} from '../fit.js'

const {steel, brass, dark, rubber, legs: paint} = TONES, {sin, cos, PI} = Math, {clamp, lerp} = T.MathUtils
const LONG = [4.8, 4.8, 4] // mm: what the pieces are drawn for. Each leg stretches them by a few percent.

// Half of a section through a sleeve, outer side first: eight flat sides with narrow edges. The first two corners are
// a slot with a light in it. The last number tells one end of a flat side from the other, see alloy.js.
const HALF = [[.055, -1, .12], [.095, -1, .2], [.4, -.985, 1], [.5, -.89, 1], [.9, -.36, -1], [.97, -.2, -1], [.93, .42, 1], [.82, .58, 1], [.4, .92, -1], [.26, .97, -1]]
const RING = [...HALF, ...HALF.map(([x, z, e]) => [-x, z, -e]).reverse()]

// `list`: [where along the piece in mm, radius, {rim, tone, kind, lit, cut}]. `cut` moves the inner side of a ring along the
// piece, so that a bent knee has room there.
function sleeve(f, list) {
  let last = null
  for (const [y, r, {rim = 0, tone = paint, kind = 0, lit = false, cut = 0, lamp = 0} = {}] of list) {
    const row = RING.map(([x, z, ridge], i) => {
      const slot = i < 2 || i > RING.length - 3, deep = lit && (i === 0 || i === RING.length - 1)
      return f.corner(x * r, y + cut * (z + 1) / 2, (z + (deep ? .075 / r : 0)) * r, deep ? dark : tone, kind ? 0 : ridge, slot && lit && !deep ? .5 : rim, deep ? 1 : lamp, kind)
    })
    row.push(row[0]); if (last) f.skin(last, row, true); last = row
  }
}
function ball(f, y, r, tone, kind = 1) {
  let last = null
  for (let j = 0; j <= 12; j++) { const b = j / 12 * PI, row = Array.from({length: 21}, (_, i) => { const a = i / 20 * PI * 2; return f.corner(r * sin(b) * sin(a), y - r * cos(b), r * sin(b) * cos(a), tone, 0, 0, 0, kind) }); if (last) f.skin(last, row); last = row }
}
// A flat arm beside the knee, round at the end, from the sleeve to the pin.
function arm(f, side, y0, y1, wide, round, x0, x1) {
  const out = []; for (let i = 0; i <= 12; i++) { const a = -PI / 2 + i / 12 * PI; out.push([y1 + round * cos(a), round * sin(a)]) }
  out.push([y0, wide], [y0, -wide]); const mid = [(y0 + y1) / 2, 0], row = (x, k, rim) => { const list = out.map(([y, z]) => f.corner(x * side, mid[0] + (y - mid[0]) * k, z * k, paint, 0, rim)); list.push(list[0]); return list }
  const rows = [row(x0, 1, .2), row(x1 - .035, 1, 1), row(x1, .93, 1), row(x1, .86, 0), row(x1, .02, 0)]; for (let i = 1; i < rows.length; i++) f.skin(rows[i - 1], rows[i], side < 0)
}
// A claw: a hook that tapers to a point.
function claw(f, side, path) {
  const curve = new T.CatmullRomCurve3(path.map(([x, y, z]) => new T.Vector3(x * side, y, z))), p = new T.Vector3(), t = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(); let last = null
  for (let j = 0; j <= 14; j++) {
    const k = j / 14; curve.getPointAt(k, p); curve.getTangentAt(k, t); a.set(1, 0, 0).addScaledVector(t, -t.x).normalize(); b.crossVectors(t, a)
    const r = lerp(.085, .012, k ** 1.3), row = Array.from({length: 9}, (_, i) => { const w = i / 8 * PI * 2; return f.corner(p.x + r * (a.x * cos(w) + b.x * 1.35 * sin(w)), p.y + r * (a.y * cos(w) + b.y * 1.35 * sin(w)), p.z + r * (a.z * cos(w) + b.z * 1.35 * sin(w)), steel, 0, k, 0, 1) })
    if (last) f.skin(last, row, true); last = row
  }
}

function thigh() {
  const f = forge(), L = LONG[0], [from, to] = SLEEVES[0].map(t => t * L), end = {cut: -.62}
  ball(f, .12, .8, dark) // the hip turns in it, half of it is in the fur
  sleeve(f, [
    [from - .1, .76, {tone: dark}], [from - .06, .84, {rim: .7}], [from + .02, .9, {rim: .8}], [from + .12, .935], [from + .22, .945, {rim: .7}], [from + .24, .915, {tone: dark}], [from + .31, .915, {tone: dark}],
    [from + .33, .95, {rim: 1}], [from + .4, .97], [1.45, .965], [1.47, .965, {lit: true}], [1.9, .955, {lit: true}], [2.6, .925, {lit: true}], [2.62, .925],
    [3.02, .885], [3.05, .87, {rim: .8}], [3.07, .83, {tone: dark}], [3.13, .825, {tone: dark}], [3.15, .86, {rim: .8}], [3.2, .865],
    [3.6, .82, {cut: -.2}], [to + .1, .775, end], [to + .17, .77, {...end, rim: .9}], [to + .2, .74, {...end, rim: 1}], [to + .19, .69, {...end, rim: .6}], [to, .65, {...end, tone: dark}], [to - .4, .63, {...end, tone: dark}]
  ])
  for (const s of [-1, 1]) {
    arm(f, s, to - .5, L, .3, .33, .5, .645)
    f.knob(L, 0, s, [[.64, .27, brass, 1], [.685, .265, brass, 1], [.705, .24, brass, 1], [.705, .18, steel], [.69, .165, dark], [.69, .14, dark, 0, .3], [.7, .12, dark, 0, 1], [.722, .07, dark, 0, 1], [.73, .001, dark, 0, 1]])
  }
  return f.geometry()
}
function shin() {
  const f = forge(), L = LONG[1], [from, to] = SLEEVES[1].map(t => t * L), start = {cut: .62}, end = {cut: -.36}
  ball(f, 0, .47, dark)
  sleeve(f, [
    [from + .2, .54, {...start, tone: dark}], [from - .16, .56, {...start, tone: dark}], [from - .2, .62, {...start, rim: .6}], [from - .19, .68, {...start, rim: 1}], [from - .14, .715, {...start, rim: .9}], [from - .05, .73, start],
    [1, .735, {cut: .25}], [1.35, .725], [1.37, .725, {lit: true}], [2, .69, {lit: true}], [2.55, .64, {lit: true}], [2.57, .64],
    [2.95, .6], [2.98, .59, {rim: .8}], [3, .555, {tone: dark}], [3.05, .55, {tone: dark}], [3.07, .58, {rim: .8}], [3.12, .583],
    [3.7, .52, {cut: -.12}], [to - .02, .475, end], [to, .5, {...end, tone: steel, kind: 1}], [to + .13, .5, {...end, tone: steel, kind: 1}], [to + .17, .47, {...end, tone: steel, kind: 1}], [to + .15, .42, {...end, tone: dark}], [to - .2, .4, {...end, tone: dark}]
  ])
  return f.geometry()
}
function foot() {
  const f = forge(), L = LONG[2], [from, to] = SLEEVES[2].map(t => t * L), start = {cut: .34}
  ball(f, 0, .3, dark)
  sleeve(f, [
    [from + .1, .32, {...start, tone: dark}], [from - .12, .33, {...start, tone: dark}], [from - .15, .37, {...start, rim: .8}], [from - .12, .425, {...start, rim: 1}], [from - .04, .44, start],
    [1.1, .425], [1.8, .375], [to - .24, .335], [to - .22, .33, {rim: .8}], [to - .2, .3, {tone: dark}], [to - .15, .3, {tone: dark}], [to - .13, .325, {tone: steel, kind: 1}], [to + .1, .3, {tone: steel, kind: 1}], [to + .14, .27, {tone: steel, kind: 1}], [to + .1, .22, {tone: dark}],
    // What it stands on is soft.
    [to + .1, .21, {tone: rubber, kind: -1}], [L - .5, .215, {tone: rubber, kind: -1}], [L - .16, .185, {tone: rubber, kind: -1}], [L - .03, .12, {tone: rubber, kind: -1}], [L, .01, {tone: rubber, kind: -1}]
  ])
  for (const s of [-1, 1]) claw(f, s, [[.1, to - .12, -.24], [.15, to + .42, -.36], [.19, L - .52, -.47], [.2, L - .17, -.36]])
  return f.geometry()
}

// The pieces are the same for everybody, and kept as long as somebody wears them.
let pieces = null, users = 0
export function createLegs(scene, layer = 0) {
  pieces ??= [thigh(), shin(), foot()]; users++
  const root = new T.Group(), {metal, energy} = alloy(LAMPS.legs), m = new T.Matrix4(), size = new T.Vector3()
  root.name = 'Bionic legs'; root.visible = false
  const sets = pieces.map(g => {
    const mesh = new T.InstancedMesh(g, metal, 8); mesh.layers.set(layer); mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false // they stand in the world and are seen when the spider is
    root.add(mesh); return mesh
  })
  scene.add(root)
  let progress = 0, seconds = 0, gear = null, disposed = false
  function update(dt, spider, armed, visible, seen = true) {
    progress = clamp(progress + dt * (armed ? 1 / 1.12 : -1 / .38), 0, 1)
    const on = visible && progress > 0; root.visible = on && seen; gear = spider.gear
    if (!on) { gear.y = gear.w = 0; return }
    seconds += dt; energy.value = .8 + .1 * cos(2.6 * seconds) + 1.1 * sin(progress * PI)
    gear.y = progress; gear.w = energy.value; if (!seen) return
    // From the hips to the claws. Every piece grows out of its joint, around the leg and never through it.
    sets.forEach((mesh, j) => {
      mesh.count = 0
      for (const {row, side, bones, bone, parts} of spider.legs) {
        const k = eased(progress, extends_(row, j)); if (k < .001) continue
        const fat = parts[0].r0 / .8, r = fat * (1 + .16 * sin(PI * k) - .25 * (1 - k) ** 4)
        m.makeRotationY(side * .5 * (1 - k)).scale(size.set(r, bone[j] / LONG[j] * k, r))
        mesh.setMatrixAt(mesh.count++, m.premultiply(bones[j].matrixWorld))
      }
      mesh.instanceMatrix.needsUpdate = true
    })
  }
  function dispose() {
    if (disposed) return; disposed = true
    if (gear) gear.y = gear.w = 0
    root.removeFromParent(); for (const mesh of sets) mesh.dispose(); metal.dispose()
    if (!--users) { for (const g of pieces) g.dispose(); pieces = null }
  }
  return {update, dispose}
}

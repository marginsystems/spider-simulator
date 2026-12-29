// The bionic shell: six plates that lie over each other like those of an armadillo, made to the shape of the abdomen under
// the fur. Light comes out from between them. Lengths are the millimetres of the abdomen's own frame.
import * as T from 'three'
import {alloy, forge, TONES} from './alloy.js'
import {tailShape} from '../spider.js'
import {LINES, PLATES, LAP, LAMPS, sweep, side, unfolds, eased} from '../fit.js'

const {cos, sin, abs, exp, sign, max, min, PI} = Math, {clamp, lerp, smoothstep} = T.MathUtils
const {steel, brass, dark, shell: paint} = TONES

// ---------- the shape ----------
// Every corner is kept as the plate it is on, the angle from the middle of the back, `w` along the abdomen, and its
// height over the skin. So a plate can be put where it is on its way out as well.
const HALF = 26, CREASES = [.52, 1.08] // two folds run along each side of the back
const ACROSS = [0, .03, .06, .1, .16, .24, .34, .43, .49, .52, .55, .62, .72, .82, .92, 1, 1.05, 1.08, 1.11]
const crease = a => CREASES.reduce((h, c) => h + max(0, 1 - abs(a - c) / .3) ** 1.5 * .085, .13 * exp(-((a / .1) ** 2)))
const edgy = a => max(...CREASES.map(c => 1 - smoothstep(abs(a - c), .0, .035)), 1 - smoothstep(a, .015, .06)) // where paint wears off
function make() {
  const f = forge(), param = [], plate = []
  const put = (i, angle, w, lift, ...look) => { param.push(i, angle, w, lift); plate.push(i / (PLATES - 1)); return f.corner(0, 0, 0, ...look) }
  for (let i = 0; i < PLATES; i++) {
    const front = LINES[i], rear = LINES[i + 1] - LAP, at = v => front + (rear - front) * v
    // Along the plate: w, height, what it looks like. The front of each lies under the one before, and there is the light.
    const start = i ? [[front + .03, .13], [front - LAP + .016, .17, {lamp: .5}], [front - LAP + .004, .2, {lamp: .9}], [front - LAP - .005, .21, {lamp: .35}], [front - LAP - .016, .22, {lamp: .07}], [front - LAP - .045, .24]]
      : [[front + .035, -.3], [front, -.06], [front - .03, .12, {rim: .5}], [front - .06, .22, {rim: .35}], [front - .1, .27]]
    const rows = [...start, [at(.5), .33], [at(.64), .37], [at(.78), .41], [at(.8), .4, {tone: dark}], [at(.812), .375, {tone: dark}], [at(.824), .4, {tone: dark}], [at(.845), .425],
      [rear + .02, .465, {rim: .35}], [rear + .008, .47, {rim: 1}], [rear, .44, {rim: 1}], [rear - .003, .38, {rim: 1}], [rear + .003, .31, {rim: .7}], [rear + .03, .28, {tone: dark}], [front - (front - rear) * .6, .27, {tone: dark}]]
    let last = null
    for (const [w, lift, {tone = paint, rim = 0, lamp = 0} = {}] of rows) {
      const v = clamp((LINES[i] - w) / (LINES[i] - LINES[i + 1]), 0, 1), wide = side(i, v), row = []
      for (let n = -HALF; n <= HALF; n++) {
        const u = abs(n) / HALF, a = u < .7 ? pick(u / .7, wide) : lerp(pick(1, wide), wide, 1 - max(0, 1 - (u - .7) / .3) ** 1.6), hem = smoothstep(a, wide - .16, wide)
        const up = w > front - .02 && !i ? lift : lift + crease(a) * smoothstep(v, i ? .1 : .25, .6) * (1 - hem)
        row.push(put(i, a * (n < 0 ? -1 : 1), w + sweep(a), lerp(up, tone === dark ? -.3 : -.13, hem ** 1.5), tone, 0, max(rim * (1 - hem * .6), edgy(a) * (tone === dark ? 0 : .7) * smoothstep(v, .15, .5), tone === dark ? 0 : .75 * smoothstep(a, wide - .1, wide - .05)), lamp * (1 - smoothstep(a, wide - .75, wide - .3))))
      }
      if (last) f.skin(last, row); last = row
    }
    // Small brass studs hold it, on the folds of the back.
    for (const s of [-1, 1]) for (const c of CREASES) if (c < side(i, .7) - .25) {
      let ring = null; const w0 = at(.9) + sweep(c)
      for (const [r, h, rim] of [[.15, .4, 0], [.14, .53, 1], [.1, .57, 1], [.001, .59, 1]]) { const row = Array.from({length: 13}, (_, n) => { const t = n / 12 * PI * 2; return put(i, s * (c + r * sin(t) / 4.05), w0 + r * cos(t) / 6.1, h, brass, 0, rim, 0, 1) }); if (ring) f.skin(ring, row, true); ring = row }
    }
  }
  return {f, param, plate}
}
// The folds get their own corners on every plate, however wide it is.
function pick(u, wide) { const k = u * (ACROSS.length - 1), i = min(ACROSS.length - 2, Math.floor(k)), top = min(1.11, wide - .2); return lerp(ACROSS[i], ACROSS[i + 1], k - i) * top / 1.11 }

const d = new T.Vector3(), out = new T.Vector3()
// At `progress` 0 all of it is a line inside the abdomen, right under the back. Each plate rises there, folds down around
// the sides and slides back from under the one in front of it.
function place({param}, progress, to) {
  const k = Array.from({length: PLATES}, (_, i) => eased(progress, unfolds(i)))
  for (let n = 0; n < param.length / 4; n++) {
    const i = param[n * 4], go = k[i], a = param[n * 4 + 1] * go, w = clamp(param[n * 4 + 2] + (i ? .2 : .08) * (1 - go), -1, 1), lift = lerp(-.75, param[n * 4 + 3], min(1, go * 1.6)) + .5 * sin(PI * go) * go, s = Math.sqrt(1 - w * w)
    d.set(sin(a) * s, cos(a) * s, w); tailShape(d, out); to[n * 3] = out.x + lift * d.x; to[n * 3 + 1] = out.y + lift * d.y; to[n * 3 + 2] = out.z + 1 + lift * w // the abdomen turns about the waist, 1 mm behind its own middle
  }
}

let form = null, users = 0
function formed() {
  const made = make(), g = (place(made, 1, made.f.at), made.f.geometry()); g.setAttribute('plate', new T.Float32BufferAttribute(made.plate, 1)); return {...made, g}
}
export function createShell(scene, layer = 0) {
  form ??= formed(); users++
  const {metal, energy, flex, cast} = alloy(LAMPS.shell, {plates: true}), mesh = new T.Mesh(form.g, metal), {g} = form
  mesh.name = 'Bionic shell'; mesh.customDepthMaterial = cast; mesh.layers.set(layer); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh)
  let progress = 0, seconds = 0, pitch = 0, turn = 0, moving = null, shown = 1, gear = null, disposed = false
  // Whoever is putting it on has a shape of their own for that second. Worn, it is the same one for everybody.
  function shape() {
    if (progress === 1) { mesh.geometry = g; return }
    if (!moving) { moving = new T.BufferGeometry(); for (const name in g.attributes) moving.setAttribute(name, g.attributes[name]); for (const name of ['position', 'normal']) moving.setAttribute(name, g.attributes[name].clone().setUsage(T.DynamicDrawUsage)); moving.setIndex(g.index); moving.boundingSphere = g.boundingSphere }
    mesh.geometry = moving; if (shown === progress) return; shown = progress
    place(form, progress, moving.attributes.position.array); moving.attributes.position.needsUpdate = true; moving.computeVertexNormals()
  }
  function update(dt, tail, armed, visible, seen = true) {
    progress = clamp(progress + dt * (armed ? 1 / .98 : -1 / .43), 0, 1)
    const on = visible && progress > 0; mesh.visible = on && seen; gear = tail.userData.gear
    if (!on) { gear.x = gear.z = 0; return }
    seconds += dt; energy.value = .85 + .12 * sin(2.2 * seconds) + 1.2 * sin(progress * PI)
    gear.x = progress; gear.z = energy.value; if (!seen) return
    shape()
    // The plates follow a turn of the abdomen a moment later, the last one most.
    pitch = T.MathUtils.damp(pitch, tail.rotation.x, 13, dt); turn = T.MathUtils.damp(turn, tail.rotation.y, 13, dt)
    flex.value.set(clamp(pitch - tail.rotation.x, -.16, .16), clamp(turn - tail.rotation.y, -.16, .16)).multiplyScalar(.5)
    mesh.matrix.copy(tail.matrixWorld); mesh.matrixWorldNeedsUpdate = true
  }
  function dispose() {
    if (disposed) return; disposed = true
    if (gear) gear.x = gear.z = 0
    mesh.removeFromParent(); metal.dispose(); cast.dispose(); moving?.dispose()
    if (!--users) { g.dispose(); form = null }
  }
  return {update, dispose}
}

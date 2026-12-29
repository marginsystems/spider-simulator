// Where the end of the swatter's rod really goes: every phase, the corners and the middle of the table, and the widest turns.
import * as T from 'three'
globalThis.document ??= {baseURI: 'http://x/'}
const {createSwatter} = await import('../../src/swatter.js')
const flat = {raycastFirst: ray => { const {x, z} = ray.origin; const on = Math.abs(x) <= .86 && Math.abs(z) <= .48; return {point: new T.Vector3(x, on ? 0 : -.76, z)} }}
const none = {lock() {}, swing() {}, hit() {}}, vel = new T.Vector3(), end = new T.Vector3(), grip = new T.Vector3(), all = new T.Box3(), rows = []
const GRIP = .56 // the middle of a fist, 6 cm in from the rod's end at .68
for (const x of [-.84, 0, .84]) for (const z of [-.46, -.2, 0, .46]) for (const yaw of [-.45, 0, .45]) {
  const s = createSwatter(new T.Scene(), flat), p = new T.Vector3(x, .003, z); s.start(p, 1); s.yaw = yaw
  const by = {}
  for (let i = 0; i < 400 && s.phase !== 'away'; i++) {
    s.update(1 / 120, p, vel, true, none); if (s.phase === 'away') break; s.g.updateMatrixWorld(true)
    end.set(0, .002, .68).applyMatrix4(s.g.matrixWorld); grip.set(0, .002, GRIP + .06).applyMatrix4(s.g.matrixWorld); all.expandByPoint(grip)
    const b = by[s.phase] ??= {y0: 9, y1: -9}; b.y0 = Math.min(b.y0, grip.y); b.y1 = Math.max(b.y1, grip.y); if (s.phase === 'stay' && s.t < .1) b.at = grip.toArray().map(v => +v.toFixed(3))
  }
  rows.push({x, z, yaw, by})
}
console.log('grip box', all.min.toArray().map(v => v.toFixed(3)), all.max.toArray().map(v => v.toFixed(3)))
let bad = 0
for (const {x, z, yaw, by} of rows) { const [gx, gy, gz] = by.stay.at, over = Math.abs(gx) < .86 && gz < .48 + .045; if (over) bad++; console.log(`head x ${x} z ${z} yaw ${yaw}: at rest grip ${by.stay.at} ${over ? 'OVER THE TABLE, fist ' + ((.042 - gy) * 1000).toFixed(0) + ' mm into it' : 'clear of the edge'} | ` + Object.entries(by).map(([k, v]) => `${k} ${v.y0.toFixed(2)}..${v.y1.toFixed(2)}`).join(' ')) }
console.log('targets where a round fist cannot be:', bad, 'of', rows.length)

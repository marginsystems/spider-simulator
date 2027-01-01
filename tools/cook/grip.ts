import * as T from 'three'
import type {Phase} from '../../src/swatter.ts'

interface Span {
  y0: number
  y1: number
  at?: number[]
}
interface Row {
  x: number
  z: number
  yaw: number
  by: Partial<Record<Phase, Span>>
}

;(globalThis as {document?: Pick<Document, 'baseURI'>}).document ??= {baseURI: 'http://x/'}
const {createSwatter} = await import('../../src/swatter.ts')
const flat = {
  raycastFirst: (ray: {origin: T.Vector3Like}) => {
    const {x, z} = ray.origin
    const on = Math.abs(x) <= 0.86 && Math.abs(z) <= 0.48
    return {point: new T.Vector3(x, on ? 0 : -0.76, z)} as T.Intersection
  },
}
const none = {lock() {}, swing() {}, hit() {}},
  vel = new T.Vector3(),
  end = new T.Vector3(),
  grip = new T.Vector3(),
  all = new T.Box3(),
  rows: Row[] = []
const GRIP = 0.56
for (const x of [-0.84, 0, 0.84])
  for (const z of [-0.46, -0.2, 0, 0.46])
    for (const yaw of [-0.45, 0, 0.45]) {
      const s = createSwatter(new T.Scene(), flat),
        p = new T.Vector3(x, 0.003, z)
      s.start(p, 1)
      s.yaw = yaw
      const by: Row['by'] = {}
      for (let i = 0; i < 400 && s.phase !== 'away'; i++) {
        s.update(1 / 120, p, vel, true, none)
        if ((s.phase as Phase) === 'away') break
        s.g.updateMatrixWorld(true)
        end.set(0, 0.002, 0.68).applyMatrix4(s.g.matrixWorld)
        grip.set(0, 0.002, GRIP + 0.06).applyMatrix4(s.g.matrixWorld)
        all.expandByPoint(grip)
        const b = (by[s.phase] ??= {y0: 9, y1: -9})
        b.y0 = Math.min(b.y0, grip.y)
        b.y1 = Math.max(b.y1, grip.y)
        if (s.phase === 'stay' && s.t < 0.1) b.at = grip.toArray().map(v => +v.toFixed(3))
      }
      rows.push({x, z, yaw, by})
    }
console.log(
  'grip box',
  all.min.toArray().map(v => v.toFixed(3)),
  all.max.toArray().map(v => v.toFixed(3)),
)
let bad = 0
for (const {x, z, yaw, by} of rows) {
  const [gx, gy, gz] = by.stay!.at!,
    over = Math.abs(gx) < 0.86 && gz < 0.48 + 0.045
  if (over) bad++
  console.log(
    `head x ${x} z ${z} yaw ${yaw}: at rest grip ${by.stay!.at!} ${over ? 'OVER THE TABLE, fist ' + ((0.042 - gy) * 1000).toFixed(0) + ' mm into it' : 'clear of the edge'} | ` +
      Object.entries(by)
        .map(([k, v]) => `${k} ${v.y0.toFixed(2)}..${v.y1.toFixed(2)}`)
        .join(' '),
  )
}
console.log('targets where a round fist cannot be:', bad, 'of', rows.length)

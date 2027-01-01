import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4, Vector3, Vector4} from 'three'
import {createSun} from '../src/sun.ts'
import type {Sun} from '../src/sun.ts'

const DIR = new Vector3(0.5, 0.7, 0.3).normalize(),
  risen = () => {
    const s = createSun()
    s.rise(DIR, 3, {sun: 4096, close: 2048})
    return s
  }
const texel = ({close}: Sun, p: Vector3) => {
  const c = close.shadow.camera
  close.shadow.updateMatrices(close)
  const v = new Vector4(p.x, p.y, p.z, 1).applyMatrix4(
    new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse),
  )
  return [v.x, v.y].map(k => ((k / v.w) * 0.5 + 0.5) * 2048)
}

test('the close shadow map only ever moves by whole texels', () => {
  const s = risen(),
    spot = new Vector3(0.01, 0, 0.02),
    p = new Vector3(),
    from: number[] = []
  for (let i = 0; i < 200; i++) {
    p.set(Math.sin(i * 0.7) * 0.03, 0.004 + i * 0.00001, Math.cos(i * 1.3) * 0.03)
    s.follow(p, 0.13)
    const now = texel(s, spot)
    if (!i) from.push(...now)
    for (const k of [0, 1]) {
      const off = now[k] - from[k]
      assert.ok(Math.abs(off - Math.round(off)) < 0.01, `step ${i} moved by ${off}`)
    }
  }
})
test('it stays on the animal, and leaves the point it is given alone', () => {
  const s = risen(),
    p = new Vector3(0.4, 0.02, -0.3),
    was = p.clone()
  s.follow(p, 0.055)
  assert.deepEqual(p.toArray(), was.toArray())
  assert.ok(s.close.target.position.distanceTo(p) < ((0.055 * 2) / 2048) * 1.5)
  assert.ok(s.close.position.clone().sub(s.close.target.position).normalize().distanceTo(DIR) < 1e-6)
  assert.equal(s.close.shadow.camera.right, 0.055)
  s.follow(p, 0.13)
  assert.equal(s.close.shadow.camera.right, 0.13)
})

// @ts-nocheck
import {writeFileSync} from 'node:fs'
import {shape} from '../table.ts'
const CELL = 0.02,
  X = 0.86,
  Z = 0.48,
  WIDE = Math.round((2 * X) / CELL) + 1,
  DEEP = Math.round((2 * Z) / CELL) + 1,
  high = new Float32Array(WIDE * DEEP),
  p = await shape(n => /^(table|prop):/.test(n))
for (let i = 0; i < p.length; i += 9) {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.subarray(i, i + 9),
    n = Math.max(
      1,
      Math.ceil(
        (Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)) / CELL) * 2,
      ),
    )
  for (let u = 0; u <= n; u++)
    for (let v = 0; v <= n - u; v++) {
      const s = u / n,
        t = v / n,
        x = ax + (bx - ax) * s + (cx - ax) * t,
        y = ay + (by - ay) * s + (cy - ay) * t,
        z = az + (bz - az) * s + (cz - az) * t,
        k = Math.round((x + X) / CELL),
        j = Math.round((z + Z) / CELL)
      if (k >= 0 && j >= 0 && k < WIDE && j < DEEP && y < 0.41) high[j * WIDE + k] = Math.max(high[j * WIDE + k], y)
    }
}
const text = Array.from(high, h => Math.min(35, Math.ceil(Math.max(0, h - 0.004) * 100)).toString(36)).join('')
writeFileSync(
  'src/cook/table.ts',
  `// How high things stand on the table, in whole centimetres, one letter for every ${CELL * 100} cm. Made by tools/cook/heights.mjs.
export const CELL = ${CELL}, WIDE = ${WIDE}, DEEP = ${DEEP}
const rows = \`
${Array.from({length: DEEP}, (_, j) => text.slice(j * WIDE, (j + 1) * WIDE)).join('\n')}\`
export const heights = Float32Array.from(rows.replace(/\\s/g, ''), c => parseInt(c, 36) / 100)
`,
)
console.log(WIDE, 'x', DEEP, 'highest', Math.max(...high).toFixed(3))

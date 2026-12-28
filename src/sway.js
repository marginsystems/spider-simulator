// How a strand gives. Whoever draws it, hangs from it or holds it with a claw asks here where it is,
// so the silk, the body and the feet always agree. A rider bends it into a soft corner under its weight.
// Once it lets go that corner breaks up into the standing waves of a plucked string, which soon die down.
import {Vector3} from 'three'

const V = Vector3, WAVES = 8, {PI, sin, cos, exp, abs, min, max, sqrt} = Math
export const DRAWN = 80 // most points it is ever drawn with
const SOFT = .009, CLOSE = 24, REST = DRAWN - CLOSE // m either side of the load that bends round, points spent there, and on the whole

export function createSway({points, size, length}) {
  const last = points.length - 1, lean = points.map(() => new V()), run = new V(), out1 = new V(), shape = [], q = [], p = [], where = new Float64Array(DRAWN)
  // Slopes for a smooth curve through the knots, however unevenly they are spaced.
  for (let i = 0; i <= last; i++) {
    const a = max(0, i - 1), b = min(last, i + 1), h0 = size[i] - size[a], h1 = size[b] - size[i]
    if (h0 > 0) lean[i].addScaledVector(run.subVectors(points[i], points[a]), (h1 > 0 ? h1 / (h0 + h1) : 1) / h0)
    if (h1 > 0) lean[i].addScaledVector(run.subVectors(points[b], points[i]), (h0 > 0 ? h0 / (h0 + h1) : 1) / h1)
  }
  for (let n = 0; n < WAVES; n++) { q.push(new V()); p.push(new V()) }
  for (let i = 0; i < DRAWN; i++) shape.push(new V())
  const load = new V(), held = new V(), tone = 40 * (.48 / max(.12, length)) ** .6 // rad/s, the slowest wave
  let on = false, at0 = 0, cap = 0, peak = 1, ringing = false, version = 0

  function find(a) { let lo = 1, hi = last; while (lo < hi) { const mid = lo + hi >> 1; if (size[mid] < a) lo = mid + 1; else hi = mid } return lo }
  // The strand at rest, `a` metres from its first knot.
  function rest(a, out) {
    a = min(length, max(0, a)); const j = find(a), i = j - 1, h = size[j] - size[i] || 1, t = (a - size[i]) / h, t2 = t * t, t3 = t2 * t
    return out.copy(points[i]).multiplyScalar(2 * t3 - 3 * t2 + 1).addScaledVector(points[j], 3 * t2 - 2 * t3).addScaledVector(lean[i], (t3 - 2 * t2 + t) * h).addScaledVector(lean[j], (t3 - t2) * h)
  }
  function along(a, out) {
    a = min(length, max(0, a)); const j = find(a), i = j - 1, h = size[j] - size[i] || 1, t = (a - size[i]) / h, t2 = t * t
    return out.copy(points[j]).sub(points[i]).multiplyScalar((6 * t - 6 * t2) / h).addScaledVector(lean[i], 3 * t2 - 4 * t + 1).addScaledVector(lean[j], 3 * t2 - 2 * t).normalize()
  }
  // How far it is bent at `a`, as a part of what it gives under the load itself.
  function corner(a) {
    if (a <= 0 || a >= length) return 0
    const up = a < at0 ? a / at0 : (length - a) / (length - at0), d = abs(a - at0)
    return (d < cap ? up - (1 / at0 + 1 / (length - at0)) * (cap - d) ** 2 / (4 * cap) : up) / peak
  }
  function wave(a, out) { for (let n = 0; n < WAVES; n++) out.addScaledVector(q[n], sin((n + 1) * PI * a / length)); return out }
  function give(a, out) {
    out.set(0, 0, 0); if (ringing) wave(a, out)
    if (on) out.addScaledVector(load, corner(a)).addScaledVector(held, -corner(a))
    return out
  }
  const at = (a, out) => rest(a, out).add(give(min(length, max(0, a)), out1))
  // A weight at `a` that has pulled the strand `by` metres away from its rest.
  function bear(a, by) {
    at0 = min(length - .0005, max(.0005, a)); on = true; load.copy(by); version++
    cap = min(SOFT, at0 * .9, (length - at0) * .9); peak = 1 - (1 / at0 + 1 / (length - at0)) * cap / 4
    held.set(0, 0, 0); if (ringing) wave(at0, held)
  }
  // It lets go. `kick` is how fast it shoved the strand away, m/s.
  function free(kick) {
    if (!on) return; on = false; ringing = true; version++; const t = at0 / length; held.multiplyScalar(-1).add(load)
    for (let n = 1; n <= WAVES; n++) {
      const s = sin(n * PI * t); q[n - 1].addScaledVector(held, 2 * s / (n * n * PI * PI * t * (1 - t)))
      if (kick) p[n - 1].addScaledVector(kick, s / n)
    }
    load.set(0, 0, 0)
  }
  // Something tugs at it: a claw that takes hold, somebody landing on it.
  function pluck(a, v) { ringing = true; for (let n = 1; n <= WAVES; n++) p[n - 1].addScaledVector(v, sin(n * PI * min(length, max(0, a)) / length) / n) }
  // Each wave is solved exactly, so the strand sounds the same at 30 frames a second and at 144.
  function step(dt) {
    if (!ringing || dt <= 0) return
    let most = 0
    for (let n = 0; n < WAVES; n++) {
      const w = tone * (n + 1), c = 4.6 + 2.6 * n, x = q[n], v = p[n], e = exp(-c * dt), k = cos(w * dt), s = sin(w * dt) / w
      for (const i of ['x', 'y', 'z']) { const a = x[i], b = v[i] + c * a; x[i] = e * (a * k + b * s); v[i] = e * (b * k - a * w * w * s) - c * x[i] }
      most = max(most, x.length(), v.length() / w)
    }
    version++; if (most < 2e-6) { ringing = false; for (let n = 0; n < WAVES; n++) { q[n].set(0, 0, 0); p[n].set(0, 0, 0) } }
    if (on) { held.set(0, 0, 0); if (ringing) wave(at0, held) }
  }
  // What to draw. Points crowd together where a claw may hold it, so the corner is round there too.
  function drawn() {
    if (!on && !ringing) return points
    let i = 0, j = 0, k = 0; const from = max(0, at0 - .024), to = min(length, at0 + .024)
    while (k < DRAWN) {
      const a = i < REST ? length * i / (REST - 1) : Infinity, b = j < CLOSE ? from + (to - from) * (j + .5) / CLOSE : Infinity
      if (a <= b) { where[k++] = a; i++ } else { where[k++] = b; j++ }
    }
    for (k = 0; k < DRAWN; k++) at(where[k], shape[k])
    return shape
  }
  // The place on the resting strand nearest to the way from `a` to `b`: how far off it is, how far along the strand, and how far along that way.
  const best = {d: 0, a: 0, k: 0}, d1 = new V(), d2 = new V(), r = new V()
  function near(a, b, from = 0, to = length) {
    best.d = Infinity; d1.subVectors(b, a); const long = d1.lengthSq()
    for (let i = 1; i <= last; i++) {
      if (size[i] < from || size[i - 1] > to) continue
      d2.subVectors(points[i], points[i - 1]); r.subVectors(a, points[i - 1]); const e = d2.lengthSq(), f = d2.dot(r), c = d1.dot(r), m = d1.dot(d2), den = long * e - m * m
      let s = long > 1e-14 && den > 1e-16 ? min(1, max(0, (m * f - c * e) / den)) : 0, t = e > 1e-16 ? (m * s + f) / e : 0
      if (t < 0) { t = 0; s = long > 1e-14 ? min(1, max(0, -c / long)) : 0 } else if (t > 1) { t = 1; s = long > 1e-14 ? min(1, max(0, (m - c) / long)) : 0 }
      const x = r.x + d1.x * s - d2.x * t, y = r.y + d1.y * s - d2.y * t, z = r.z + d1.z * s - d2.z * t, d = sqrt(x * x + y * y + z * z)
      if (d < best.d) { best.d = d; best.a = size[i - 1] + (size[i] - size[i - 1]) * t; best.k = s }
    }
    return best
  }
  return {length, points, rest, along, at, give, bear, free, pluck, step, drawn, near, get loaded() { return on }, get ringing() { return ringing }, get version() { return version }}
}

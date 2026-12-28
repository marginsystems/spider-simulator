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
  const loads = [], mix = new V(), released = new V(), tone = 40 * (.48 / max(.12, length)) ** .6 // rad/s, the slowest wave
  let lastGrip = 0, ringing = false, version = 0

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
  function corner(a, {at: at0, cap, peak}) {
    if (a <= 0 || a >= length) return 0
    const up = a < at0 ? a / at0 : (length - a) / (length - at0), d = abs(a - at0)
    return (d < cap ? up - (1 / at0 + 1 / (length - at0)) * (cap - d) ** 2 / (4 * cap) : up) / peak
  }
  function wave(a, out) { for (let n = 0; n < WAVES; n++) out.addScaledVector(q[n], sin((n + 1) * PI * a / length)); return out }
  function give(a, out) {
    out.set(0, 0, 0); if (ringing) wave(a, out)
    if (!loads.length) return out
    if (loads.length === 1) return out.addScaledVector(loads[0].bend, corner(a, loads[0]))
    // Each rider reports the whole deflection at its grip. Blend the nearest bends,
    // softening remote samples over half a claw span as spiders pass.
    mix.set(0, 0, 0); let total = 0
    for (const r of loads) {
      const d2 = (a - r.at) ** 2 + (r.key === undefined ? 0 : SOFT * SOFT / 4)
      if (!d2) return out.copy(r.by) // the local body's grip is exact
      const w = 1 / (d2 * d2)
      total += w; mix.addScaledVector(r.bend, w * corner(a, r))
    }
    return out.addScaledVector(mix, 1 / total)
  }
  const at = (a, out) => rest(a, out).add(give(min(length, max(0, a)), out1))
  // Cancel the waves at each grip so a departing rider cannot dislodge another.
  function pin(r) {
    r.bend.set(0, 0, 0); if (ringing) wave(r.at, r.bend)
    r.bend.negate().add(r.by)
  }
  // The unkeyed load belongs to the local player. A remote seat keeps its own key across frames.
  function bear(a, by, key) {
    let r = loads.find(r => r.key === key)
    if (!r) { r = {key, by: new V(), bend: new V()}; loads.push(r) }
    r.at = min(length - .0005, max(.0005, a)); r.by.copy(by); version++
    r.cap = min(SOFT, r.at * .9, (length - r.at) * .9); r.peak = 1 - (1 / r.at + 1 / (length - r.at)) * r.cap / 4
    pin(r)
  }
  // It lets go. `kick` is how fast it shoved the strand away, m/s.
  function free(kick, key) {
    const i = loads.findIndex(r => r.key === key); if (i < 0) return
    lastGrip = loads[i].at; const t = lastGrip / length
    // Only the bend lost with this grip goes into the departing wave.
    give(lastGrip, released); loads.splice(i, 1); released.sub(give(lastGrip, out1))
    ringing = true; version++
    for (let n = 1; n <= WAVES; n++) {
      const s = sin(n * PI * t); q[n - 1].addScaledVector(released, 2 * s / (n * n * PI * PI * t * (1 - t)))
      if (kick) p[n - 1].addScaledVector(kick, s / n)
    }
    for (const r of loads) pin(r)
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
    for (const r of loads) pin(r)
  }
  // What to draw. Points crowd together where a claw may hold it, so the corner is round there too.
  let sampled = -1
  function drawn() {
    if (!loads.length && !ringing) return points
    if (sampled === version) return shape
    sampled = version
    for (let i = 0; i < REST; i++) where[i] = length * i / (REST - 1)
    let k = REST
    for (let i = 0, count = max(1, loads.length); i < count; i++) {
      const a = loads[i]?.at ?? lastGrip, from = max(0, a - .024), to = min(length, a + .024)
      const n = Math.ceil((DRAWN - k) / (count - i))
      for (let j = 0; j < n; j++) where[k++] = from + (to - from) * (j + .5) / n
    }
    where.sort()
    for (k = 0; k < DRAWN; k++) at(where[k], shape[k])
    return shape
  }
  // The place on the resting strand nearest to the way from `a` to `b`: how far off it is, how far along the strand, and how far along that way.
  const runPoints = points, runSize = size
  const best = {d: 0, a: 0, k: 0}, d1 = new V(), d2 = new V(), r = new V()
  // Motion projects along the resting strand. A catch follows the actual
  // bow in the visible strand, even under a second spider's weight.
  function reach(a, b) {
    const curve = drawn()
    return curve === points ? near(a, b) : near(a, b, 0, length, curve, where)
  }
  function near(a, b, from = 0, to = length, points = runPoints, size = runSize) {
    best.d = Infinity; d1.subVectors(b, a); const long = d1.lengthSq()
    for (let i = 1; i < points.length; i++) {
      if (size[i] < from || size[i - 1] > to) continue
      d2.subVectors(points[i], points[i - 1]); r.subVectors(a, points[i - 1]); const e = d2.lengthSq(), f = d2.dot(r), c = d1.dot(r), m = d1.dot(d2), den = long * e - m * m
      let s = long > 1e-14 && den > 1e-16 ? min(1, max(0, (m * f - c * e) / den)) : 0, t = e > 1e-16 ? (m * s + f) / e : 0
      if (t < 0) { t = 0; s = long > 1e-14 ? min(1, max(0, -c / long)) : 0 } else if (t > 1) { t = 1; s = long > 1e-14 ? min(1, max(0, (m - c) / long)) : 0 }
      const x = r.x + d1.x * s - d2.x * t, y = r.y + d1.y * s - d2.y * t, z = r.z + d1.z * s - d2.z * t, d = sqrt(x * x + y * y + z * z)
      if (d < best.d) { best.d = d; best.a = size[i - 1] + (size[i] - size[i - 1]) * t; best.k = s }
    }
    return best
  }
  return {length, points, rest, along, at, give, bear, free, pluck, step, drawn, near, reach, get loaded() { return loads.length > 0 }, get ringing() { return ringing }, get version() { return version }}
}

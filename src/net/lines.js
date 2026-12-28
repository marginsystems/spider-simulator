// A strand belongs to its sender for one life. It is scenery for everyone
// else, never a source of movement, damage, or collision geometry.
import {Vector3} from 'three'
import {present, PRESENT_MS} from './track.js'
import {LIFE as SECONDS, WEAVE_LEVEL} from '../return-line.js'
import {createSway} from '../sway.js'

const MAX = 48, SCALE = 10000, LIFE = SECONDS * 1000, REPEAT = 2000
const {round, min, max} = Math

// Three signed shorts per point in tenths of a millimetre. Exactly eight
// base64 characters per point, leaving room for timing under the 480 B budget.
function encode(points) {
  if (!Array.isArray(points) || points.length < 2 || points.length > MAX) return ''
  const data = new DataView(new ArrayBuffer(6 * points.length))
  let offset = 0
  for (const point of points) for (const n of [point.x, point.y, point.z]) {
    if (!Number.isFinite(n) || Math.abs(n) > 1.6) return ''
    data.setInt16(offset, round(n * SCALE)); offset += 2
  }
  return btoa(String.fromCharCode(...new Uint8Array(data.buffer)))
}

function decode(path) {
  if (typeof path !== 'string' || path.length > 8 * MAX || path.length < 16 || path.length % 8 || /[^A-Za-z0-9+/]/.test(path)) return null
  const data = new DataView(Uint8Array.from(atob(path), c => c.charCodeAt(0)).buffer), points = []
  const read = i => data.getInt16(i) / SCALE
  const size = []
  let length = 0
  for (let i = 0; i < data.byteLength; i += 6) {
    const p = new Vector3(read(i), read(i + 2), read(i + 4))
    if (max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) > 1.6) return null
    const last = points.at(-1)
    if (last) {
      if (last.equals(p)) continue
      length += last.distanceTo(p)
      if (length > .81) return null // .8 m plus rounding of all 48 points
    }
    points.push(p); size.push(length)
  }
  return length >= .003 ? {points, size, length} : null
}

// How far along `sway` a rider is whose claws should be at `hold`. What was sent is exact to a millimetre, and an older version of the
// game counts from the knot it left. Where the body hangs tells the rest. Past a knot, where it stands up or steps down, it is less than 0 or more than the length.
const u = new Vector3()
export function along(sway, ride, hold) {
  const {length, points} = sway, d = min(length, ride.distance), rough = ride.t * length, {a} = sway.near(hold, hold)
  const by = v => Math.abs(length - 2 * d) < .03 ? Math.abs(v - a) : Math.abs(v - rough), s = by(d) <= by(length - d) ? d : length - d
  if (s < .0015) { const off = u.subVectors(hold, points[0]).dot(sway.along(0, v)); if (off < 0) return max(-.015, off) }
  if (s > length - .0015) { const off = u.subVectors(hold, points.at(-1)).dot(sway.along(length, v)); if (off > 0) return length + min(.015, off) }
  return min(length, max(0, min(s + .0012, max(s - .0012, a))))
}
const v = new Vector3()

const active = (r, now) => r?.here && !r.recorded && r.state?.level >= WEAVE_LEVEL && present(r.state, now) && !r.state.over && !r.state.beaten && !r.state.flat

export function createLines(rivals, send) {
  let source, path = '', left = 0, previous = '', sent = -Infinity, due = 0
  const visible = []
  function show(line, seconds) {
    const points = line?.points
    if (source !== points) { source = points; path = encode(points) }
    left = path && Number.isFinite(seconds) ? round(max(0, min(LIFE, seconds * 1000))) : 0
  }
  // Send after the game events, at most twice a second even during a rush
  // of joins. Repeat for a late arrival or if the relay dropped an event.
  function step(now, run) {
    if (now - sent < 500) return
    // While the owner finishes a last trip, a path with no time left
    // stays visible only to peers already watching the ride.
    if (path && !left) return
    const current = left ? path : ''
    if (current === previous && (!current || now < due)) return
    sent = now
    if (send({k: 'silk', run, at: round(now), left, path: current})) {
      previous = current; due = now + REPEAT
    }
  }
  function hear(from, e, now) {
    if (e?.k !== 'silk') return
    const r = rivals.get(from)
    if (!active(r, now) || e.run !== r.state.run || !Number.isInteger(e.at) || Math.abs(now - e.at) >= PRESENT_MS ||
        e.at <= r.silkStamp || !Number.isInteger(e.left) || e.left < 0 || e.left > LIFE) return
    if (!e.left && e.path === '') { r.silk = null; r.silkStamp = e.at; return }
    if (e.at + e.left <= now || !e.left) return
    let line = r.silk
    if (!line || line.path !== e.path || line.run !== e.run) {
      const shape = decode(e.path)
      if (!shape) return
      line = r.silk = {...shape, sway: createSway(shape), path: e.path, run: e.run, local: false, until: Infinity}
    }
    line.until = min(line.until, e.at + e.left, now + LIFE)
    r.silkStamp = e.at
  }
  function read(now) {
    visible.length = 0
    for (const r of rivals.values()) {
      const line = r.silk
      if (!line) continue
      const finishing = r.state?.riding && now - line.until < PRESENT_MS
      if (!active(r, now) || r.state.run !== line.run || (now >= line.until ? !finishing : now - r.silkStamp >= PRESENT_MS)) { r.silk = null; continue }
      line.left = max(0, (line.until - now) / 1000)
      line.age = LIFE / 1000 - line.left
      line.grip = r.body?.pose?.run === line.run && r.body.pose.riding ? r.body.riding?.grip || null : null
      visible.push(line)
    }
    return visible
  }
  function reset() {
    sent = -Infinity; due = 0; previous = ''
    for (const r of rivals.values()) { r.silk = null; r.silkStamp = undefined }
  }
  return {show, step, hear, read, reset, greet() { due = 0 }}
}

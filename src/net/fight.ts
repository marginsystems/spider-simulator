// @ts-nocheck
export const MOST = 3
export const MERCY = 1500,
  HEAL = 9000,
  SAFE = 4000,
  AFTER = 8000,
  SETTLED = 30_000
export const HIT = 50,
  BEAT = 300,
  RESCUE = 250
export const NEAR = 0.021,
  FAR = 0.16,
  GONE = 2500
export const NOTHING = 0,
  STRUCK = 1,
  BEATEN = 2,
  CLASH = 3,
  SAVED = 4
const CROSSING = 350
const LAST_POSE = 1000

const {hypot, round, max, min} = Math,
  whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b,
  WIDE = 30_000
const gap = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  three = a => Array.isArray(a) && a.length === 3 && a.every(n => whole(n, -WIDE, WIDE))

export function createNerve() {
  const s = {
    left: MOST,
    last: -1e15,
    until: -1e15,
    come(t, safe = SAFE) {
      s.left = MOST
      s.last = -1e15
      s.until = t + safe
    },
    safe: t => t < s.until || t - s.last < MERCY,
    take(t, leaping = false) {
      if (s.safe(t) || !s.left) return NOTHING
      s.last = t
      if (leaping) return CLASH
      s.left--
      return s.left ? STRUCK : BEATEN
    },
    heal(t, mend = 0) {
      if (!s.left || s.left >= MOST || t - s.last < HEAL - mend * 1000) return false
      s.left++
      s.last = t
      return true
    },
    shift(ms) {
      s.last += ms
      s.until += ms
    },
  }
  return s
}
export function passed(a, b, p) {
  const d = b.map((v, i) => v - a[i]),
    l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2,
    k = l ? max(0, min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l)) : 0
  return gap(
    a.map((v, i) => v + d[i] * k),
    p,
  )
}

export function createFight({
  mine,
  rival,
  send,
  open = () => true,
  thrown = () => {},
  answered = () => {},
  seen = () => {},
}) {
  const nerve = createNerve(),
    waiting = new Map(),
    received = new Map()
  let n = 0
  const settled = new Map(),
    spared = new Map()
  function challenge(id, t) {
    settled.delete(id)
    nerve.until = Math.min(nerve.until, t)
  }
  function strike(id, at, dir, t) {
    challenge(id, t)
    waiting.set(++n, {id, t})
    send({k: 'h', to: id, n, p: at.map(v => round(v * 1e4)), d: dir.map(v => round(v * 100))})
  }
  function suffer(from, at, dir, t) {
    const m = mine()
    if (!m.up || gap(at, m.at) > FAR) return NOTHING
    spared.delete(from)
    if (t - nerve.last < MERCY || !nerve.left) return NOTHING
    if (m.saved) {
      nerve.last = t
      thrown(from, dir, SAVED)
      return SAVED
    }
    if (settled.get(from) > t) return NOTHING
    settled.delete(from)
    for (const w of waiting.values()) if (w.id === from && t - w.t <= CROSSING) return nerve.take(t, true)
    const what = nerve.take(t, m.leaping)
    if (what === BEATEN) settled.set(from, t + SETTLED)
    if (what) thrown(from, dir, what)
    return what
  }
  function hear(from, e, t) {
    if (e.k === 'h') {
      const m = mine()
      if (e.to !== m.id || !whole(e.n, 1, 1e9) || !three(e.p) || !three(e.d)) return
      const r = rival(from)
      if (!r?.fights) return
      if ((received.get(from) || 0) >= e.n) return
      received.set(from, e.n)
      const at = e.p.map(v => v / 1e4),
        l = hypot(...e.d) || 1
      const plausible =
        (r.t === undefined || Math.abs(t - r.t) <= LAST_POSE) &&
        gap(r.at, at) <= FAR &&
        gap(r.at, m.at) <= FAR &&
        open(r.at, m.at)
      const what = plausible
        ? suffer(
            from,
            at,
            e.d.map(v => v / l),
            t,
          )
        : NOTHING
      send({k: 'r', to: from, n: e.n, r: what, l: nerve.left})
    } else if (e.k === 'r') {
      if (!whole(e.r, NOTHING, SAVED) || !whole(e.l, 0, MOST) || !whole(e.to, 1, 1e15)) return
      if ((e.r === BEATEN && e.l !== 0) || (e.r === STRUCK && (!e.l || e.l === MOST))) return
      if (e.to !== mine().id) {
        if (e.r) seen(e.to, from, e.r)
        return
      }
      const w = waiting.get(e.n)
      if (w?.id !== from) return
      waiting.delete(e.n)
      if (t - w.t > GONE) return
      if (e.r === BEATEN) spared.set(from, t + SETTLED)
      answered(from, e.r, e.l)
    }
  }
  function step(t, mend) {
    for (const [k, w] of waiting) if (t - w.t > GONE) waiting.delete(k)
    for (const [id, until] of settled) if (t >= until) settled.delete(id)
    for (const [id, until] of spared) if (t >= until) spared.delete(id)
    return nerve.heal(t, mend)
  }
  return {
    nerve,
    challenge,
    strike,
    suffer,
    hear,
    step,
    answer: answered,
    spared: (id, t) => spared.get(id) > t,
    forget(id, recorded = false) {
      if (recorded) settled.delete(id)
      received.delete(id)
      for (const [k, w] of waiting) if (w.id === id) waiting.delete(k)
    },
    reset() {
      waiting.clear()
    },
    get waiting() {
      return waiting.size
    },
    shift(ms) {
      nerve.shift(ms)
      for (const truce of [settled, spared]) for (const [id, until] of truce) truce.set(id, until + ms)
      for (const w of waiting.values()) w.t += ms
    },
  }
}

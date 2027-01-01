const TURN = 0.006,
  FRICTION = 3.2,
  FASTEST = 9,
  REST = 4,
  STROLL = (Math.PI * 2) / 26,
  ROUND = (Math.PI * 2) / 38
type Spring = {x: number; v: number}
type Finger = {x: number; y: number; t: number}
export type Touch = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY' | 'timeStamp'>

const spring = (s: Spring, to: number, freq: number, damping: number, dt: number) => {
  const w = 2 * Math.PI * freq,
    n = Math.max(1, Math.ceil(dt * 480)),
    h = dt / n
  for (let i = 0; i < n; i++) {
    s.v += (w * w * (to - s.x) - 2 * damping * w * s.v) * h
    s.x += s.v * h
  }
  return s.x
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export function createOrbit() {
  const yaw = {x: 0, v: 0},
    pitch = {x: 0, v: 0},
    zoom = {x: 0, v: 0},
    walk = {x: 0, v: 0},
    fingers = new Map<number, Finger>()
  let near = 0,
    idle = REST,
    moved = 0
  const spread = () => {
    const [a, b] = [...fingers.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  return {
    yaw,
    pitch,
    zoom,
    held: () => fingers.size > 0,
    grab(e: Touch) {
      fingers.set(e.pointerId, {x: e.clientX, y: e.clientY, t: e.timeStamp})
      yaw.v = pitch.v = 0
      moved = e.timeStamp
    },
    move(e: Touch) {
      const was = fingers.get(e.pointerId)
      if (!was) return
      const before = spread(),
        dt = Math.max((e.timeStamp - was.t) / 1000, 1 / 240),
        dx = e.clientX - was.x,
        dy = e.clientY - was.y
      fingers.set(e.pointerId, {x: e.clientX, y: e.clientY, t: e.timeStamp})
      if (fingers.size > 1) {
        if (before) this.closer((spread() - before) * 0.004)
        return
      }
      yaw.x = wrap(yaw.x - dx * TURN)
      yaw.v += ((-dx * TURN) / dt - yaw.v) * (1 - Math.exp(-dt / 0.05))
      yaw.v = Math.max(-FASTEST, Math.min(FASTEST, yaw.v))
      pitch.x += dy * TURN * 0.8
      moved = e.timeStamp
    },
    drop(e: Pick<Touch, 'pointerId' | 'timeStamp'>) {
      if (fingers.delete(e.pointerId) && !fingers.size && e.timeStamp - moved > 100) yaw.v = 0
    },
    closer(by: number) {
      near = Math.max(0, Math.min(1, near + by))
      idle = 0
    },
    push(by: number) {
      yaw.v = Math.max(-FASTEST, Math.min(FASTEST, yaw.v + by))
      idle = 0
    },
    release() {
      fingers.clear()
    },
    home() {
      fingers.clear()
      idle = REST
      near = 0
      for (const s of [yaw, pitch, zoom, walk]) s.x = s.v = 0
    },
    step(dt: number, lowest: number, highest: number, round = false) {
      spring(zoom, near, 1.6, 1, dt)
      const edge = Math.max(lowest, Math.min(highest, pitch.x))
      if (edge !== pitch.x) {
        pitch.x += (edge - pitch.x) * (1 - Math.exp(-dt * 18))
        pitch.v = 0
      }
      if (fingers.size) {
        idle = 0
        walk.x = walk.v = 0
        return
      }
      idle += dt
      yaw.x = wrap(yaw.x + yaw.v * dt)
      yaw.v *= Math.exp(-FRICTION * dt)
      if (Math.abs(yaw.v) < 0.01) yaw.v = 0
      const resting = idle >= REST
      if (resting) near = 0
      spring(
        walk,
        !resting ? 0 : round ? ROUND : -Math.sign(yaw.x) * Math.min(STROLL, Math.abs(yaw.x) * 1.4),
        0.9,
        1,
        dt,
      )
      yaw.x = wrap(yaw.x + walk.x * dt)
      if (resting) {
        if (round) spring(pitch, 0, 1.25, 0.78, dt)
        else spring(pitch, 0, 0.35, 1, dt)
      }
    },
  }
}

export type Orbit = ReturnType<typeof createOrbit>

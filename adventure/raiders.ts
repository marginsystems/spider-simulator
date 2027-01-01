export type RaidPhase = 'prowl' | 'windup' | 'charge' | 'dazed' | 'flee' | 'away'
type Spot = {x: number; z: number}
export type Place = {x: number; y: number; z: number}
type Push = {dx: number; dz: number}
type Strip = {min: number; max: number; route: [x: number, z: number][]}

export interface RoachActor {
  x: number
  y: number
  z: number
  yaw: number
  speed: number
  phase: RaidPhase
  hp: number
  flash: number
  progress: number
  visible: boolean
}

export interface RaidPose extends Place {
  id: number
  seq: number
  leaping: boolean
}

export interface RaidEvent extends Push {
  kind: 'hit' | 'win' | 'bump'
  id: number
  bot: number
}

interface Bug {
  bot: number
  strip: Strip
  actor: RoachActor
  time: number
  duration: number
  next: number
  aim?: number
  recoil?: Push | null
  x: number
  z: number
}

interface Memory extends Place {
  age: number
  safe: number
  seq: number
  leaping: boolean
  spent?: boolean
  air: number
}

interface Guest extends Place {
  id: number
  leaping: boolean
  attack?: boolean
  memory: Memory
  start: Place
  px: number
  py: number
  pz: number
}

export type SavedBug = [
  x: number,
  z: number,
  yaw: number,
  speed: number,
  phase: number,
  hp: number,
  flash: number,
  progress: number,
  duration: number,
  next: number,
  aim: number,
  dx: number,
  dz: number,
]
type BugRecord = {actor: RoachActor; state: Pick<Bug, 'time' | 'duration' | 'next' | 'aim' | 'recoil'>}

const strips: Strip[] = [
  {
    min: -0.17,
    max: -0.09,
    route: [
      [0.17, -0.09],
      [0.194, -0.122],
      [0.142, -0.109],
    ],
  },
  {
    min: -0.28,
    max: -0.22,
    route: [
      [0.292, -0.249],
      [0.209, -0.223],
      [0.323, -0.271],
    ],
  },
]
const {abs, atan2, cos, hypot, max, min, sin} = Math
const clamp = (v: number, lo: number, hi: number) => max(lo, min(hi, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const distance = (a: Spot, b: Spot) => hypot(b.x - a.x, b.z - a.z)
const direction = (x: number, z: number, fallback: number): Push => {
  const d = hypot(x, z)
  return d > 1e-6 ? {dx: x / d, dz: z / d} : {dx: sin(fallback), dz: cos(fallback)}
}
const spine = 0.0115,
  solid = 0.013,
  bite = solid + 0.002

export function resolveRoaches(p: Place, actors: RoachActor[], leaping: boolean) {
  if (leaping || p.y < -0.002 || p.y > 0.015) return
  for (const a of actors) {
    if (!a.visible || !a.hp) continue
    const x = p.x - a.x,
      z = p.z - a.z
    if (abs(x) > spine + solid || abs(z) > spine + solid) continue
    const sx = sin(a.yaw),
      sz = cos(a.yaw)
    const t = clamp(x * sx + z * sz, -spine, spine)
    const dx = x - sx * t,
      dz = z - sz * t,
      d = hypot(dx, dz)
    if (d >= solid) continue
    p.x = a.x + sx * t + solid * (d > 1e-8 ? dx / d : sz)
    p.z = a.z + sz * t + solid * (d > 1e-8 ? dz / d : -sx)
  }
}

function enter(r: Bug, phase: RaidPhase, duration: number) {
  r.time = 0
  r.duration = duration
  Object.assign(r.actor, {phase, speed: 0, progress: 0, visible: phase !== 'away'})
}

function spawn(r: Bug) {
  const [x, z] = r.strip.route[0]
  Object.assign(r.actor, {x, y: 0, z, yaw: r.bot ? -1.1 : 0, hp: 2, flash: 0})
  r.next = 1
  enter(r, 'prowl', 0.34)
}

function move(r: Bug, dx: number, dz: number, length: number) {
  const a = r.actor
  a.x = clamp(a.x + dx * length, 0.08, 0.34)
  a.z = clamp(a.z + dz * length, r.strip.min, r.strip.max)
}

function turnTo(a: RoachActor, aim: number, limit: number) {
  const turn = aim - a.yaw
  a.yaw += clamp(atan2(sin(turn), cos(turn)), -limit, limit)
  return cos(aim - a.yaw)
}

function advance(r: Bug, dt: number, guests: Guest[], canWarn: boolean) {
  const a = r.actor,
    {strip} = r,
    x = a.x,
    z = a.z
  r.time += dt
  a.progress = min(1, r.time / r.duration)
  a.flash = max(0, a.flash - dt / 0.23)
  if (a.phase === 'away') {
    if (a.progress === 1) spawn(r)
    return
  }
  if (a.phase === 'prowl') {
    let prey: Guest | undefined,
      nearest = 0.132
    if (canWarn)
      for (const p of guests) {
        if (
          p.x < 0.065 ||
          p.x > 0.355 ||
          p.z < strip.min - 0.027 ||
          p.z > strip.max + 0.027 ||
          p.y < 0 ||
          p.y > 0.034 ||
          p.memory.safe > 0
        )
          continue
        const d = distance(a, p)
        if (d < nearest && (d < 0.031 || a.hp === 1 || r.time >= 0.2)) {
          prey = p
          nearest = d
        }
      }
    if (prey) {
      r.aim = nearest < 0.001 ? a.yaw : atan2(prey.x - x, prey.z - z)
      enter(r, 'windup', nearest < 0.031 ? 0.35 : 0.48)
      return
    }
    if (a.progress === 1) {
      const [tx, tz] = strip.route[r.next],
        d = hypot(tx - x, tz - z)
      if (d < 0.002) {
        r.next = (r.next + 1) % strip.route.length
        enter(r, 'prowl', 0.32 + 0.1 * r.next)
      } else {
        if (turnTo(a, atan2(tx - x, tz - z), 13 * dt) > 0.96) {
          const speed = r.next === 1 ? 0.093 : 0.132
          move(r, sin(a.yaw), cos(a.yaw), min(d, speed * dt))
        }
      }
    }
  } else if (a.phase === 'windup') {
    const facing = turnTo(a, r.aim!, 16 * dt)
    if (facing > 0.99 && a.progress > 0.55) move(r, -sin(a.yaw), -cos(a.yaw), 0.06 * dt)
    if (a.progress === 1) enter(r, 'charge', 0.33)
  } else if (a.phase === 'charge') {
    const speed = 0.41 * min(1, 0.35 + 6 * a.progress, 0.4 + 4 * (1 - a.progress))
    move(r, sin(a.yaw), cos(a.yaw), speed * dt)
  } else if (a.phase === 'dazed') {
    if (r.recoil) move(r, r.recoil.dx, r.recoil.dz, 0.19 * dt * max(0, 1 - r.time / 0.18))
    if (a.progress === 1) enter(r, 'prowl', 0.32)
  } else if (a.phase === 'flee') {
    if (turnTo(a, r.aim!, 23 * dt) > 0.8) move(r, sin(a.yaw), cos(a.yaw), 0.41 * dt)
    if (a.progress === 1) enter(r, 'away', 6)
  }
  a.speed = hypot(a.x - x, a.z - z) / dt
}

function contact(r: Bug, p: Guest, leap: boolean) {
  const low = -0.002,
    high = leap ? 0.018 : 0.009
  let from = 0,
    to = 1
  if (p.py === p.y) {
    if (p.y < low || p.y > high) return false
  } else {
    const l = (low - p.py) / (p.y - p.py),
      h = (high - p.py) / (p.y - p.py)
    from = max(0, min(l, h))
    to = min(1, max(l, h))
    if (from > to) return false
  }
  const a = r.actor,
    x = p.px - r.x,
    z = p.pz - r.z
  const dx = p.x - a.x - x,
    dz = p.z - a.z - z,
    length2 = dx * dx + dz * dz
  const reach = leap ? 0.0175 : bite,
    sx = sin(a.yaw),
    sz = cos(a.yaw)
  for (const offset of leap ? [-spine, spine] : [spine]) {
    const u = x - sx * offset,
      v = z - sz * offset
    const t = length2 ? clamp(-(u * dx + v * dz) / length2, from, to) : from
    if (hypot(u + t * dx, v + t * dz) <= reach) return true
  }
  if (!leap) return false
  const cross = x * sz - z * sx,
    delta = dx * sz - dz * sx
  const t = delta ? clamp(-cross / delta, from, to) : from
  return abs(cross + t * delta) <= reach && abs((x + t * dx) * sx + (z + t * dz) * sz) <= spine
}

function recover(r: Bug, recoil: Push | null) {
  r.recoil = recoil
  enter(r, 'dazed', recoil ? 0.48 : 0.6)
}

function interact(r: Bug, guests: Guest[], events: RaidEvent[]) {
  const a = r.actor,
    bot = r.bot
  if (a.phase === 'away' || a.phase === 'flee') return
  for (const p of guests) {
    if (!p.attack || p.memory.spent || !contact(r, p, true)) continue
    p.memory.spent = true
    const push = direction(a.x - p.px, a.z - p.pz, a.yaw + Math.PI)
    a.hp--
    a.flash = 1
    events.push({kind: a.hp ? 'hit' : 'win', id: p.id, bot, ...push})
    if (a.hp) recover(r, push)
    else {
      const right = Math.abs(push.dx) < 0.15 ? a.x < 0.21 : push.dx > 0
      r.aim = (right ? a.x < 0.29 : a.x <= 0.13) ? Math.PI / 2 : -Math.PI / 2
      enter(r, 'flee', 0.39)
      return
    }
  }
  if (a.phase !== 'charge') return
  for (const p of guests) {
    if (p.leaping || p.memory.safe > 0 || !contact(r, p, false)) continue
    p.memory.safe = 1.2
    events.push({kind: 'bump', id: p.id, bot, ...direction(p.x - a.x, p.z - a.z, a.yaw)})
    recover(r, null)
    return
  }
  if (a.progress === 1) recover(r, null)
}

function sample(history: Map<number, Memory>, players: (RaidPose | null)[], dt: number) {
  const guests: Guest[] = []
  for (const m of history.values()) {
    m.age += dt
    m.safe = max(0, m.safe - dt)
  }
  for (const p of players) {
    if (
      !p ||
      !Number.isSafeInteger(p.id) ||
      p.id <= 0 ||
      !Number.isSafeInteger(p.seq) ||
      p.seq < 0 ||
      typeof p.leaping !== 'boolean' ||
      ![p.x, p.y, p.z].every(v => Number.isFinite(v) && abs(v) < 100)
    )
      continue
    const old = history.get(p.id)
    if (old && (!old.age || p.seq < old.seq)) continue
    const jumpCut = old && old.age <= 0.2 && (distance(old, p) > 0.16 || abs(old.y - p.y) > 0.09)
    const continuous = old && old.age <= 0.2 && !jumpCut
    const start: Place = continuous ? old : p,
      same = old?.seq === p.seq
    const memory: Memory = {
      x: p.x,
      y: p.y,
      z: p.z,
      age: 0,
      safe: old?.safe || 0,
      seq: p.seq,
      leaping: p.leaping,
      spent: (same && old.spent) || (p.leaping && jumpCut),
      air: same && old.leaping ? old.air + old.age : 0,
    }
    history.set(p.id, memory)
    const attack = memory.air < 0.4 && (p.leaping || (continuous && same && old.leaping))
    guests.push({id: p.id, leaping: p.leaping, attack, memory, start, x: start.x, y: start.y, z: start.z} as Guest)
  }
  for (const [id, m] of history) if (m.age > 2) history.delete(id)
  return guests
}

const phases: RaidPhase[] = ['prowl', 'windup', 'charge', 'dazed', 'flee', 'away']
const angle = (v: number) => Math.round(atan2(sin(v), cos(v)) * 1e4)
function saveBug(r: Bug): SavedBug {
  const a = r.actor,
    n = Math.round
  return [
    n(a.x * 1e5),
    n(a.z * 1e5),
    angle(a.yaw),
    n(a.speed * 1e4),
    phases.indexOf(a.phase),
    a.hp,
    n(a.flash * 100),
    n(a.progress * 1000),
    n(r.duration * 1000),
    r.next,
    angle(r.aim || 0),
    n((r.recoil?.dx || 0) * 1000),
    n((r.recoil?.dz || 0) * 1000),
  ]
}
function readBug(v: unknown, strip: Strip): BugRecord | undefined {
  if (!Array.isArray(v) || v.length !== 13 || !v.every(Number.isSafeInteger)) return
  const [x, z, yaw, speed, state, hp, flash, progress, duration, next, aim, dx, dz] = v as SavedBug,
    phase = phases[state]
  if (
    !phase ||
    x < 8000 ||
    x > 34000 ||
    z / 1e5 < strip.min ||
    z / 1e5 > strip.max ||
    abs(yaw) > 31416 ||
    abs(aim) > 31416 ||
    speed < 0 ||
    speed > 4201 ||
    hp < 0 ||
    hp > 2 ||
    (hp === 0) !== state >= 4 ||
    flash < 0 ||
    flash > 100 ||
    progress < 0 ||
    progress > 1000 ||
    duration < 300 ||
    duration > 6000 ||
    next < 0 ||
    next >= strip.route.length ||
    hypot(dx, dz) > 1001
  )
    return
  return {
    actor: {
      x: x / 1e5,
      y: 0,
      z: z / 1e5,
      yaw: yaw / 1e4,
      speed: speed / 1e4,
      phase,
      hp,
      flash: flash / 100,
      progress: progress / 1000,
      visible: phase !== 'away',
    },
    state: {
      time: (progress * duration) / 1e6,
      duration: duration / 1000,
      next,
      aim: aim / 1e4,
      recoil: dx || dz ? {dx: dx / 1000, dz: dz / 1000} : null,
    },
  }
}

export function createRaid() {
  const history = new Map<number, Memory>()
  const bugs = strips.map((strip, bot) => ({bot, strip, actor: {}}) as Bug)
  bugs.forEach(spawn)
  function step(seconds: number, players: (RaidPose | null)[] = []) {
    const events: RaidEvent[] = []
    if (!Number.isFinite(seconds) || seconds <= 0) return events
    const dt = min(0.2, seconds),
      steps = Math.ceil(dt * 120),
      guests = sample(history, players, seconds)
    for (let i = 1; i <= steps; i++) {
      for (const p of guests) {
        p.px = p.x
        p.py = p.y
        p.pz = p.z
        p.x = mix(p.start.x, p.memory.x, i / steps)
        p.y = mix(p.start.y, p.memory.y, i / steps)
        p.z = mix(p.start.z, p.memory.z, i / steps)
      }
      for (const r of bugs) {
        r.x = r.actor.x
        r.z = r.actor.z
        const other = bugs[1 - r.bot].actor.phase
        advance(r, dt / steps, guests, other !== 'windup' && other !== 'charge')
        interact(r, guests, events)
      }
    }
    return events
  }
  function restore(rows: unknown) {
    if (!Array.isArray(rows) || rows.length !== bugs.length) return false
    const records = bugs.map((r, i) => readBug(rows[i], r.strip))
    if (!records.every(Boolean)) return false
    ;(records as BugRecord[]).forEach(({actor, state}, i) => {
      Object.assign(bugs[i].actor, actor)
      Object.assign(bugs[i], state)
    })
    history.clear()
    return true
  }
  return {step, actors: bugs.map(r => r.actor), save: () => bugs.map(saveBug), restore}
}

export type Raid = ReturnType<typeof createRaid>

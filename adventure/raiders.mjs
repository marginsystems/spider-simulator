// The room owns these two insects. World distances are metres, time is seconds.
// Each patrol has its own strip of road. Even a missed charge leaves a passage
// on the left and cannot run through the other cockroach.
const strips = [
  {min: -.17, max: -.09, route: [[.17, -.09], [.194, -.122], [.142, -.109]]},
  {min: -.28, max: -.22, route: [[.292, -.249], [.209, -.223], [.323, -.271]]}
]
const {abs, atan2, cos, hypot, max, min, sin} = Math
const clamp = (v, lo, hi) => max(lo, min(hi, v))
const mix = (a, b, t) => a + (b - a) * t
const distance = (a, b) => hypot(b.x - a.x, b.z - a.z)
const direction = (x, z, fallback) => {
  const d = hypot(x, z)
  return d > 1e-6 ? {dx: x / d, dz: z / d} : {dx: sin(fallback), dz: cos(fallback)}
}
// The 36 x 13 mm shell is a capsule. Allow 6.5 mm around a walking
// spider's centre. The mandibles reach another 2 mm past that contact.
const spine = .0115, solid = .013, bite = solid + .002

// Resolve the displayed shell locally on every 120 Hz movement step, even
// during invulnerability. Only the room host can award damage. Pounces are
// swept separately so the shell doesn't push a landing out of hit range.
export function resolveRoaches(p, actors, leaping) {
  if (leaping || p.y < -.002 || p.y > .015) return
  for (const a of actors) {
    if (!a.visible || !a.hp) continue
    const x = p.x - a.x, z = p.z - a.z
    if (abs(x) > spine + solid || abs(z) > spine + solid) continue
    const sx = sin(a.yaw), sz = cos(a.yaw)
    const t = clamp(x * sx + z * sz, -spine, spine)
    const dx = x - sx * t, dz = z - sz * t, d = hypot(dx, dz)
    if (d >= solid) continue
    p.x = a.x + sx * t + solid * (d > 1e-8 ? dx / d : sz)
    p.z = a.z + sz * t + solid * (d > 1e-8 ? dz / d : -sx)
  }
}

function enter(r, phase, duration) {
  r.time = 0
  r.duration = duration
  Object.assign(r.actor, {phase, speed: 0, progress: 0, visible: phase !== 'away'})
}

function spawn(r) {
  const [x, z] = r.strip.route[0]
  Object.assign(r.actor, {x, y: 0, z, yaw: r.bot ? -1.1 : 0, hp: 2, flash: 0})
  r.next = 1
  enter(r, 'prowl', .34)
}

function move(r, dx, dz, length) {
  const a = r.actor
  a.x = clamp(a.x + dx * length, .08, .34)
  a.z = clamp(a.z + dz * length, r.strip.min, r.strip.max)
}

function turnTo(a, aim, limit) {
  const turn = aim - a.yaw
  a.yaw += clamp(atan2(sin(turn), cos(turn)), -limit, limit)
  return cos(aim - a.yaw)
}

function advance(r, dt, guests, canWarn) {
  const a = r.actor, {strip} = r, x = a.x, z = a.z
  r.time += dt
  a.progress = min(1, r.time / r.duration)
  a.flash = max(0, a.flash - dt / .23)
  if (a.phase === 'away') {
    if (a.progress === 1) spawn(r)
    return
  }
  if (a.phase === 'prowl') {
    // Lock the direction at the start of the warning. A sidestep is enough.
    let prey, nearest = .132
    if (canWarn) for (const p of guests) {
      if (p.x < .065 || p.x > .355 || p.z < strip.min - .027 || p.z > strip.max + .027 ||
          p.y < 0 || p.y > .034 || p.memory.safe > 0) continue
      const d = distance(a, p)
      if (d < nearest && (d < .031 || a.hp === 1 || r.time >= .2)) { prey = p; nearest = d }
    }
    if (prey) {
      r.aim = nearest < .001 ? a.yaw : atan2(prey.x - x, prey.z - z)
      enter(r, 'windup', nearest < .031 ? .35 : .48)
      return
    }
    if (a.progress === 1) {
      const [tx, tz] = strip.route[r.next], d = hypot(tx - x, tz - z)
      if (d < .002) {
        r.next = (r.next + 1) % strip.route.length
        enter(r, 'prowl', .32 + .1 * r.next)
      } else {
        if (turnTo(a, atan2(tx - x, tz - z), 13 * dt) > .96) {
          const speed = r.next === 1 ? .093 : .132
          move(r, sin(a.yaw), cos(a.yaw), min(d, speed * dt))
        }
      }
    }
  } else if (a.phase === 'windup') {
    // Square up, then draw back on planted legs. This leaves room to
    // strike even when facing a spider at the edge of the patrol strip.
    const facing = turnTo(a, r.aim, 16 * dt)
    if (facing > .99 && a.progress > .55) move(r, -sin(a.yaw), -cos(a.yaw), .06 * dt)
    if (a.progress === 1) enter(r, 'charge', .33)
  } else if (a.phase === 'charge') {
    // A short burst on the ground. Hold the heading once committed.
    const speed = .41 * min(1, .35 + 6 * a.progress, .4 + 4 * (1 - a.progress))
    move(r, sin(a.yaw), cos(a.yaw), speed * dt)
  } else if (a.phase === 'dazed') {
    // A hit knocks it back. Give the spider a beat to spring again.
    if (r.recoil) move(r, r.recoil.dx, r.recoil.dz, .19 * dt * max(0, 1 - r.time / .18))
    if (a.progress === 1) enter(r, 'prowl', .32)
  } else if (a.phase === 'flee') {
    if (turnTo(a, r.aim, 23 * dt) > .8) move(r, sin(a.yaw), cos(a.yaw), .41 * dt)
    if (a.progress === 1) enter(r, 'away', 6)
  }
  a.speed = hypot(a.x - x, a.z - z) / dt
}

// Sweep the spider relative to the shell. Clip vertically first so high
// jumps clear it, then test the two round ends and the span in between.
function contact(r, p, leap) {
  const low = -.002, high = leap ? .018 : .009
  let from = 0, to = 1
  if (p.py === p.y) {
    if (p.y < low || p.y > high) return false
  } else {
    const l = (low - p.py) / (p.y - p.py), h = (high - p.py) / (p.y - p.py)
    from = max(0, min(l, h))
    to = min(1, max(l, h))
    if (from > to) return false
  }
  const a = r.actor, x = p.px - r.x, z = p.pz - r.z
  const dx = p.x - a.x - x, dz = p.z - a.z - z, length2 = dx * dx + dz * dz
  const reach = leap ? .0175 : bite, sx = sin(a.yaw), sz = cos(a.yaw)
  // A pounce can land on any part of the shell. Only the jaws can bite.
  for (const offset of leap ? [-spine, spine] : [spine]) {
    const u = x - sx * offset, v = z - sz * offset
    const t = length2 ? clamp(-(u * dx + v * dz) / length2, from, to) : from
    if (hypot(u + t * dx, v + t * dz) <= reach) return true
  }
  if (!leap) return false
  const cross = x * sz - z * sx, delta = dx * sz - dz * sx
  const t = delta ? clamp(-cross / delta, from, to) : from
  return abs(cross + t * delta) <= reach && abs((x + t * dx) * sx + (z + t * dz) * sz) <= spine
}

function recover(r, recoil) {
  r.recoil = recoil
  enter(r, 'dazed', recoil ? .48 : .6)
}

// Pounces take priority over a bump, including on the last frame of a charge.
function interact(r, guests, events) {
  const a = r.actor, bot = r.bot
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
      // Break away from the attacker. When pinned against the edge,
      // turn along the strip instead of racing into the boundary.
      const right = Math.abs(push.dx) < .15 ? a.x < .21 : push.dx > 0
      r.aim = (right ? a.x < .29 : a.x <= .13) ? Math.PI / 2 : -Math.PI / 2
      enter(r, 'flee', .39)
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

// Copy incoming poses. Never sweep across a reconnect, a teleport or a long
// stall. Retain spent leap numbers briefly if an active player drops a packet.
function sample(history, players, dt) {
  const guests = []
  for (const m of history.values()) {
    m.age += dt
    m.safe = max(0, m.safe - dt)
  }
  for (const p of players) {
    if (!p || !Number.isSafeInteger(p.id) || p.id <= 0 || !Number.isSafeInteger(p.seq) || p.seq < 0 ||
        typeof p.leaping !== 'boolean' || ![p.x, p.y, p.z].every(v => Number.isFinite(v) && abs(v) < 100)) continue
    const old = history.get(p.id)
    if (old && (!old.age || p.seq < old.seq)) continue
    const jumpCut = old && old.age <= .2 && (distance(old, p) > .16 || abs(old.y - p.y) > .09)
    const continuous = old && old.age <= .2 && !jumpCut
    const start = continuous ? old : p, same = old?.seq === p.seq
    const memory = {x: p.x, y: p.y, z: p.z, age: 0, safe: old?.safe || 0, seq: p.seq,
      leaping: p.leaping, spent: (same && old.spent) || (p.leaping && jumpCut), air: same && old.leaping ? old.air + old.age : 0}
    history.set(p.id, memory)
    // The last descent can arrive in the first grounded snapshot.
    const attack = memory.air < .4 && (p.leaping || (continuous && same && old.leaping))
    guests.push({id: p.id, leaping: p.leaping, attack, memory, start, x: start.x, y: start.y, z: start.z})
  }
  for (const [id, m] of history) if (m.age > 2) history.delete(id)
  return guests
}

// A complete patrol, including where the next charge was aimed, fits in a
// fraction of a room event. Every peer can pick up the clock after a handoff.
const phases = ['prowl', 'windup', 'charge', 'dazed', 'flee', 'away']
const angle = v => Math.round(atan2(sin(v), cos(v)) * 1e4)
function saveBug(r) {
  const a = r.actor, n = Math.round
  return [n(a.x * 1e5), n(a.z * 1e5), angle(a.yaw), n(a.speed * 1e4), phases.indexOf(a.phase),
    a.hp, n(a.flash * 100), n(a.progress * 1000), n(r.duration * 1000), r.next, angle(r.aim || 0),
    n((r.recoil?.dx || 0) * 1000), n((r.recoil?.dz || 0) * 1000)]
}
function readBug(v, strip) {
  if (!Array.isArray(v) || v.length !== 13 || !v.every(Number.isSafeInteger)) return
  const [x, z, yaw, speed, state, hp, flash, progress, duration, next, aim, dx, dz] = v, phase = phases[state]
  if (!phase || x < 8000 || x > 34000 || z / 1e5 < strip.min || z / 1e5 > strip.max ||
      abs(yaw) > 31416 || abs(aim) > 31416 || speed < 0 || speed > 4201 || hp < 0 || hp > 2 ||
      ((hp === 0) !== (state >= 4)) || flash < 0 || flash > 100 || progress < 0 || progress > 1000 ||
      duration < 300 || duration > 6000 || next < 0 || next >= strip.route.length || hypot(dx, dz) > 1001) return
  return {
    actor: {x: x / 1e5, y: 0, z: z / 1e5, yaw: yaw / 1e4, speed: speed / 1e4, phase, hp, flash: flash / 100,
      progress: progress / 1000, visible: phase !== 'away'},
    state: {time: progress * duration / 1e6, duration: duration / 1000, next, aim: aim / 1e4,
      recoil: dx || dz ? {dx: dx / 1000, dz: dz / 1000} : null}
  }
}

export function createRaid() {
  const history = new Map()
  const bugs = strips.map((strip, bot) => ({bot, strip, actor: {}}))
  bugs.forEach(spawn)
  function step(seconds, players = []) {
    const events = []
    if (!Number.isFinite(seconds) || seconds <= 0) return events
    const dt = min(.2, seconds), steps = Math.ceil(dt * 120), guests = sample(history, players, seconds)
    for (let i = 1; i <= steps; i++) {
      for (const p of guests) {
        p.px = p.x; p.py = p.y; p.pz = p.z
        p.x = mix(p.start.x, p.memory.x, i / steps)
        p.y = mix(p.start.y, p.memory.y, i / steps)
        p.z = mix(p.start.z, p.memory.z, i / steps)
      }
      for (const r of bugs) {
        r.x = r.actor.x; r.z = r.actor.z
        const other = bugs[1 - r.bot].actor.phase
        advance(r, dt / steps, guests, other !== 'windup' && other !== 'charge')
        interact(r, guests, events)
      }
    }
    return events
  }
  function restore(rows) {
    if (!Array.isArray(rows) || rows.length !== bugs.length) return false
    const records = bugs.map((r, i) => readBug(rows[i], r.strip))
    if (!records.every(Boolean)) return false
    records.forEach(({actor, state}, i) => {
      Object.assign(bugs[i].actor, actor)
      Object.assign(bugs[i], state)
    })
    history.clear()
    return true
  }
  return {step, actors: bugs.map(r => r.actor), save: () => bugs.map(saveBug), restore}
}

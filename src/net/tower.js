// One base and at most seven riders. All members sample the same base rather
// than adding another playback delay at each step up the tower.
export const CAPACITY = 8, RISE = .011
const KEYS = 500

// Ground poses normally have ready <= crouch (the crouch finishes first).
// The otherwise unused upper-right quadrant holds a base key and five charge
// levels. The low digit of flight keeps its usual grip meaning. No new relay
// messages, state fields or changes to the air and silk poses.
export function ridingPose(p) {
  const key = p.stackBase.id % KEYS, charge = p.charging ? Math.round(Math.min(1, p.ready / .16) * 4) : 0
  const grip = Math.max(1, Math.round(p.backStep * 10))
  return {mode: 'ground', flight: (((p.stackClaim ?? p.stackLevel) - 2) * 10 + grip) / 100,
    crouch: (Math.floor(key / 50) * 5 + charge) / 100, ready: (51 + key % 50) / 100}
}

export function readRider(p) {
  const code = Math.round(p.flight * 100)
  if (p.mode !== 'ground' || code < 1 || code > 70 || p.ready < .51 || p.crouch > .49) return false
  const lower = Math.round(p.crouch * 100)
  p.stackKey = Math.floor(lower / 5) * 50 + Math.round(p.ready * 100) - 51
  p.stackLevel = 2 + Math.floor((code - 1) / 10)
  p.flight = ((code - 1) % 10 + 1) / 10
  p.ready = (lower % 5) / 4
  p.crouch = Math.min(1, p.ready * 4 / 3)
  return true
}

// Include the local spider in the same ordering as the other clients. Claims
// are direct, one hop to an unmounted base. A cycle cannot support itself.
// A duplicate key in a very old room is ambiguous and confers no support.
export function towers(members) {
  const roots = new Map(), riders = []
  for (const m of members) {
    m.tower = null; m.slot = 0
    if (!m.walkable || m.recorded) continue
    if (m.stackKey != null) riders.push(m)
    else if (!m.backStep) {
      const key = m.id % KEYS
      roots.set(key, roots.has(key) ? null : m)
    }
  }
  riders.sort((a, b) => a.stackLevel - b.stackLevel || a.id - b.id)
  for (const rider of riders) {
    const base = roots.get(rider.stackKey)
    if (!base || rider.pos.distanceToSquared(base.pos) > .19 ** 2) continue
    const tower = base.tower ||= [base]
    if (tower.length >= CAPACITY) continue
    rider.slot = tower.length
    rider.tower = tower
    tower.push(rider)
  }
}

export const keyOf = base => base?.live ? base.id % KEYS : null

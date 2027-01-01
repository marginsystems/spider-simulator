import {MathUtils} from 'three'
import {avoidPipes} from './pipes.ts'
import {enclose} from './gutter.ts'
import type {Vector3Like} from 'three'
import type {Point} from './pipes.ts'

type Post = [x: number, z: number]
type Trunk = [x: number, z: number, radius: number]
export type Shoe = {x: number; z: number; yaw: number; halfWidth: number; halfLength: number; height: number}
export type Stretch =
  | 'floor'
  | 'spoon'
  | 'crack'
  | 'pipes'
  | 'silk'
  | 'beam'
  | 'vent'
  | 'garden'
  | 'curb'
  | 'lane'
  | 'rest'
  | 'lane2'
  | 'reunion'
  | 'home'
export type Book = ReturnType<typeof record>
const {clamp} = MathUtils
const {abs, min, max, sqrt} = Math
const legs: Post[] = [
  [-0.77, 2.011],
  [-0.77, 2.42],
  [-0.26, 2.35],
  [-0.204, 1.944],
]
const table: Post[] = [
  [-1.2, 2.47],
  [0.32, 2.47],
  [-1.2, 3.25],
  [0.32, 3.25],
]
const posts = [-0.226, -0.103, 0.103, 0.226]
const trees: Trunk[] = [
  [-0.52, 0.24, 0.051],
  [0.66, 0.16, 0.047],
]

function roundBox(p: Point, x: number, z: number, w: number, d: number, r: number, c = 1, s = 0) {
  const u = (p.x - x) * c - (p.z - z) * s,
    v = (p.x - x) * s + (p.z - z) * c
  if (abs(u) >= w + r || abs(v) >= d + r) return
  let dx = u - clamp(u, -w, w),
    dz = v - clamp(v, -d, d)
  const sq = dx * dx + dz * dz
  if (sq >= r * r) return
  if (sq > 1e-14) {
    const k = r / sqrt(sq) - 1
    dx *= k
    dz *= k
  } else if (w - abs(u) < d - abs(v)) {
    dx = (u < 0 ? -1 : 1) * (w + r) - u
  } else {
    dz = (v < 0 ? -1 : 1) * (d + r) - v
  }
  p.x += dx * c + dz * s
  p.z += dz * c - dx * s
}

export function hemCrossed(p: Vector3Like, last: number) {
  return abs(p.x) < 0.098 && last <= 2.2715 && p.z >= 2.269 && p.z > last && p.y < 0.014
}
export function inDrain(p: Vector3Like) {
  return p.z < 0.13 && abs(p.x) > 1.551
}

export function constrain(p: Point, previous: number, shoes: Shoe[] = [], camera = false) {
  const r = camera ? 0.003 : 0.0118,
    y = p.y
  if (p.z > 1.61) {
    const gap = y > 0.076 ? 0 : clamp(0.046 - max(0, y - 0.009) * 0.44, 0.005, 0.046)
    const edge = camera ? r : 0.0167
    if (abs(p.x) >= gap && p.z < 1.6955 + edge && p.z > 1.6525 - edge) {
      if (previous >= 1.6955 + edge) p.z = 1.6955 + edge
      else if (previous <= 1.6525 - edge) p.z = 1.6525 - edge
    }
    for (const side of [-1, 1]) {
      roundBox(p, (side * (0.82 + gap)) / 2, 1.674, (0.82 - gap) / 2, 0.0215, edge)
      roundBox(p, side * 0.806, 1.762, 0.0135, 0.083, r)
    }
    if (p.z > 1.674) {
      p.x = clamp(p.x, -2.174 + r, 1.294 - r)
      p.z = min(5.144 - r, p.z)
      if (abs(p.x) > 0.81) p.z = max(p.z, 1.856 + r)
      for (const [x, z] of legs) roundBox(p, x, z, 0, 0, (y < 0.029 ? 0.022 : 0.018) + r)
      for (const [x, z] of table) roundBox(p, x, z, 0.032, 0.032, r + 0.003)
      for (const foot of shoes)
        if (y < foot.height + r)
          roundBox(
            p,
            foot.x,
            foot.z,
            0.006,
            foot.halfLength - foot.halfWidth + 0.006,
            foot.halfWidth - 0.006 + r,
            Math.cos(foot.yaw),
            Math.sin(foot.yaw),
          )
      const fold = 2.322 + sqrt(max(0, 0.048 ** 2 - max(0, 0.049 - y) ** 2))
      roundBox(p, 0, fold, 0.102, 0, r + 0.001)
    }
  }
  if (p.z <= 1.674 && p.z > 0.38) {
    for (const side of [-1, 1]) {
      roundBox(p, side * 0.262, 1.081, 0.0375, 0.61, r)
      roundBox(p, side * 0.93, 0.49, 0.698, 0.053, r)
    }
    for (const x of posts) roundBox(p, x, 0.503, 0.0045, 0.0115, r)
    if (camera) avoidPipes(p, r, roundBox)
    if (y < 0.012 + 0.004) roundBox(p, 0.036, 1.214, 0.004, 0.0035, r + 0.0027, 0.973666, 0.227978)
    if (y > 0.047 && abs(p.z - 0.503) < 0.0095 + r) {
      if (previous >= 0.5125 + r - 1e-6) p.z = 0.5125 + r
      else if (previous <= 0.4935 - r + 1e-6) p.z = 0.4935 - r
      else if (!camera) p.y = 0.047
    }
  }
  if (p.z < 0.57) {
    for (const [x, z, radius] of trees) roundBox(p, x, z, 0, 0, radius + r)
    roundBox(p, -0.83, -0.24, 0.024, 0, 0.041 + r, 0.644, -0.764)
    if (p.z > 0.105) {
      for (const side of [-1, 1]) roundBox(p, side * 1.601, 0.28, 0.0225, 0.1775, r)
    }
    if (y < 0.033 && p.z < -1.7) {
      roundBox(p, 0.946, -1.767, 0.008, 0.003, r + 0.012)
      roundBox(p, 0.301, -1.922, 0.007, 0.006, r + 0.014)
      roundBox(p, 0.353, -1.936, 0.004, 0.003, r + 0.01)
    }
    enclose(p, r, roundBox)
    if (p.z < -2.1155 + r && !(camera && y > 0.073 + r)) p.z = -2.1155 + r
  }
}

export function letter({z}: {x?: number; z: number}, met: boolean, reunited: boolean): [Stretch] {
  if (z > 2.13) return ['floor']
  if (z > 1.775) return ['spoon']
  if (z > 1.56) return ['crack']
  if (z > 1.28) return ['pipes']
  if (z > 1.06) return ['silk']
  if (z > 0.67) return ['beam']
  if (z > 0.46) return ['vent']
  if (z > 0.125) return ['garden']
  if (z > -0.4) return ['curb']
  if (z > -0.965) return ['lane']
  if (z > -1.161) return ['rest']
  if (z > -1.724) return ['lane2']
  return [met || reunited ? 'reunion' : 'home']
}
export function record(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined) {
  let far = 0,
    gems = 0
  try {
    const old = JSON.parse(storage!.getItem('spider-pip') || '{}') as {far?: number; gems?: number}
    gems = Number(old.gems) & 7
    far = clamp(Number(old.far) || 0, 0, 7)
  } catch {}
  const save = () => {
    try {
      storage!.setItem('spider-pip', JSON.stringify({far, gems}))
    } catch {}
  }
  return {
    get far() {
      return far
    },
    get gems() {
      return gems
    },
    collect(i: number) {
      gems |= 1 << i
      save()
    },
    reach(stage: number) {
      if (far < stage) {
        far = stage
        save()
      }
    },
  }
}

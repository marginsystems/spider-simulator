import * as T from 'three'
import layout from './maze.json' with {type: 'json'}
import type {Audio} from '../src/audio.ts'
import type {toast} from '../src/hud.ts'
import type {Point, Push} from './pipes.ts'
import type {Book} from './travel.ts'

type Spot = [x: number, z: number]
type Block = [x: number, z: number, halfWidth: number, halfDepth: number]
export type Earn = (points: number, at: T.Vector3) => void
interface Finder {
  toast: typeof toast
  earn: Earn
  audio: Pick<Audio, 'play'>
  player: {pos: T.Vector3}
}

const {x, z, step, thickness, height} = layout
const here = (u: number, v: number): Spot => [x + step * u, z - step * v]
export const knots = layout.knots.map(([u, v]) => here(u, v))
const blocks = layout.walls.map(([a, b, c, d]): Block => [
  ...here((a + c) / 2, (b + d) / 2),
  (Math.abs(a - c) * step + thickness) / 2,
  (Math.abs(b - d) * step + thickness) / 2,
])
export function enclose(p: Point, radius: number, contact: Push) {
  if (p.z > z + 0.04 || p.x < x - 0.04 || p.x > x + 0.66 || p.y > height + 0.002 + radius) return
  for (const block of blocks) contact(p, ...block, radius)
}
export function gardenView(p: Point) {
  return (
    T.MathUtils.smoothstep(p.x, 0.24, 0.35) *
    (1 - T.MathUtils.smoothstep(p.x, 0.954, 1.04)) *
    (1 - T.MathUtils.smoothstep(p.z, -1.829, -1.715))
  )
}

export function scavenger(
  scene: T.Object3D,
  book: Pick<Book, 'gems' | 'collect'>,
  {toast, earn, audio, player}: Finder,
) {
  const root = new T.Group()
  root.name = 'The lost earrings'
  scene.add(root)
  const gold = new T.MeshStandardMaterial({color: 0xffb842, metalness: 0.84, roughness: 0.215})
  const gem = new T.MeshPhysicalMaterial({
    color: 0x88f7de,
    emissive: 0x24706a,
    metalness: 0.22,
    roughness: 0.13,
    clearcoat: 0.96,
  })
  const hoop = new T.TorusGeometry(0.008, 0.00084, 12, 48)
  const bead = new T.OctahedronGeometry(0.004, 1)
  const pieces = knots.map(([x, z], i) => {
    const ring = new T.Mesh(hoop, gold),
      stone = new T.Mesh(bead, gem)
    ring.position.set(x, 0.0086, z)
    ring.rotation.y = i * 1.823
    ring.castShadow = stone.castShadow = true
    stone.position.y = -0.004
    stone.scale.y = 1.3
    ring.add(stone)
    root.add(ring)
    ring.visible = !(book.gems & (1 << i))
    return ring
  })
  let shown = false
  return (p: T.Vector3, t: number) => {
    root.visible = p.x > -0.45 && p.z < -0.82
    if (!root.visible) return
    if (!shown && p.x > 0.286 && p.x < 0.41 && p.z < -1.81) {
      if (book.gems !== 7) toast('In the stone maze · Find three lost earrings', false, 2900)
      shown = true
    }
    for (let i = 0; i < 3; i++) {
      const ring = pieces[i]
      if (!ring.visible) continue
      ring.rotation.y = t * 0.94 + i * 1.823
      if (p.distanceToSquared(ring.position) > 0.00052) continue
      ring.visible = false
      book.collect(i)
      const count = pieces.filter(r => !r.visible).length
      earn(count === 3 ? 150 : 50, player.pos)
      audio.play(count === 3 ? 'note' : 'snap', count + 3)
      toast(count === 3 ? 'All three found!  +150' : 'Lost earrings  ·  ' + count + ' / 3', false, 2100)
    }
  }
}

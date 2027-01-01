import * as T from 'three'
import {FROM, GRIP, bend} from './plan.ts'
import type {Swatter} from '../swatter.ts'
import type {Part} from './bones.ts'
import type {Placed} from './body.ts'

export type ToolMaterial = T.MeshStandardMaterial &
  Partial<Pick<T.MeshPhysicalMaterial, 'clearcoat' | 'clearcoatRoughness' | 'isMeshPhysicalMaterial'>>
type Piece = T.Mesh<T.BufferGeometry, ToolMaterial>

const ROWS = 30,
  RING = 10,
  WIRE = 0.0023,
  START = 0.062,
  END = GRIP - 0.03
export function createProp(swatter: Pick<Swatter, 'g'>, look = (m: ToolMaterial) => m) {
  const g = swatter.g,
    own = g.children.filter((o: Part) => o.isMesh) as Piece[],
    [head, neck, rod] = own,
    was = own.map(o => o.visible),
    group = new T.Group(),
    plastic = look(head.material),
    metal = look(rod.material)
  group.name = 'cook swatter'
  const mesh = (geometry: T.BufferGeometry, material: ToolMaterial, like?: T.Object3D) => {
    const o = new T.Mesh(geometry, material)
    if (like) {
      o.position.copy(like.position)
      o.quaternion.copy(like.quaternion)
      o.scale.copy(like.scale)
    }
    o.castShadow = o.receiveShadow = true
    o.frustumCulled = false
    group.add(o)
    return o
  }
  mesh(head.geometry, plastic, head)
  mesh(neck.geometry, plastic, neck)
  const wire = new T.BufferGeometry(),
    at = new Float32Array(ROWS * RING * 3),
    out = new Float32Array(ROWS * RING * 3),
    index: number[] = []
  for (let r = 0; r < ROWS - 1; r++)
    for (let i = 0; i < RING; i++) {
      const a = r * RING + i,
        b = r * RING + ((i + 1) % RING)
      index.push(a, a + RING, b, b, a + RING, b + RING)
    }
  wire.setAttribute('position', new T.BufferAttribute(at, 3))
  wire.setAttribute('normal', new T.BufferAttribute(out, 3))
  wire.setIndex(index)
  mesh(wire, metal)
  const line = (
      [
        [0.0001, -0.07],
        [0.0042, -0.0695],
        [0.0062, -0.067],
        [0.0074, -0.06],
        [0.0085, -0.04],
        [0.0095, -0.012],
        [0.0096, 0.012],
        [0.009, 0.04],
        [0.0086, 0.062],
        [0.0088, 0.072],
        [0.0078, 0.079],
        [0.005, 0.0825],
        [0.0001, 0.0835],
      ] as [radius: number, z: number][]
    ).map(p => new T.Vector2(...p)),
    handle = mesh(
      new T.LatheGeometry(
        new T.SplineCurve(line).getPoints(48).map(p => new T.Vector2(Math.max(p.x, 0.0001), p.y)),
        20,
      ).rotateX(Math.PI / 2),
      plastic,
    )
  let shape = -1
  function form(rise: number) {
    if (Math.abs(rise - shape) < 1e-4) return
    shape = rise
    for (let r = 0; r < ROWS; r++) {
      const z = START + ((END - START) * r) / (ROWS - 1),
        slope = (rise * (bend(z + 0.002) - bend(z - 0.002))) / 0.004,
        k = 1 / Math.hypot(1, slope),
        y = 0.002 + rise * bend(z)
      for (let i = 0; i < RING; i++) {
        const a = (i / RING) * 2 * Math.PI,
          c = Math.cos(a),
          s = Math.sin(a),
          n = (r * RING + i) * 3
        out[n] = c
        out[n + 1] = s * k
        out[n + 2] = -s * slope * k
        at[n] = c * WIRE
        at[n + 1] = y + out[n + 1] * WIRE
        at[n + 2] = z + out[n + 2] * WIRE
      }
    }
    wire.attributes.position.needsUpdate = wire.attributes.normal.needsUpdate = true
    handle.position.set(0, 0.002 + rise, GRIP)
  }
  form(0.068)
  return {
    group,
    form,
    take() {
      for (const o of own) o.visible = false
    },
    follow({at, turn}: Placed, rise: number) {
      form(rise)
      group.position.copy(at)
      group.quaternion.copy(turn)
    },
    dispose() {
      own.forEach((o, i) => {
        o.visible = was[i]
      })
      wire.dispose()
      handle.geometry.dispose()
      group.removeFromParent()
    },
  }
}
export {FROM}

export type Prop = ReturnType<typeof createProp>

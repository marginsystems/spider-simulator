import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lit} from '../light.ts'
import {START} from '../player.ts'
import {added} from '../thread.ts'
import {SUPPLY_MS, GIVE_UP} from './table.ts'
import {TONES} from './alloy.ts'
import type {HitPointInfo} from 'three-mesh-bvh'
import type {Kitchen} from '../flies.ts'
import type {Player} from '../player.ts'
import type {Sightline} from '../spider.ts'

export {SUPPLY_MS}
const V = T.Vector3,
  MM = 0.001,
  TURN = Math.PI / 3,
  REACH = 0.016
const {sin, cos, hypot} = Math,
  {smoothstep} = T.MathUtils

export type SupplyKind = 'shell' | 'legs'
export type Verdict = 'solo' | 'open' | 'won' | 'taken'
type Spot = [x: number, z: number]
type Outline = [x: number, y: number][]
type Extrusion = [z: number, depth: number, bevel: number]
type Parts = T.BufferGeometry[]
type Part = T.Object3D & Partial<Pick<T.Mesh<T.BufferGeometry, T.Material>, 'isMesh' | 'geometry' | 'material'>>
type Seeker = Pick<Player, 'pos' | 'mode' | 'down' | 'open'>

const routes: Spot[][] = [
  [
    [-0.254, 0.26],
    [-0.251, 0.275],
  ],
  [
    [-0.313, 0.19],
    [-0.303, 0.22],
    [-0.292, 0.255],
  ],
  [
    [-0.163, 0.18],
    [-0.19, 0.225],
    [-0.213, 0.26],
  ],
  [
    [-0.29, 0.43],
    [-0.246, 0.425],
  ],
]
export function supplySites(bvh: Kitchen) {
  const ray = new T.Ray(new V(), new V(0, -1, 0)),
    point = new V(),
    near = {point: new V()} as HitPointInfo
  function clear([x, z]: Spot) {
    ray.origin.set(x, 0.3, z)
    const floor = bvh.raycastFirst(ray, T.DoubleSide)
    if (!floor || Math.abs(floor.point.y) > 0.001) return null
    const site = floor.point,
      steps = Math.ceil(site.distanceTo(START.at) / 0.008)
    for (let i = 1; i <= steps; i++) {
      point.lerpVectors(START.at, site, i / steps).setY(0.019)
      if (bvh.closestPointToPoint(point, near) && near.distance < 0.017) return null
    }
    return site
  }
  const sites: T.Vector3[] = []
  for (const options of routes)
    for (const spot of options) {
      const site = clear(spot)
      if (site && sites.every(other => other.distanceTo(site) > REACH * 2)) {
        sites.push(site)
        break
      }
    }
  return sites
}

function facet(points: Outline, z: number, depth: number, bevel: number) {
  const outline = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
  const geometry = new T.ExtrudeGeometry(outline, {depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3})
  return geometry.translate(0, 0, z)
}

function shell(dark: Parts, gold: Parts, blue: Parts, lights: Parts) {
  const hex = (r: number) => Array.from({length: 6}, (_, i): Spot => [r * cos(i * TURN), r * sin(i * TURN)])
  dark.push(facet(hex(7.25), -1.25, 1.45, 0.32))
  gold.push(facet(hex(7.78), -0.65, 0.64, 0.21), facet(hex(3.1), 0.45, 1.42, 0.18))
  blue.push(facet(hex(7.3), -0.04, 0.33, 0.16))
  dark.push(facet(hex(2.61), 1.95, 0.27, 0.09))
  lights.push(new T.IcosahedronGeometry(2.17, 0).scale(1, 1, 0.66).translate(0, 0, 2.22))
  for (let i = 0; i < 6; i++) {
    const a = TURN * i
    dark.push(
      facet(
        [
          [-3.28, 6.04],
          [-1.56, 3.12],
          [1.56, 3.12],
          [3.28, 6.04],
        ],
        0.44,
        0.51,
        0.09,
      ).rotateZ(a),
    )
    blue.push(
      facet(
        [
          [-2.8, 5.94],
          [-2.93, 5.63],
          [-1.42, 3.32],
          [1.42, 3.32],
          [2.93, 5.63],
          [2.8, 5.94],
        ],
        0.95,
        0.68,
        0.19,
      ).rotateZ(a),
    )
    gold.push(
      facet(
        [
          [-1.94, 5.85],
          [-1.43, 5.26],
          [1.43, 5.26],
          [1.94, 5.85],
        ],
        1.76,
        0.18,
        0.06,
      ).rotateZ(a),
    )
    lights.push(
      facet(
        [
          [-1.22, 4.65],
          [-0.95, 4.19],
          [0.95, 4.19],
          [1.22, 4.65],
        ],
        1.8,
        0.08,
        0.05,
      ).rotateZ(a),
    )
  }
}

function greaves(dark: Parts, gold: Parts, violet: Parts, lights: Parts) {
  dark.push(
    facet(
      [
        [-2.5, 3.7],
        [0, 6],
        [2.5, 3.7],
        [2.5, -2.8],
        [0, -5.4],
        [-2.5, -2.8],
      ],
      -1.4,
      1.98,
      0.28,
    ),
  )
  for (const side of [-1, 1]) {
    const panel = (points: Outline, ...args: Extrusion) =>
      facet(
        points.map(([x, y]): Spot => [x * side, y]),
        ...args,
      )
    dark.push(
      panel(
        [
          [0.9, -1.4],
          [5.2, 3.1],
          [6.4, 2],
          [6, 0.1],
          [2, -3.8],
        ],
        -1,
        1.7,
        0.24,
      ),
    )
    gold.push(
      panel(
        [
          [1.9, -2.95],
          [5.5, 0.6],
          [5.95, 0.38],
          [2.1, -3.55],
        ],
        0.75,
        0.2,
        0.07,
      ),
    )
    dark.push(
      panel(
        [
          [4.5, 1.8],
          [6.8, 2.5],
          [8.4, -0.9],
          [8.1, -5.9],
          [7.25, -5],
          [5.3, -0.85],
        ],
        -0.94,
        1.9,
        0.21,
      ),
    )
    violet.push(
      panel(
        [
          [5, 1.4],
          [6.72, 1.8],
          [8, -0.9],
          [7.9, -4],
          [5.69, -0.72],
        ],
        1.04,
        0.48,
        0.14,
      ),
    )
    lights.push(
      panel(
        [
          [5.93, 0.52],
          [6.67, 0.68],
          [7.62, -1.1],
          [7.66, -2.65],
        ],
        1.59,
        0.12,
        0.06,
      ),
    )
    gold.push(
      panel(
        [
          [7.05, -3.56],
          [8.29, -2.95],
          [8.17, -5.95],
          [7.51, -5.12],
        ],
        1,
        0.4,
        0.11,
      ),
    )
    const hub = (r: number, ...args: Extrusion) =>
      panel(
        Array.from({length: 12}, (_, i): Spot => [5.62 + r * cos((i * TURN) / 2), 2.04 + r * sin((i * TURN) / 2)]),
        ...args,
      )
    gold.push(hub(1.64, -0.95, 2.51, 0.14))
    dark.push(hub(1.21, 1.65, 0.31, 0.08))
    lights.push(hub(0.74, 2, 0.13, 0.08))
  }
  for (const y of [0, 4.1]) {
    const arrow = (w: number, h: number, z: number, depth: number, bevel: number) =>
      facet(
        [
          [-w, -2.4],
          [0, 0],
          [w, -2.4],
          [w, h - 2.4],
          [0, h],
          [-w, h - 2.4],
        ],
        z,
        depth,
        bevel,
      ).translate(0, y, 0)
    gold.push(arrow(3.72, 2.6, 0.85, 0.63, 0.14))
    violet.push(arrow(3.38, 2.14, 1.58, 0.38, 0.1).translate(0, 0.22, 0))
    lights.push(arrow(2.94, 1.1, 2, 0.2, 0.07).translate(0, 0.97, 0))
  }
}

function hardware(legs: boolean) {
  const body = new T.Group(),
    gold: Parts = [],
    inlays: Parts = [],
    dark: Parts = [],
    lights: Parts = []
  const model = legs ? greaves : shell
  model(dark, gold, inlays, lights)
  function plate(parts: Parts, material: T.MeshBasicMaterial | T.MeshStandardMaterial) {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    mesh.castShadow = mesh.receiveShadow = (material as T.MeshStandardMaterial).isMeshStandardMaterial === true
    body.add(mesh)
    for (const g of parts) g.dispose()
  }
  const enamel = lit(
    new T.MeshStandardMaterial({
      color: legs ? 0x3f3862 : 0x2a4a4b,
      emissive: legs ? 0x23104f : 0x052f2f,
      metalness: 0.8,
      roughness: 0.36,
    }),
  )
  const core = new T.MeshBasicMaterial()
  plate(dark, lit(new T.MeshStandardMaterial({color: 0x24272c, metalness: 0.82, roughness: 0.4})))
  plate(gold, lit(new T.MeshStandardMaterial({color: TONES.steel, metalness: 0.95, roughness: 0.32})))
  plate(inlays, enamel)
  plate(lights, core)
  return {body, core, enamel}
}

function footprint() {
  const disc = new T.CircleGeometry(15, 48).rotateX(-Math.PI / 2)
  const colours = new Float32Array(disc.attributes.position.count * 4).fill(1)
  for (let i = 7; i < colours.length; i += 4) colours[i] = 0
  disc.setAttribute('color', new T.BufferAttribute(colours, 4))
  const material = new T.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false})
  const shadow = new T.Mesh(disc, material)
  shadow.position.y = 0.2
  return shadow
}

export function createSupply({scene, bvh, kind = 'shell'}: {scene: T.Object3D; bvh: Kitchen; kind?: SupplyKind}) {
  const legs = kind === 'legs'
  const sites = supplySites(bvh),
    root = new T.Group(),
    centre = new V()
  const offset = legs ? Math.floor(sites.length / 2) : 0
  const {body, core, enamel} = hardware(legs),
    shadow = footprint()
  const glow = legs ? new T.Color(1.32, 0.68, 4.15) : new T.Color(0.36, 2.8, 2.25)
  const halo = new T.Mesh(
    new T.TorusGeometry(10.3, 0.21, 6, 64),
    new T.MeshBasicMaterial({
      color: legs ? new T.Color(1.13, 0.39, 3.8) : new T.Color(0.28, 2.6, 1.87),
      ...added,
    }),
  )
  halo.rotation.x = -Math.PI / 2
  const ripple = halo.clone()
  ripple.material = halo.material.clone()
  root.name = legs ? 'Bionic legs supply' : 'Bionic armour'
  root.scale.setScalar(MM)
  root.visible = false
  root.add(body, shadow, halo, ripple)
  scene.add(root)

  const target = new V(),
    height = (t: number) => 12 + 1.2 * sin((t / 1000) * 3)
  const siteAt = (slot: number) =>
    !sites.length || (sites.length === 1 && legs !== (slot % 2 === 1)) ? null : sites[(slot + offset) % sites.length]
  function touches(t: number, pos: T.Vector3, open: Sightline) {
    const site = siteAt(Math.floor(t / SUPPLY_MS))
    if (!site || hypot(pos.x - site.x, pos.z - site.z) > REACH) return false
    target.copy(site)
    target.y += MM * height(t)
    return Math.abs(pos.y - target.y) <= 0.014 && open(pos, target)
  }

  const touched = [-Infinity, -Infinity]
  let claimed = -1,
    taken = -Infinity,
    available = false,
    disposed = false,
    bearing = 0,
    contact = false
  function step(
    t: number,
    active: boolean,
    player: Seeker,
    armed: boolean,
    verdict: Verdict = 'solo',
    wonPrevious = false,
  ) {
    root.visible = available = contact = false
    if (!active || player.down || armed) touched.fill(-Infinity)
    if (disposed || !active || player.down || !sites.length || !Number.isFinite(t) || t < 0) return false
    const slot = Math.floor(t / SUPPLY_MS),
      age = t % SUPPLY_MS
    if (t < taken - SUPPLY_MS) {
      claimed = -1
      taken = -Infinity
    }
    if (wonPrevious && slot > 0 && claimed < slot - 1 && recent(slot - 1, t)) {
      claimed = slot - 1
      taken = t
      return true
    }
    const site = siteAt(slot)
    if (!site || verdict === 'taken') return false
    const collecting = slot === claimed && t >= taken && t - taken < 450
    if (!collecting && (armed || slot <= claimed)) return false
    const seconds = t / 1000
    const arrival = smoothstep(age, 0, 520),
      flash = collecting ? smoothstep(t - taken, 0, 450) : 0
    const pulse = 0.5 + 0.5 * sin(seconds * 3.9),
      rise = height(t) + 16 * flash
    const dx = player.pos.x - site.x,
      dz = player.pos.z - site.z
    root.visible = true
    root.position.copy(site)
    centre.copy(site)
    centre.y += MM * rise
    body.position.y = rise
    body.scale.setScalar((0.56 + 0.44 * arrival) * (1 - flash))
    if (!collecting) bearing = Math.atan2(dx, dz)
    body.rotation.set(
      -0.26 + 0.1 * sin(seconds * 2),
      bearing + 0.52 * sin(seconds * 1.35),
      0.09 * cos(seconds * 2.2) + flash,
      'YXZ',
    )
    core.color.copy(glow).multiplyScalar(1 + 0.65 * pulse + 2 * flash)
    enamel.emissiveIntensity = 0.28 + 0.45 * pulse + 1.3 * flash
    if (legs) shadow.material.color.setRGB(0.05 + pulse * 0.055, 0.014, 0.11 + pulse * 0.18)
    else shadow.material.color.setRGB(0.006, 0.032 + pulse * 0.046, 0.043 + pulse * 0.034)
    shadow.material.opacity = (1 - flash) * (0.56 - rise * 0.012)
    halo.position.y = 0.72
    halo.material.opacity = (0.52 + pulse * 0.23) * (1 - flash)
    const wave = collecting ? flash : age < 520 ? arrival : ((age - 520) % 1900) / 1900
    ripple.position.y = 0.7 + wave * 4
    ripple.scale.setScalar(0.72 + wave * (collecting ? 1.45 : 0.64))
    ripple.material.opacity = (1 - wave) * (collecting ? 1 : 0.48)
    if (collecting) return false
    contact = player.mode !== 'reel' && touches(t, player.pos, player.open)
    if (contact) touched[slot % 2] = t
    if (verdict === 'won' && !recent(slot, t)) {
      root.visible = false
      claimed = slot
      return false
    }
    if (verdict === 'won' || (verdict === 'solo' && contact)) {
      claimed = slot
      taken = t
      return true
    }
    available = true
    return false
  }
  function recent(slot: number, t: number) {
    const last = touched[slot % 2]
    return Math.floor(last / SUPPLY_MS) === slot && t - last <= GIVE_UP
  }
  function dispose() {
    if (disposed) return
    disposed = true
    available = false
    root.removeFromParent()
    const geometries = new Set<T.BufferGeometry>()
    root.traverse((o: Part) => {
      if (o.isMesh) {
        geometries.add(o.geometry!)
        o.material!.dispose()
      }
    })
    for (const g of geometries) g.dispose()
  }
  return {
    step,
    touches,
    get contact() {
      return contact
    },
    get pos() {
      return available ? centre : null
    },
    dispose,
  }
}

export type Supply = ReturnType<typeof createSupply>

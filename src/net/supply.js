// Each supply belongs to a place and a half minute of kitchen time. The
// host checks the same moving target that everyone sees, even when paused.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lit} from '../light.js'
import {START} from '../player.js'
import {added} from '../thread.js'
import {SUPPLY_MS, GIVE_UP} from './table.js'
import {TONES} from './alloy.js'

export {SUPPLY_MS}
const V = T.Vector3, MM = .001, TURN = Math.PI / 3, REACH = .016
const {sin, cos, hypot} = Math, {smoothstep} = T.MathUtils

// Between the apple and the nearest edge. Try the same spots in the same
// order on every device. Require bare wood and room to walk straight there.
const routes = [
  [[-.254, .26], [-.251, .275]],
  [[-.313, .19], [-.303, .22], [-.292, .255]],
  [[-.163, .18], [-.19, .225], [-.213, .26]],
  [[-.29, .43], [-.246, .425]]
]
export function supplySites(bvh) {
  const ray = new T.Ray(new V(), new V(0, -1, 0)), point = new V(), near = {point: new V()}
  function clear([x, z]) {
    ray.origin.set(x, .3, z)
    const floor = bvh.raycastFirst(ray, T.DoubleSide)
    if (!floor || Math.abs(floor.point.y) > .001) return null
    const site = floor.point, steps = Math.ceil(site.distanceTo(START.at) / .008)
    for (let i = 1; i <= steps; i++) {
      point.lerpVectors(START.at, site, i / steps).setY(.019)
      if (bvh.closestPointToPoint(point, near) && near.distance < .017) return null
    }
    return site
  }
  const sites = []
  for (const options of routes) for (const spot of options) {
    const site = clear(spot)
    if (site && sites.every(other => other.distanceTo(site) > REACH * 2)) { sites.push(site); break }
  }
  return sites
}

// Both models face +Z, in local millimetres. Bevel the cut edges so even
// a small turn catches a travelling highlight from the kitchen window.
function facet(points, z, depth, bevel) {
  const outline = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
  const geometry = new T.ExtrudeGeometry(outline, {depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3})
  return geometry.translate(0, 0, z)
}

function shell(dark, gold, blue, lights) {
  const hex = r => Array.from({length: 6}, (_, i) => [r * cos(i * TURN), r * sin(i * TURN)])
  dark.push(facet(hex(7.25), -1.25, 1.45, .32))
  gold.push(facet(hex(7.78), -.65, .64, .21), facet(hex(3.1), .45, 1.42, .18))
  blue.push(facet(hex(7.3), -.04, .33, .16))
  dark.push(facet(hex(2.61), 1.95, .27, .09))
  lights.push(new T.IcosahedronGeometry(2.17, 0).scale(1, 1, .66).translate(0, 0, 2.22))
  for (let i = 0; i < 6; i++) {
    const a = TURN * i
    dark.push(facet([[-3.28, 6.04], [-1.56, 3.12], [1.56, 3.12], [3.28, 6.04]], .44, .51, .09).rotateZ(a))
    blue.push(facet([[-2.8, 5.94], [-2.93, 5.63], [-1.42, 3.32], [1.42, 3.32], [2.93, 5.63], [2.8, 5.94]], .95, .68, .19).rotateZ(a))
    gold.push(facet([[-1.94, 5.85], [-1.43, 5.26], [1.43, 5.26], [1.94, 5.85]], 1.76, .18, .06).rotateZ(a))
    lights.push(facet([[-1.22, 4.65], [-.95, 4.19], [.95, 4.19], [1.22, 4.65]], 1.8, .08, .05).rotateZ(a))
  }
}

// A pair of folded jumping legs flanks two rising chevrons. Taper each
// greave to a gold toe and recess a lit bearing in the knee.
function greaves(dark, gold, violet, lights) {
  dark.push(facet([[-2.5, 3.7], [0, 6], [2.5, 3.7], [2.5, -2.8], [0, -5.4], [-2.5, -2.8]], -1.4, 1.98, .28))
  for (const side of [-1, 1]) {
    const panel = (points, ...args) => facet(points.map(([x, y]) => [x * side, y]), ...args)
    dark.push(panel([[.9, -1.4], [5.2, 3.1], [6.4, 2], [6, .1], [2, -3.8]], -1, 1.7, .24))
    gold.push(panel([[1.9, -2.95], [5.5, .6], [5.95, .38], [2.1, -3.55]], .75, .2, .07))
    dark.push(panel([[4.5, 1.8], [6.8, 2.5], [8.4, -.9], [8.1, -5.9], [7.25, -5], [5.3, -.85]], -.94, 1.9, .21))
    violet.push(panel([[5, 1.4], [6.72, 1.8], [8, -.9], [7.9, -4], [5.69, -.72]], 1.04, .48, .14))
    lights.push(panel([[5.93, .52], [6.67, .68], [7.62, -1.1], [7.66, -2.65]], 1.59, .12, .06))
    gold.push(panel([[7.05, -3.56], [8.29, -2.95], [8.17, -5.95], [7.51, -5.12]], 1, .4, .11))
    const hub = (r, ...args) => panel(Array.from({length: 12}, (_, i) =>
      [5.62 + r * cos(i * TURN / 2), 2.04 + r * sin(i * TURN / 2)]), ...args)
    gold.push(hub(1.64, -.95, 2.51, .14))
    dark.push(hub(1.21, 1.65, .31, .08))
    lights.push(hub(.74, 2, .13, .08))
  }
  for (const y of [0, 4.1]) {
    const arrow = (w, h, z, depth, bevel) => facet([
      [-w, -2.4], [0, 0], [w, -2.4], [w, h - 2.4], [0, h], [-w, h - 2.4]
    ], z, depth, bevel).translate(0, y, 0)
    gold.push(arrow(3.72, 2.6, .85, .63, .14))
    violet.push(arrow(3.38, 2.14, 1.58, .38, .1).translate(0, .22, 0))
    lights.push(arrow(2.94, 1.1, 2, .2, .07).translate(0, .97, 0))
  }
}

// Batch the pieces of each finish into one draw.
function hardware(legs) {
  const body = new T.Group(), gold = [], inlays = [], dark = [], lights = []
  const model = legs ? greaves : shell
  model(dark, gold, inlays, lights)
  function plate(parts, material) {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    mesh.castShadow = mesh.receiveShadow = material.isMeshStandardMaterial === true
    body.add(mesh)
    for (const g of parts) g.dispose()
  }
  const enamel = lit(new T.MeshStandardMaterial({color: legs ? 0x3f3862 : 0x2a4a4b, emissive: legs ? 0x23104f : 0x052f2f, metalness: .8, roughness: .36}))
  const core = new T.MeshBasicMaterial()
  plate(dark, lit(new T.MeshStandardMaterial({color: 0x24272c, metalness: .82, roughness: .4})))
  plate(gold, lit(new T.MeshStandardMaterial({color: TONES.steel, metalness: .95, roughness: .32})))
  plate(inlays, enamel)
  plate(lights, core)
  return {body, core, enamel}
}

// Soft contact on the wood, with a little reflected colour from the core.
function footprint() {
  const disc = new T.CircleGeometry(15, 48).rotateX(-Math.PI / 2)
  const colours = new Float32Array(disc.attributes.position.count * 4).fill(1)
  for (let i = 7; i < colours.length; i += 4) colours[i] = 0
  disc.setAttribute('color', new T.BufferAttribute(colours, 4))
  const material = new T.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false})
  const shadow = new T.Mesh(disc, material)
  shadow.position.y = .2
  return shadow
}

export function createSupply({scene, bvh, kind = 'shell'}) {
  const legs = kind === 'legs'
  const sites = supplySites(bvh), root = new T.Group(), centre = new V()
  // Opposite stops on the same circuit, including for late joiners.
  const offset = legs ? Math.floor(sites.length / 2) : 0
  const {body, core, enamel} = hardware(legs), shadow = footprint()
  const glow = legs ? new T.Color(1.32, .68, 4.15) : new T.Color(.36, 2.8, 2.25)
  const halo = new T.Mesh(new T.TorusGeometry(10.3, .21, 6, 64), new T.MeshBasicMaterial({
    color: legs ? new T.Color(1.13, .39, 3.8) : new T.Color(.28, 2.6, 1.87),
    ...added
  }))
  halo.rotation.x = -Math.PI / 2
  const ripple = halo.clone()
  ripple.material = halo.material.clone()
  root.name = legs ? 'Bionic legs supply' : 'Bionic armour'
  root.scale.setScalar(MM)
  root.visible = false
  root.add(body, shadow, halo, ripple)
  scene.add(root)

  // A host can check a pose from a few frames ago without moving the badge.
  const target = new V(), height = t => 12 + 1.2 * sin(t / 1000 * 3)
  const siteAt = slot => !sites.length || sites.length === 1 && legs !== (slot % 2 === 1) ? null : sites[(slot + offset) % sites.length]
  function touches(t, pos, open) {
    const site = siteAt(Math.floor(t / SUPPLY_MS))
    if (!site || hypot(pos.x - site.x, pos.z - site.z) > REACH) return false
    target.copy(site); target.y += MM * height(t)
    return Math.abs(pos.y - target.y) <= .014 && open(pos, target)
  }

  const touched = [-Infinity, -Infinity]
  let claimed = -1, taken = -Infinity, available = false, disposed = false, bearing = 0, contact = false
  function step(t, active, player, armed, verdict = 'solo', wonPrevious = false) {
    root.visible = available = contact = false
    if (!active || player.down || armed) touched.fill(-Infinity)
    if (disposed || !active || player.down || !sites.length || !Number.isFinite(t) || t < 0) return false
    const slot = Math.floor(t / SUPPLY_MS), age = t % SUPPLY_MS
    // A new kitchen clock can start over. Small clock corrections must never
    // grant a second pickup just before the boundary of a drop.
    if (t < taken - SUPPLY_MS) { claimed = -1; taken = -Infinity }
    // A late confirmation belongs only to the old site. Do not flash or
    // consume the new badge, even if somebody already took it.
    if (wonPrevious && slot > 0 && claimed < slot - 1 && recent(slot - 1, t)) {
      claimed = slot - 1; taken = t
      return true
    }
    const site = siteAt(slot)
    if (!site || verdict === 'taken') return false
    const collecting = slot === claimed && t >= taken && t - taken < 450
    if (!collecting && (armed || slot <= claimed)) return false
    const seconds = t / 1000
    const arrival = smoothstep(age, 0, 520), flash = collecting ? smoothstep(t - taken, 0, 450) : 0
    const pulse = .5 + .5 * sin(seconds * 3.9), rise = height(t) + 16 * flash
    const dx = player.pos.x - site.x, dz = player.pos.z - site.z
    root.visible = true
    root.position.copy(site)
    centre.copy(site); centre.y += MM * rise
    body.position.y = rise
    body.scale.setScalar((.56 + .44 * arrival) * (1 - flash))
    // Keep the last approach angle through the flash. Otherwise running
    // straight across the centre snaps the badge around by half a turn.
    if (!collecting) bearing = Math.atan2(dx, dz)
    body.rotation.set(-.26 + .1 * sin(seconds * 2), bearing + .52 * sin(seconds * 1.35), .09 * cos(seconds * 2.2) + flash, 'YXZ')
    core.color.copy(glow).multiplyScalar(1 + .65 * pulse + 2 * flash)
    enamel.emissiveIntensity = .28 + .45 * pulse + 1.3 * flash
    if (legs) shadow.material.color.setRGB(.05 + pulse * .055, .014, .11 + pulse * .18)
    else shadow.material.color.setRGB(.006, .032 + pulse * .046, .043 + pulse * .034)
    shadow.material.opacity = (1 - flash) * (.56 - rise * .012)
    halo.position.y = .72
    halo.material.opacity = (.52 + pulse * .23) * (1 - flash)
    const wave = collecting ? flash : age < 520 ? arrival : (age - 520) % 1900 / 1900
    ripple.position.y = .7 + wave * 4
    ripple.scale.setScalar(.72 + wave * (collecting ? 1.45 : .64))
    ripple.material.opacity = (1 - wave) * (collecting ? 1 : .48)
    if (collecting) return false
    contact = player.mode !== 'reel' && touches(t, player.pos, player.open)
    if (contact) touched[slot % 2] = t
    // The host may confirm after we have run past. A replay or a recycled
    // player id must never equip somebody who hasn't touched this pickup.
    if (verdict === 'won' && !recent(slot, t)) {
      root.visible = false; claimed = slot
      return false
    }
    if (verdict === 'won' || verdict === 'solo' && contact) {
      claimed = slot; taken = t
      return true
    }
    available = true
    return false
  }
  function recent(slot, t) {
    const last = touched[slot % 2]
    return Math.floor(last / SUPPLY_MS) === slot && t - last <= GIVE_UP
  }
  function dispose() {
    if (disposed) return
    disposed = true; available = false
    root.removeFromParent()
    const geometries = new Set()
    root.traverse(o => { if (o.isMesh) { geometries.add(o.geometry); o.material.dispose() } })
    for (const g of geometries) g.dispose()
  }
  return {step, touches, get contact() { return contact }, get pos() { return available ? centre : null }, dispose}
}

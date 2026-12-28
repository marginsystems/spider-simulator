// A supply belongs to a place and a half minute of kitchen time. Everyone can
// take their own shell there once, even when two spiders arrive together.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lit} from '../light.js'
import {START} from '../player.js'

export const SUPPLY_MS = 30_000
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
    if (site) { sites.push(site); break }
  }
  return sites
}

// The model is in millimetres. Each plate has a chamfered rim, a recessed
// backing and an illuminated vent. Batch the six copies by material.
function shell() {
  const body = new T.Group(), gold = [], blue = [], dark = [], lights = []
  function facet(points, z, depth, bevel) {
    const outline = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
    const geometry = new T.ExtrudeGeometry(outline, {depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3})
    return geometry.translate(0, 0, z)
  }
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
  function plate(parts, material) {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    mesh.castShadow = mesh.receiveShadow = material.isMeshStandardMaterial === true
    body.add(mesh)
    for (const g of parts) g.dispose()
  }
  const enamel = lit(new T.MeshStandardMaterial({color: 0x118482, emissive: 0x087777, metalness: .4, roughness: .25}))
  const core = new T.MeshBasicMaterial()
  plate(dark, lit(new T.MeshStandardMaterial({color: 0x092039, metalness: .46, roughness: .38})))
  plate(gold, lit(new T.MeshStandardMaterial({color: 0xffbc57, metalness: .72, roughness: .25})))
  plate(blue, enamel)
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

export function createSupply({scene, bvh}) {
  const sites = supplySites(bvh), root = new T.Group(), centre = new V()
  const {body, core, enamel} = shell(), shadow = footprint()
  const halo = new T.Mesh(new T.TorusGeometry(10.3, .21, 6, 64), new T.MeshBasicMaterial({
    color: new T.Color(.28, 2.6, 1.87), transparent: true, depthWrite: false, blending: T.AdditiveBlending
  }))
  halo.rotation.x = -Math.PI / 2
  const ripple = halo.clone()
  ripple.material = halo.material.clone()
  root.name = 'Bionic armour'
  root.scale.setScalar(MM)
  root.visible = false
  root.add(body, shadow, halo, ripple)
  scene.add(root)

  let claimed = -1, taken = -Infinity, available = false, disposed = false
  function step(t, active, player, armed) {
    root.visible = available = false
    if (disposed || !active || player.down || !sites.length || !Number.isFinite(t) || t < 0) return false
    const slot = Math.floor(t / SUPPLY_MS), age = t % SUPPLY_MS
    // A new kitchen clock can start over. Small clock corrections must never
    // grant a second pickup just before the boundary of a drop.
    if (t < taken - SUPPLY_MS) { claimed = -1; taken = -Infinity }
    const collecting = slot === claimed && t >= taken && t - taken < 450
    if (!collecting && (armed || slot <= claimed)) return false
    const site = sites[slot % sites.length], seconds = t / 1000
    const arrival = smoothstep(age, 0, 520), flash = collecting ? smoothstep(t - taken, 0, 450) : 0
    const pulse = .5 + .5 * sin(seconds * 3.9), rise = 12 + 1.2 * sin(seconds * 3) + 16 * flash
    const dx = player.pos.x - site.x, dz = player.pos.z - site.z
    root.visible = true
    root.position.copy(site)
    centre.copy(site); centre.y += MM * rise
    body.position.y = rise
    body.scale.setScalar((.56 + .44 * arrival) * (1 - flash))
    body.rotation.set(-.26 + .1 * sin(seconds * 2), Math.atan2(dx, dz) + .52 * sin(seconds * 1.35), .09 * cos(seconds * 2.2) + flash, 'YXZ')
    core.color.setRGB(.36, 2.8, 2.25).multiplyScalar(1 + .65 * pulse + 2 * flash)
    enamel.emissiveIntensity = .28 + .45 * pulse + 1.3 * flash
    shadow.material.color.setRGB(.006, .032 + pulse * .046, .043 + pulse * .034)
    shadow.material.opacity = (1 - flash) * (.56 - rise * .012)
    halo.position.y = .72
    halo.material.opacity = (.52 + pulse * .23) * (1 - flash)
    const wave = collecting ? flash : age < 520 ? arrival : (age - 520) % 1900 / 1900
    ripple.position.y = .7 + wave * 4
    ripple.scale.setScalar(.72 + wave * (collecting ? 1.45 : .64))
    ripple.material.opacity = (1 - wave) * (collecting ? 1 : .48)
    if (collecting) return false
    if (player.mode !== 'reel' && hypot(dx, dz) <= REACH && Math.abs(player.pos.y - centre.y) <= .014 && player.open(player.pos, centre)) {
      claimed = slot; taken = t
      return true
    }
    available = true
    return false
  }
  function dispose() {
    if (disposed) return
    disposed = true; available = false
    root.removeFromParent()
    const geometries = new Set()
    root.traverse(o => { if (o.isMesh) { geometries.add(o.geometry); o.material.dispose() } })
    for (const g of geometries) g.dispose()
  }
  return {step, get pos() { return available ? centre : null }, dispose}
}

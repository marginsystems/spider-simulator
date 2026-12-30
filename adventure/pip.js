import {DoubleSide, Group, MathUtils, Matrix4, Quaternion, Ray, Vector3} from 'three'
import {createSpider} from '../src/spider.js'
import {createWardrobe} from '../src/coats.js'
import {puff, wind} from '../src/hair.js'
import {createSpiderContact} from './contact.js'
import {cloth, end} from './towel.js'
import {ORIGIN} from './world.js'
import {DEN, NEST, resolveNest} from './nest.js'
export {NEST}

const {smoothstep} = MathUtils
const {abs, min, max, sin, PI} = Math
const V = Vector3
const hem = cloth(0, end).z - ORIGIN.z
const start = .114, finish = end + hem - NEST.z

// A single distance along the cotton, then along the boards and pavement.
// Visitors have route-local poses. Climbers still have kitchen poses.
function approach(p) {
  if (abs(p.x - ORIGIN.x) > .112 || p.y > .032 || p.z > -.31 || p.z < -.61) return 0
  if (p.y > -.012) return -.3 - p.z
  if (p.y > -.711) return .183 - p.y
  return end + hem - (p.z - ORIGIN.z)
}

// A spider exploring the other side of the kitchen should not send Pip
// running through the cupboard just because it crossed the same floorboard.
function progress(x, z) {
  return z>hem+.009 || abs(x) > (z > .46 ? .24 : .52) ? 0 : max(0, end + hem - z)
}

export function createScuttle(ground) {
  const ray = new Ray(new V(), new V(0,-1,0))
  const at = new V(), along = new V(), across = new V(), up = new V()
  const a = new V(), b = new V(), basis = new Matrix4(), facing = new Quaternion()
  const pos = new V(), velocity = new V(), orientation = new Quaternion()
  let s = start, from = s, goal = s, elapsed = 0, travel = 0, rest = 0, wave = 0, crouch = 0
  let alone = 0, reunion = -1
  // Ground and feet use the very same collider as the player, including
  // the bowl of the spoon. The towel bends in two axes, even at the hem.
  function point(d, offset, out) {
    if (d <= end) return cloth(offset, d, out)
    const z = hem - (d - end)
    ray.origin.set(ORIGIN.x + offset, ORIGIN.y + .12, ORIGIN.z + z)
    const hit = ground.raycastFirst(ray, DoubleSide, 0, .16)
    if (hit) return out.copy(hit.point)
    return out.set(ray.origin.x, ORIGIN.y, ray.origin.z)
  }
  function surface(want, out) {
    const d = s + a.subVectors(want, at).dot(along)
    const x = want.x - (d <= end ? cloth(0, d, b).x : ORIGIN.x)
    point(d, x, out)
    return true
  }
  function lateral(d) {
    if (d <= end) return .018 + .007 * sin((end - d) * 21)
    if (d >= finish) return MathUtils.lerp(NEST.x, DEN.x, smoothstep(d - finish, 0, .023))
    const z = hem - (d - end)
    // A quick slalom on the open floor, drawn in close through the split.
    const bend = .018 * Math.cos(15 * (d - end)) * (.24 + .76 * smoothstep(abs(z - 1.67), .05, .21))
    return MathUtils.lerp(bend, NEST.x, smoothstep(-z, 1.51, -NEST.z))
  }
  function place(dt) {
    const x = lateral(s)
    point(s, x, at)
    along.subVectors(point(s+.005, x, a), point(s-.005, x, b)).normalize()
    across.subVectors(point(s, x+.005, a), point(s, x-.005, b))
    up.crossVectors(across, along).normalize()
    if (dt) velocity.copy(pos)
    pos.copy(at).addScaledVector(up, NEST.y)
    if (dt) velocity.subVectors(pos, velocity).divideScalar(dt)
    // Cock the body away before a dash, glance back over both forelegs
    // when stopping, and turn into bends rather than sliding sideways.
    if (reunion>=0 || rest > .1 || goal <= from) a.copy(along).negate()
    else a.copy(along).addScaledVector(across, (lateral(s+.005)-lateral(s-.005))/.01).normalize()
    across.crossVectors(up, a).normalize()
    facing.setFromRotationMatrix(basis.makeBasis(across, up, a))
    if (dt) orientation.rotateTowards(facing, dt * 23)
    else orientation.copy(facing)
  }
  place(0)
  // Pip comes up over the edge, or from the floor when somebody hangs there already.
  function begin(d){
    s=from=goal=d;elapsed=travel=rest=alone=0
    place(0)
  }
  // Once greeted, Pip belongs at this retreat. Back through the opening
  // facing the visitor and plant on the same pavement as the player.
  function settle(){
    if(s>=finish&&reunion<0)reunion=0
  }
  function step(dt, nearest) {
    if (!(dt > 0)) return
    dt = min(.05, dt)
    if(reunion>=0){
      reunion=min(2.6,reunion+dt)
      const phase=reunion-.12
      wave=phase>0&&phase<1.32?sin(PI*phase/.66)**2:0
      const back=smoothstep(reunion,1.52,2.26)
      s=finish+(NEST.z-DEN.z)*back
      crouch=.22*smoothstep(reunion,2.2,2.58)
      place(dt)
      return
    }
    const hanging = s < end
    const lead = hanging ? .078 : .145
    // If the group turns back, come looking for them. Retrace the actual
    // bends and hems instead of respawning on the table between visits.
    alone = nearest === 0 || s - nearest > .29 ? alone + dt : 0
    const back = alone > 2 && s > start
    if (s === goal && (back || (s < finish && nearest >= s - lead * .58))) {
      from = s
      goal = back ? max(start, s - .17) : min(finish, s + .26, max(s, nearest) + lead)
      travel = abs(goal - from) / (hanging ? .29 : .36)
      elapsed = rest > .1 ? -.105 : 0
      rest = 0
    }
    if (s !== goal) {
      elapsed += dt
      // A short crouch, a fast burst, then plant all eight feet.
      s = MathUtils.lerp(from, goal, smoothstep(elapsed, 0, travel))
      crouch = elapsed < 0 ? .55 * sin(-PI * elapsed / .105) : 0
      wave = 0
    } else {
      rest += dt
      const phase = (rest - .18) % 3.35
      wave = phase > 0 && phase < 1.32 ? sin(PI * phase / .66) ** 2 : 0
    }
    place(dt)
  }
  return {step, settle, begin, pos, velocity, orientation, surface, at, up,
    get distance() { return s }, get arrived() { return s >= finish },
    get wave() { return wave }, get crouch() { return crouch }}
}

// `make` gives another spider like the player's.
export function createPip(world, ground, make = () => createSpider({density: 1, seed: 71})) {
  const spider = make(), motion = createScuttle(ground)
  const coat = createWardrobe(spider)
  coat.wear(7)
  coat.update(1)
  const {root} = spider
  root.name = 'Pip'
  root.scale.multiplyScalar(.77)
  root.traverse(o => o.layers.set(4))
  const plane = new Group(), shadow = createSpiderContact(plane)
  const up = new V(0,1,0), savedWind = new V()
  world.add(root, plane)
  root.position.copy(motion.pos)
  root.quaternion.copy(motion.orientation)
  const local=new V().subVectors(motion.pos,ORIGIN)
  spider.plant(motion.surface)
  function update(dt, {player, game, net}, frame) {
    // Read the shared positions without draining the event queue a second
    // time or moving anybody's collider. A companion can start the chase.
    let nearest = 0
    if (net.run.entered && game.screen==='play' && !game.over)
      nearest = net.street ? progress(player.pos.x - ORIGIN.x, player.pos.z - ORIGIN.z) : approach(player.pos)
    for (const r of net.rivals.values())
      if (r.here && !r.recorded && !r.street && r.body?.shown && !r.state.over)
        nearest = max(nearest, approach(r.body.pos))
    for (const [id,{pos}] of frame.players) {
      if (!net.rivals.get(id)?.state?.over) nearest = max(nearest, progress(pos.x, pos.z))
    }
    if (net.status === 'online') motion.step(dt, nearest)
    else motion.velocity.set(0,0,0)
    root.position.copy(motion.pos)
    root.quaternion.copy(motion.orientation)
    local.subVectors(motion.pos,ORIGIN)
    const savedPuff = puff.value
    savedWind.copy(wind.value)
    spider.update(dt, {grounded:true, velocity:motion.velocity, surface:motion.surface,
      wave:motion.wave, crouch:motion.crouch, lookPitch:-.13*motion.wave, sparing:true})
    wind.value.copy(savedWind)
    puff.value = savedPuff
    plane.position.copy(motion.at)
    plane.quaternion.setFromUnitVectors(up, motion.up)
    shadow.update(spider)
  }
  root.visible=plane.visible=false
  return {update, settle:motion.settle, parts:[root,plane],
    arrive(d){
      motion.begin(d)
      root.position.copy(motion.pos);root.quaternion.copy(motion.orientation)
      root.visible=plane.visible=true
      spider.plant(motion.surface)
    },
    resolve(p,camera=false){resolveNest(p,local,camera)},
    get arrived() { return motion.arrived }, get wave() { return motion.wave },
    dispose() { shadow.dispose(); plane.removeFromParent(); root.removeFromParent() }}
}

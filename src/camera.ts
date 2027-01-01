import {TURN, HURRY, dip} from './view.ts'
import * as T from 'three'
import type {MeshBVH} from 'three-mesh-bvh'
import {cutaway} from './light.ts'
import {NOTES} from './notes.ts'
import {RIDE} from './spider.ts'
import type {Orbit} from './orbit.ts'
import type {Player} from './player.ts'
import type {Game} from './round.ts'
import type {Spider} from './spider.ts'
import type {View} from './view.ts'

const V = T.Vector3,
  {clamp, lerp, smoothstep, damp} = T.MathUtils,
  UP = new V(0, 1, 0),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const SIDES = [
  [0, 0],
  [0, 0.4],
  [0.5, 0.1],
  [-0.5, 0.1],
  [0, 0.8],
  [1, 0.2],
  [-1, 0.2],
  [1.6, 0.3],
  [-1.6, 0.3],
  [2.3, 0.4],
  [-2.3, 0.4],
  [3.1, 0.4],
  [0, 1.3],
]

export type FilmedGame = Pick<
  Game,
  'screen' | 'note' | 'free' | 'over' | 'reason' | 'look' | 'facing' | 'shake' | 'prey'
>
export type FilmedPlayer = Pick<
  Player,
  | 'pos'
  | 'vel'
  | 'up'
  | 'forward'
  | 'mode'
  | 'charging'
  | 'leaping'
  | 'rope'
  | 'climb'
  | 'onBack'
  | 'companion'
  | 'towerBase'
  | 'towerTop'
>
export type Seen = {
  game: FilmedGame
  player: FilmedPlayer
  spider: Pick<Spider, 'root' | 'head'>
  view: View
  bvh: MeshBVH
  clock: number
}
export type Camera = {
  yaw: number
  pitch: number
  dist: number
  pos: T.Vector3
  look: T.Vector3
  fov: number
  free: number
  near: number
  far: number
  open: number
  blend: number
  hold: number
  held: T.Vector2
  aim: T.Vector3
  set?: boolean
  settle?: number
  side?: number
  reach?: number
  home?: boolean
  first?: number
  round?: number
  lost?: boolean
  drift?: number
  swing?: number
  quick?: number
  sink?: number
  cut?: number
  turn(dx: number, dy: number, k: number): void
  heading(): number
  frame(step: number, real: number, seen: Seen): void
  still(seen: {player: Pick<Player, 'pos' | 'up'>; bvh: Seen['bvh']}): {near: number; far: number; aperture: number}
}

export function createCamera(
  camera: T.PerspectiveCamera,
  orbit: Pick<Orbit, 'yaw' | 'pitch' | 'zoom' | 'step'>,
): Camera {
  const tmp = new V(),
    tmp2 = new V(),
    at = new V(),
    deep = new V(),
    ray = new T.Ray(),
    m4 = new T.Matrix4(),
    quat = new T.Quaternion()
  const middle = new V()
  const cam = {
    yaw: 0,
    pitch: 0.24,
    dist: 0.1,
    pos: new V(),
    look: new V(),
    fov: 58,
    free: 0,
    near: 0.05,
    far: 0.06,
    open: 1,
    blend: 0,
    hold: 0,
    held: new T.Vector2(),
    aim: new V(),
  } as Camera
  const depth = (p: T.Vector3) => {
    camera.updateMatrixWorld()
    return -deep.copy(p).applyMatrix4(camera.matrixWorldInverse).z
  }
  function focus(real: number, near: number, far: number, open: number) {
    const k = cam.set ? 12 : 1e3
    cam.set = true
    cam.near = damp(cam.near, Math.max(0.006, near), k, real)
    cam.far = damp(cam.far, Math.max(0.008, far), k, real)
    cam.open = damp(cam.open, open, k / 2, real)
  }
  function swing(to: T.Vector3, k: number, centre: T.Vector3) {
    tmp2.subVectors(cam.pos, centre)
    const far = tmp2.length()
    cam.pos.lerp(to, k)
    const near = tmp2.subVectors(cam.pos, centre).length(),
      keep = lerp(far, to.distanceTo(centre), k)
    if (near < keep && near > 1e-5) cam.pos.copy(centre).addScaledVector(tmp2, keep / near)
  }

  cam.turn = (dx, dy, k) => {
    if (!dx && !dy) return
    cam.yaw -= dx * k
    cam.pitch = clamp(cam.pitch + dy * k, -0.75, 1.25)
    cam.free = 1.6
  }
  cam.heading = () => cam.yaw + cam.hold
  cam.frame = (step, real, {game, player, spider, view, bvh, clock}) => {
    const dt = Math.max(step, real * 0.6)
    if (game.screen !== 'play' && game.screen !== 'over') cam.first = damp(cam.first || 0, 0, 9, real)
    const portrait = camera.aspect < 1,
      fly = player.mode !== 'ground'
    cam.settle = Math.min(1, (cam.settle || 0) + real * 0.7)
    const glide = (rate: number) => lerp(1 - Math.exp(-real * rate), 1, smoothstep(cam.settle!, 0.45, 1))
    if (game.screen !== 'play') orbit.step(real, -0.2, 1.15, ['menu', 'loading', 'spider'].includes(game.screen))
    if (game.screen === 'notes' || game.screen === 'coats') {
      const fitting = game.screen === 'coats'
      const [turn, height, away, z, y] = fitting ? [1.98, 32, 45, -1, 0] : NOTES[game.note].shot,
        turned = Math.atan2(player.forward.x, player.forward.z) + turn + Math.sin(clock * 0.3) * 0.07 + orbit.yaw.x,
        d = away * 0.001 * (portrait ? 1.35 : 1.1) * (1 - orbit.zoom.x * 0.3),
        rise = Math.asin(clamp(height / Math.hypot(height, away), -1, 1)) + orbit.pitch.x
      at.copy(player.pos).addScaledVector(player.forward, z * 0.001)
      at.y += y * 0.001
      const seat = (n: number, out: T.Vector3) => {
        const a = turned + SIDES[n][0],
          b = Math.min(1.3, rise + SIDES[n][1])
        return out.set(
          at.x + Math.sin(a) * Math.cos(b) * d,
          Math.max(player.pos.y - RIDE * 0.001 + 0.003, at.y + Math.sin(b) * d),
          at.z + Math.cos(a) * Math.cos(b) * d,
        )
      }
      const clear = (n: number) => {
        ray.origin.copy(player.pos).addScaledVector(player.up, 0.002)
        ray.direction.subVectors(seat(n, tmp), ray.origin)
        const l = ray.direction.length()
        ray.direction.divideScalar(l)
        const h = bvh.raycastFirst(ray, T.DoubleSide)
        return h ? Math.min(1, h.distance / (l + 0.004)) : 1
      }
      if (clear(cam.side || 0) < 1) {
        let best = 0
        for (let n = 0; n < SIDES.length && best < 1; n++) {
          const v = clear(n)
          if (v > best) {
            best = v
            cam.side = n
          }
        }
      }
      const open = clear(cam.side || 0)
      seat(cam.side || 0, tmp)
      if (open < 1)
        tmp
          .sub(at)
          .multiplyScalar(Math.max(0.4, open * 0.92))
          .add(at)
      const k = glide(4.2)
      swing(tmp, k, player.pos)
      tmp.subVectors(at, cam.pos).normalize()
      tmp2.set(-tmp.z, 0, tmp.x)
      tmp.copy(at).addScaledVector(tmp2, portrait ? 0 : -d * 0.26)
      if (portrait) tmp.y -= d * 0.22
      cam.look.lerp(tmp, k)
      camera.position.copy(cam.pos)
      camera.lookAt(cam.look)
      cam.fov = damp(cam.fov, portrait ? 52 : 40, 5, real)
      focus(real, depth(at) - (fitting ? 0.013 : 0.005), depth(at) + (fitting ? 0.013 : 0.003), 1)
      cam.blend = 0
      cam.aim.subVectors(cam.look, player.pos)
    } else if (game.screen === 'menu' || game.screen === 'loading' || game.screen === 'spider') {
      const mine = game.screen === 'spider'
      const t = clock * 0.16,
        calm = mine ? 0 : 1 - smoothstep(Math.abs(orbit.yaw.x) + Math.abs(orbit.pitch.x), 0.1, 0.7),
        a =
          Math.atan2(player.forward.x, player.forward.z) + (mine ? 0.62 : 0.1) + Math.sin(t) * 0.1 * calm + orbit.yaw.x
      const open = game.free || (portrait ? 0.42 : 0.6),
        lens = portrait ? 0.488 : 0.344,
        fits = clamp(0.0181 / (lens * camera.aspect * (portrait ? 1 : open)), portrait ? 0.064 : 0.056, 0.086)
      const want = lerp(
          mine ? fits : portrait ? 0.064 : 0.05 + Math.sin(t * 0.7) * 0.003 * calm,
          portrait ? 0.042 : 0.031,
          orbit.zoom.x,
        ),
        floor = player.pos.y - RIDE * 0.001 + 0.003
      at.copy(player.pos).addScaledVector(player.up, 0.001)
      const rise = Math.max(
        (mine ? 0.3 : 0.08) + Math.sin(t * 1.3) * 0.03 * calm + orbit.pitch.x,
        -Math.asin(clamp((at.y - floor) / want, 0, 1)),
      )
      tmp2.set(Math.sin(a) * Math.cos(rise), Math.sin(rise), Math.cos(a) * Math.cos(rise))
      ray.origin.copy(at)
      ray.direction.copy(tmp2)
      const wall = bvh.raycastFirst(ray, T.DoubleSide),
        d = (cam.reach = Math.min(
          damp(cam.reach || want, want, 4, real),
          wall ? Math.max(0.02, wall.distance - 0.006) : want,
        ))
      tmp.copy(at).addScaledVector(tmp2, d)
      const k = cam.home ? glide(5) : 1
      if (!cam.home) cam.settle = 1
      cam.home = true
      swing(tmp, k, player.pos)
      const off = d * lens * (1 - open),
        aside = portrait ? 0 : mine ? off * camera.aspect : d * 0.21
      tmp.set(at.x - Math.cos(a) * aside, at.y - (portrait ? (mine ? off : d * 0.2) : 0), at.z + Math.sin(a) * aside)
      cam.look.lerp(tmp, k)
      camera.position.copy(cam.pos)
      camera.lookAt(cam.look)
      cam.fov = k < 1 ? damp(cam.fov, portrait ? 52 : 38, 5, real) : portrait ? 52 : 38
      tmp.set(0, 1.05, 8.9).applyMatrix4(spider.head.matrixWorld)
      const eyes = depth(tmp),
        whole = depth(player.pos)
      focus(
        real,
        lerp(whole - 0.014, eyes - 0.004, calm),
        lerp(whole + 0.013, eyes + 0.005, calm),
        lerp(0.8, 1.35, calm),
      )
      cam.blend = 0
      cam.aim.subVectors(cam.look, player.pos)
    } else {
      cam.blend = Math.min(1, cam.blend + real * 0.85)
      const ease = 1 - Math.pow(1 - cam.blend, 4)
      cam.free = Math.max(0, cam.free - real)
      if (game.screen === 'over') cam.yaw += real * 0.1
      cam.round = damp(
        cam.round || 0,
        player.rope
          ? clamp(wrap(Math.atan2(player.rope.w.x, player.rope.w.z) + 0.5 - cam.yaw) * 4, -TURN * HURRY, TURN * HURRY)
          : 0,
        9,
        real,
      )
      cam.yaw += cam.round * real
      const h = Math.hypot(player.vel.x, player.vel.z),
        off = wrap(Math.atan2(-player.vel.x, -player.vel.z) - cam.yaw),
        rides = player.mode === 'silk',
        lost = cam.free === 0 && !game.over && !player.charging && h > 0.05 && (rides || (!fly && player.up.y > 0.75))
      cam.lost = lost && Math.abs(off) < 2.3 && Math.abs(off) > (cam.lost ? 0.12 : 0.6)
      cam.drift = damp(cam.drift || 0, cam.lost ? clamp(off * 0.9, -0.6, 0.6) : 0, 2.5, real)
      cam.yaw += cam.drift * real
      if (lost && !rides) cam.pitch = damp(cam.pitch, 0.27, 0.35, real)
      const speed = player.leaping ? 0 : player.vel.length(),
        struck = game.over > 0.9 && game.reason === 'swat',
        fov = portrait ? 74 : 60
      let want = 0.072 * (portrait ? 1.35 : 1) * (struck ? 0.68 : game.over && game.reason !== 'swat' ? 0.75 : 1)
      const {towerBase: base, towerTop: top} = player,
        tower = base && top && !game.over && !fly
      if (tower) {
        middle.lerpVectors(base, top, 0.5)
        const radius = top.distanceTo(middle) + 0.014,
          across = Math.hypot(top.x - middle.x, top.z - middle.z) + 0.017
        const slope = 0.8 * Math.tan(T.MathUtils.degToRad(fov / 2))
        want = Math.max(want, radius * Math.hypot(1, 1 / slope), radius + across / (slope * camera.aspect))
      }
      if (struck) cam.pitch = damp(cam.pitch, 0.72, 1.5, real)
      cam.dist = damp(cam.dist, want, tower ? 9 : 1.6, real)
      cam.quick = damp(cam.quick || 0, player.rope || (player.mode === 'air' && player.pos.y < -0.03) ? 1 : 0, 14, real)
      view.step(real, {
        pos: player.pos,
        centre: tower ? middle : null,
        normal: player.mode === 'ground' ? player.climb?.normal || player.up : UP,
        vel: player.mode === 'ground' ? player.vel : null,
        yaw: cam.yaw + orbit.yaw.x,
        pitch: clamp(cam.pitch + orbit.pitch.x, -0.75, 1.35),
        dist: cam.dist,
        low: struck ? 0.9 : 0,
        quick: cam.quick,
      })
      cam.pos.copy(view.pos)
      cam.look.copy(view.look)
      cam.cut = cam.first ? 0 : view.cut
      cam.sink = damp(
        cam.sink || 0,
        portrait && game.screen !== 'play' ? (game.screen === 'pause' ? 0.06 : struck ? 0.057 : 0.046) : 0,
        3,
        real,
      )
      cam.look.y -= cam.sink
      const k = ease
      camera.position.lerpVectors(camera.position, cam.pos, k < 1 ? k * 0.14 + (k > 0.97 ? 0.86 : 0) : 1)
      cam.aim.multiplyScalar(Math.exp(-real * 5))
      tmp2.copy(cam.look)
      if (k < 1) tmp2.lerp(tmp.copy(player.pos).add(cam.aim), 1 - k)
      camera.lookAt(tmp2)
      cam.first = damp(
        cam.first || 0,
        game.look && (game.facing || cam.first! > 0.5) && !game.over && game.screen === 'play' ? 1 : 0,
        9,
        real,
      )
      if (cam.first > 0.002) {
        const e = smoothstep(cam.first, 0, 1)
        tmp.set(0, 2.2, 9.6).applyMatrix4(spider.root.matrixWorld)
        camera.position.lerp(tmp, e)
        tmp2
          .set(-Math.sin(cam.yaw), -Math.tan(dip(cam.pitch)), -Math.cos(cam.yaw))
          .addScaledVector(player.up, -Math.max(0, 1 - Math.abs(player.up.y)) * 0.2)
        m4.lookAt(tmp, tmp.clone().add(tmp2), UP)
        camera.quaternion.slerp(quat.setFromRotationMatrix(m4), e)
      }
      if (game.shake > 0.001) {
        const s = game.shake * game.shake * 0.007
        camera.rotateX(Math.sin(clock * 47) * s)
        camera.rotateY(Math.sin(clock * 39 + 2) * s * 0.6)
        game.shake *= Math.exp(-real * 6)
      }
      cam.fov = damp(cam.fov, fov + clamp(speed - 0.25, 0, 1.4) * 4 - (cam.first || 0) * 14, 5, dt)
      const own = depth(player.pos),
        prey = game.prey?.alive ? depth(game.prey.pos) : 0,
        first = (cam.first || 0) > 0.5
      const other = player.onBack ? depth(player.onBack.pos) : rides && player.companion ? depth(player.companion) : own
      if (first) focus(real, 0.04, 0.5, 0.8)
      else if (tower) {
        const bottom = depth(base),
          highest = depth(top)
        focus(
          real,
          Math.min(own, bottom, highest) - 0.014,
          Math.max(own, bottom, highest, prey < 0.3 ? prey : 0) + 0.014,
          0.75,
        )
      } else
        focus(
          real,
          Math.min(own, other > 0.02 ? other : own) - 0.008,
          Math.max(own, other, prey < 0.3 ? prey : 0) + 0.006,
          lerp(0.95, 0.7, clamp(cam.dist * 8 - 0.5, 0, 1)),
        )
    }
    if (Math.abs(camera.fov - cam.fov) > 0.01) {
      camera.fov = cam.fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    if (game.screen !== 'play' && game.screen !== 'over') cam.cut = 0
    tmp.copy(player.pos).applyMatrix4(camera.matrixWorldInverse)
    cutaway.value.set(tmp.x, tmp.y, tmp.z, cam.cut! > 0.02 ? cam.cut! * 0.045 : 0)
  }
  cam.still = ({player, bvh}) => {
    at.copy(player.pos).addScaledVector(player.up, 0.001)
    tmp2.subVectors(camera.position, at).normalize()
    ray.origin.copy(at)
    ray.direction.copy(tmp2)
    const wall = bvh.raycastFirst(ray, T.DoubleSide)
    const d = Math.min(lerp(0.094, 0.06, orbit.zoom.x), wall ? Math.max(0.02, wall.distance - 0.006) : 1),
      half = lerp(0.0206, 0.0142, orbit.zoom.x) / d / camera.aspect
    camera.position.copy(at).addScaledVector(tmp2, d)
    camera.position.y = Math.max(camera.position.y, player.pos.y - RIDE * 0.001 + 0.003)
    camera.lookAt(tmp.copy(at).setY(at.y - d * half * 0.17))
    camera.fov = (Math.atan(half) * 360) / Math.PI
    camera.updateProjectionMatrix()
    const whole = depth(player.pos)
    return {near: whole - 0.014, far: whole + 0.013, aperture: 0.8}
  }
  return cam
}

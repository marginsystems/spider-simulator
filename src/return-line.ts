import {REACH} from './line-path.ts'
import {GRAB} from './silk-ride.ts'
import type {Vector3} from 'three'
import type {SilkPath} from './line-path.ts'
import type {LineOwner, SharedLine, VisibleLine} from './net/lines.ts'
import type {Player} from './player.ts'
import type {Ride} from './silk-ride.ts'
import type {Feel} from './spider.ts'
import type {Sway} from './sway.ts'
export const WEAVE_LEVEL = 3,
  LIFE = 45,
  COOLDOWN = 10
export const GRACE = 3
const SPRING = 'cubic-bezier(.22,1.18,.36,1)'
const near = Math.max(GRAB, 0.05)

export const SAY = {
  ride: [
    'W up · S down · Let go to hang · Hold Space to leap off',
    'Stick up or down to climb · Let go to hang · Hold Pounce to leap off',
  ].map(t => t.replace(/ ·/g, '\u00a0·').replace('Let go to hang', 'Let\u00a0go\u00a0to\u00a0hang')),
  grab: ['Hold F in the air to catch any silk line', 'Hold Grab in the air to catch any silk line'],
}

export type WovenLine = {
  local: boolean
  sway: Sway
  points: Vector3[]
  normals?: Vector3[] | null
  grip?: Vector3 | null
  glow: number
  at: Vector3
  age: number
  left: number
}
export type BorrowedLine = VisibleLine & Pick<WovenLine, 'normals'>
type Hit = {route: SilkPath; line: WovenLine; a: number; d: number}
export type LineRoom = {
  lines?: SharedLine[]
  rivals?: {values(): Iterable<Pick<LineOwner, 'body'>>}
  showLine(path: SilkPath | null, seconds: number): void
}
export type Weaver = Pick<
  Player,
  | 'pos'
  | 'mode'
  | 'charging'
  | 'fire'
  | 'climb'
  | 'down'
  | 'leaping'
  | 'riding'
  | 'line'
  | 'lineClosing'
  | 'shared'
  | 'weave'
  | 'tie'
  | 'tether'
  | 'tetherLine'
  | 'grab'
  | 'drop'
  | 'reach'
  | 'ride'
  | 'route'
>
export type ReturnLineParts = {
  player: Weaver
  skills: {level: number}
  button: HTMLButtonElement
  toast(text: string): void
  sound(name: string, strength?: number): void
  hint?(text: string, ms?: number): void
  touch?: boolean
  now?(): number
}

export function createReturnLine({
  player,
  skills,
  button,
  toast,
  sound,
  hint = () => {},
  touch = false,
  now = () => performance.now() / 1000,
}: ReturnLineParts) {
  const label = button.querySelector('strong')!,
    timer = button.querySelector('small')!,
    key = button.querySelector('kbd')
  const feel: {at: Vector3 | null; k: number} = {at: null, k: 0}
  let path: SilkPath | null = null,
    drawn: WovenLine | null = null,
    end = 0,
    replace = 0,
    last = '',
    armed = false,
    held = false,
    taught = 0,
    told = 0,
    was: Ride | null = null,
    warned = 0
  const unlocked = () => skills.level >= WEAVE_LEVEL
  const set = (value: boolean) => {
    player.weave = armed = value
  }
  const routes = new WeakMap<WovenLine, SilkPath | null>()
  let shared: BorrowedLine[] = []
  function snap() {
    if (player.drop()) sound('snapped')
  }
  function gone() {
    if (player.riding?.path === path) snap()
    path?.sway.free()
    path = drawn = player.line = null
  }
  function clear() {
    if (player.riding) player.drop()
    shared = []
    player.shared.length = 0
    path = drawn = was = player.line = null
    end = replace = warned = 0
    held = false
    set(false)
    player.reach(false)
    button.hidden = true
  }
  function expire(t: number) {
    if (!path || t < end) return
    player.lineClosing = true
    if (t >= end + GRACE || !(path.sway.loaded || player.riding?.path === path || drawn!.grip)) gone()
  }
  function sync(net?: Pick<LineRoom, 'lines'> | null) {
    expire(now())
    shared = (net?.lines as BorrowedLine[] | undefined) || []
    player.shared.length = 0
    const ride = player.riding
    if (ride && ride.path !== path && !shared.some(line => line.sway === ride.line)) snap()
    if (!unlocked()) return
    for (const line of shared) {
      if (line.left <= 0) continue
      if (!routes.has(line)) {
        if (line.sway.near(player.pos, player.pos).d > 0.13) continue
        const route = player.route(line)
        routes.set(line, route)
        if (route) line.normals = route.normals
      }
      const route = routes.get(line)
      if (route) player.shared.push(route)
    }
  }
  function targets() {
    const air = player.mode === 'air',
      hits: Hit[] = []
    if (
      !unlocked() ||
      player.down ||
      (!air && (player.mode !== 'ground' || player.charging || player.fire || player.climb))
    )
      return hits
    function check(route: SilkPath, line: WovenLine) {
      const {d, a} = route.sway.reach(player.pos, player.pos)
      if (d <= (air ? near : REACH)) hits.push({route, line, a, d})
    }
    if (player.line && !player.lineClosing) check(player.line, drawn!)
    for (const line of shared) if (line.left > 0 && routes.get(line)) check(routes.get(line)!, line)
    return hits.sort((a, b) => a.d - b.d)
  }
  function press() {
    held = true
    if (!unlocked()) {
      toast('Silk lines unlock at level 3')
      return
    }
    const t = now()
    expire(t)
    if (player.mode !== 'silk') player.reach(true)
    if (player.mode !== 'ground' || player.down || player.fire || player.climb) return
    if (armed) {
      set(false)
      return
    }
    const hits = targets()
    if (hits.length) {
      if (hits.some(hit => player.ride(hit.route))) sound('grip', 1)
      else toast('No room to climb on here')
      return
    }
    if (t < replace) {
      toast('Your line is still fresh')
      return
    }
    set(true)
    toast(path ? 'Pounce to replace your line' : 'Pounce to spin a fly trap')
  }
  function release() {
    held = false
    player.reach(false)
  }
  function woven(route: SilkPath | null) {
    const t = now()
    if (!route) {
      toast('No clear path · Try a longer jump')
      return false
    }
    path?.sway.free()
    path = player.line = route
    player.lineClosing = false
    warned = 0
    end = t + LIFE
    replace = t + COOLDOWN
    drawn = {
      local: true,
      sway: route.sway,
      points: route.points,
      normals: route.normals,
      grip: null,
      glow: 0,
      at: route.points[0].clone(),
      age: 0,
      left: LIFE,
    }
    route.sway.pluck(route.length / 2, {x: 0, y: -0.12, z: 0})
    sound('thwip')
    toast(touch ? 'Line set · Tap to climb' : 'Line set · F to climb')
    return true
  }
  function display(name: string, seconds: number, active: boolean, disabled: boolean) {
    const shown = !button.hidden
    button.hidden = false
    const state = name + seconds + active + disabled + armed
    if (last === state) return
    last = state
    const other = label.textContent !== name,
      size = shown &&
        other &&
        (button.animate as HTMLElement['animate'] | undefined) &&
        !matchMedia('(prefers-reduced-motion:reduce)').matches && [button.offsetWidth, button.offsetHeight]
    label.textContent = name
    timer.hidden = !seconds
    if (key) key.hidden = touch || !!player.riding
    timer.textContent = seconds ? seconds + 's' : ''
    button.setAttribute('aria-pressed', String(armed || (held && player.mode === 'air')))
    button.disabled = disabled
    button.classList.toggle('lit', active)
    button.classList.toggle('fading', seconds > 0 && seconds <= 5)
    if (size) {
      const how = {duration: 420, easing: SPRING}
      button.animate(
        [
          {width: size[0] + 'px', height: size[1] + 'px'},
          {width: button.offsetWidth + 'px', height: button.offsetHeight + 'px'},
        ],
        how,
      )
      label.animate(
        [
          {opacity: 0, transform: 'translateY(6px)'},
          {opacity: 1, transform: 'none'},
        ],
        how,
      )
    }
  }
  function frame(net: LineRoom | null | undefined, playing: boolean, dt = 0) {
    const t = now()
    expire(t)
    if (!playing && (armed || held)) {
      set(false)
      release()
    }
    const riding = player.riding,
      air = player.mode === 'air'
    const target = targets()[0],
      close = target && (!air || target.d < GRAB)
    const lit = target?.line,
      active = riding ? (riding.path === path ? drawn : shared.find(line => line.sway === riding.line)) : lit
    let reach = 0
    if (drawn) {
      drawn.left = Math.max(0, end - t)
      drawn.age = LIFE + t - end
      drawn.sway.step(dt)
    }
    function light(line: WovenLine) {
      let k = 0
      line.grip = riding?.line === line.sway ? riding.grip : null
      if (!line.grip && line.sway.loaded) {
        for (const r of net?.rivals?.values() || []) {
          if (r.body?.riding?.line === line.sway) {
            line.grip = r.body.riding.grip
            break
          }
        }
      }
      if (line === lit) {
        line.sway.at(target.a, line.at)
        k = air ? 1 - (target.d / near) * 0.5 : 1
        if (air && player.grab) reach = Math.min(1, (near - target.d) / 0.02)
        feel.at = line.at
      }
      line.glow += (k - line.glow) * (1 - Math.exp(-dt * 11))
    }
    if (drawn) light(drawn)
    for (const line of shared) light(line)
    if (riding !== was) warned = 0
    if (riding && active && active.left < 5 && playing) {
      const left = LIFE + GRACE - active.age
      if (!warned) {
        warned = left
        toast('The line is giving way')
        hint('')
      }
      if (warned - left > 0.28 + left * 0.11) {
        warned = left
        active.sway.pluck(riding.distance, {x: (Math.random() - 0.5) * 0.1, y: -0.09, z: (Math.random() - 0.5) * 0.1})
        sound('creak', 1 - left / 8)
      }
    }
    if (player.tetherLine && player.leaping && !riding) player.tetherLine.at(player.tether, player.tie)
    feel.k += (reach - feel.k) * (1 - Math.exp(-dt * 24))
    if (player.riding && !was && playing && taught < 2) {
      taught++
      hint(SAY.ride[+touch], 6500)
    }
    if (was && !player.riding && player.leaping && playing && told < 2) {
      told++
      hint(SAY.grab[+touch], 3500)
    }
    was = player.riding
    net?.showLine(path, drawn?.left || 0)
    if (!net || !playing || !unlocked()) button.hidden = true
    else {
      const seconds = Math.ceil((active || drawn)?.left || 0)
      if (player.riding) display(seconds ? 'On silk' : 'Breaking', seconds, true, false)
      else if (armed) display('Ready', 0, true, false)
      else if (air && ((player.line && !player.lineClosing) || player.shared.length) && !player.down)
        display(held ? 'Reaching' : touch ? 'Grab' : 'Hold to grab', seconds, !!close || held, false)
      else if (close)
        display(
          target.route.rise * (target.a < target.route.length / 2 ? 1 : -1) > 0.1 ? 'Climb' : 'Ride',
          seconds,
          true,
          false,
        )
      else if (t < replace) display('Line', seconds, false, false)
      else display(path ? 'Reweave' : 'Weave', seconds, false, false)
    }
    return drawn
  }
  return {
    press,
    release,
    sync,
    frame,
    clear,
    woven,
    launched() {
      armed = false
    },
    get path() {
      return path
    },
    get feel() {
      return feel.at && feel.k > 0.02 && !player.riding ? (feel as Feel) : null
    },
  }
}

export type ReturnLine = ReturnType<typeof createReturnLine>

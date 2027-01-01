import {Vector2} from 'three'
import {$} from './hud.ts'
import {REMIX} from './remix.config.ts'
import type {Orbit} from './orbit.ts'
import type {Screen} from './round.ts'

export interface InputActions {
  begin(): void
  restart(): void
  pause(how?: 'auto'): void
  sound(): void
  shut(): void
  close(): void
  leaf(by: number): void
  browse(by: number): void
  skills(): void
  journal(): void
  coats(): void
  nest?(): void
  wear?(): void
  signal(kind: number): void
  weave(down: boolean): void
  leap(down: boolean): void
  cancelLeap(): void
  eyes(through: number): void
  look(dx: number, dy: number, k: number): void
  point(x: number, y: number): void
}
export type Place = Screen | 'home' | 'skills' | 'rooms' | 'photo'
export type InputParts = {
  screen(): Place
  orbit: Pick<Orbit, 'push' | 'grab' | 'move' | 'drop' | 'held' | 'release' | 'closer'>
  coarse: boolean
  free: boolean
  on: InputActions
}
type Finger = Pick<PointerEvent, 'pointerId' | 'pointerType' | 'clientX' | 'clientY'>
type Drag = {id: number; x: number; y: number}

export function createInput({screen, orbit, coarse, free, on}: InputParts) {
  const keys = new Set<string>(),
    stick = new Vector2(),
    ends = new AbortController(),
    {signal} = ends
  const pad = $('#stick') as HTMLElement,
    nub = pad.firstElementChild as HTMLElement,
    pounce = $('#leap') as HTMLElement
  let dragging: Drag | null = null,
    steering: number | null = null,
    aiming: (Drag & {moved: boolean}) | null = null
  const lock = () => {
    if (!coarse && !free)
      try {
        ;($('#world') as HTMLElement).requestPointerLock?.()?.catch?.(() => {})
      } catch {}
  }
  addEventListener(
    'keydown',
    e => {
      if (screen() === 'skills') {
        if (e.code === 'KeyK' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) on.skills()
        return
      }
      if (
        screen() === 'rooms' ||
        screen() === 'photo' ||
        screen() === 'home' ||
        document.activeElement?.matches('input,textarea')
      )
        return
      if (
        ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) &&
        (screen() === 'play' || !document.activeElement?.matches('button'))
      )
        e.preventDefault()
      if (e.repeat) return
      keys.add(e.code)
      if (e.code === 'KeyM') on.sound()
      else if (e.code === 'KeyX') on.shut()
      else if (e.code === 'KeyJ' && !e.ctrlKey && !e.metaKey && !e.altKey) on.journal()
      else if (e.code === 'KeyN' && !e.ctrlKey && !e.metaKey && !e.altKey) on.nest?.()
      else if (screen() === 'play' && e.code === 'KeyV' && !e.ctrlKey && !e.metaKey && !e.altKey) on.wear?.()
      else if (e.code === 'KeyK' && !e.ctrlKey && !e.metaKey && !e.altKey) on.skills()
      else if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey && !e.altKey) on.coats()
      else if (screen() === 'coats') {
        const by = ({ArrowLeft: -1, ArrowRight: 1, ArrowUp: -6, ArrowDown: 6} as Partial<Record<string, number>>)[
          e.code
        ]
        if (by) on.browse(by)
        else if (e.code === 'Escape') on.coats()
      } else if (screen() === 'spider') {
        if (e.code === 'Escape') on.journal()
        else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') orbit.push(e.code === 'ArrowLeft' ? -2.4 : 2.4)
      } else if (screen() === 'notes') {
        if (e.code === 'ArrowLeft') on.leaf(-1)
        else if (e.code === 'ArrowRight') on.leaf(1)
        else if (e.code === 'Escape') on.close()
      } else if (screen() === 'play') {
        if (e.code === 'Space' && !aiming) on.leap(true)
        else if (e.code === 'KeyE') on.eyes(1)
        else if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey && !e.altKey) on.weave(true)
        else if (e.code === 'KeyQ') on.signal(1)
        else if (/^Digit[1-4]$/.test(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) on.signal(Number(e.code.at(-1)))
        else if (e.code === 'Escape' || e.code === 'KeyP') on.pause()
      } else if (screen() === 'pause' && e.code === 'KeyR') on.restart()
      else if ((screen() === 'menu' || screen() === 'loading') && (e.code === 'ArrowLeft' || e.code === 'ArrowRight'))
        orbit.push(e.code === 'ArrowLeft' ? -2.4 : 2.4)
      else if (
        (e.code === 'Enter' || e.code === 'Space' || (e.code === 'KeyR' && screen() === 'over')) &&
        !($('#play') as HTMLButtonElement).disabled &&
        document.activeElement !== $('#play') &&
        !document.activeElement?.matches(
          '#sound,#open,#again,#together,#invite,#privateRoom,#shut,#collection,#skills,#tips,#mySpider,#dailyHint,#nestShortcut',
        )
      )
        on.begin()
    },
    {signal},
  )
  addEventListener(
    'keyup',
    e => {
      const held = keys.delete(e.code)
      if (e.code === 'Space' && held && !aiming) on.leap(false)
      if (e.code === 'KeyE') on.eyes(0)
      if (e.code === 'KeyF') on.weave(false)
    },
    {signal},
  )
  {
    const b = $('#eyes') as HTMLElement,
      hold = (down: boolean) => {
        b.classList.toggle('down', down)
        on.eyes(down ? 1 : 0)
      }
    b.addEventListener(
      'pointerdown',
      e => {
        e.preventDefault()
        b.setPointerCapture(e.pointerId)
        hold(true)
      },
      {signal},
    )
    b.addEventListener('lostpointercapture', () => hold(false), {signal})
  }
  ;($('#shut') as HTMLElement).addEventListener(
    'pointerdown',
    e => {
      if (e.pointerType !== 'mouse') {
        e.preventDefault()
        on.shut()
      }
    },
    {signal},
  )
  const away = () => {
    clear()
    on.eyes(0)
    on.weave(false)
    on.pause('auto')
  }
  addEventListener('blur', away, {signal})
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) away()
    },
    {signal},
  )
  let captured = false
  document.addEventListener(
    'pointerlockchange',
    () => {
      captured = document.pointerLockElement === $('#world')
      if (!document.pointerLockElement && screen() === 'play' && !coarse && !free) on.pause('auto')
    },
    {signal},
  )
  addEventListener(
    'pointermove',
    e => {
      on.point((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1)
      if (screen() !== 'play') return
      if (document.pointerLockElement) {
        if (captured) on.look(e.movementX, e.movementY, 0.0023)
      } else if (dragging && dragging.id === e.pointerId) {
        on.look(e.clientX - dragging.x, e.clientY - dragging.y, coarse ? 0.006 : 0.004)
        dragging.x = e.clientX
        dragging.y = e.clientY
      }
    },
    {signal},
  )
  const lobby = () => ['menu', 'loading', 'notes', 'coats', 'spider', 'over'].includes(screen())
  addEventListener(
    'pointerdown',
    e => {
      if (!lobby() || e.button || (e.target as Element).closest?.('button,a,#ledger')) return
      orbit.grab(e)
      document.body.classList.add('turning')
    },
    {signal},
  )
  addEventListener('pointermove', e => orbit.move(e), {signal})
  for (const k of ['pointerup', 'pointercancel'] as const)
    addEventListener(
      k,
      e => {
        orbit.drop(e)
        if (!orbit.held()) document.body.classList.remove('turning')
      },
      {signal},
    )
  addEventListener(
    'blur',
    () => {
      orbit.release()
      document.body.classList.remove('turning')
    },
    {signal},
  )
  addEventListener(
    'wheel',
    e => {
      if (lobby() && !(e.target as Element).closest?.('#ledger'))
        orbit.closer(-e.deltaY * (e.deltaMode ? 16 : 1) * 0.0016)
    },
    {passive: true, signal},
  )
  ;($('#world') as HTMLElement).addEventListener(
    'pointerdown',
    e => {
      if (screen() !== 'play') return
      if (!coarse && !document.pointerLockElement) lock()
      dragging = {id: e.pointerId, x: e.clientX, y: e.clientY}
    },
    {signal},
  )
  const endsTouch = ['pointerup', 'pointercancel', 'lostpointercapture'] as const
  for (const type of endsTouch)
    addEventListener(
      type,
      e => {
        if (dragging?.id === e.pointerId) dragging = null
      },
      {signal},
    )

  function rest() {
    steering = null
    stick.set(0, 0)
    nub.style.transform = ''
  }
  function steer(e: Finger) {
    if (e.pointerId !== steering) return
    const r = pad.getBoundingClientRect()
    if (!r.width || !r.height || screen() !== 'play') return rest()
    stick.set(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY).multiplyScalar(112 / r.width)
    const d = Math.min(38, stick.length()),
      slow = REMIX.spider.stalk
    if (d <= 4) {
      stick.set(0, 0)
      nub.style.transform = ''
      return
    }
    stick.setLength(Math.min(d, 34))
    nub.style.transform = `translate(${stick.x}px,${-stick.y}px)`
    stick.setLength(d <= 22 ? (slow * (d - 4)) / 18 : slow + ((1 - slow) * (d - 22)) / 16)
  }
  pad.addEventListener(
    'pointerdown',
    e => {
      if (steering !== null || screen() !== 'play') return
      pad.setPointerCapture(e.pointerId)
      steering = e.pointerId
      steer(e)
    },
    {signal},
  )
  pad.addEventListener('pointermove', steer, {signal})
  for (const type of endsTouch)
    pad.addEventListener(
      type,
      e => {
        if (steering === e.pointerId) rest()
      },
      {signal},
    )

  pounce.addEventListener(
    'pointerdown',
    e => {
      if (aiming || screen() !== 'play') return
      e.preventDefault()
      pounce.setPointerCapture(e.pointerId)
      aiming = {id: e.pointerId, x: e.clientX, y: e.clientY, moved: false}
      if (!keys.has('Space')) on.leap(true)
    },
    {signal},
  )
  function aim(e: Finger) {
    if (aiming?.id !== e.pointerId || screen() !== 'play' || e.pointerType === 'mouse') return
    const dx = e.clientX - aiming.x,
      dy = e.clientY - aiming.y,
      distance = Math.hypot(dx, dy)
    const slack = aiming.moved ? 0 : 5
    if (distance <= slack) return
    on.look(dx, dy, 0.006 * (1 - slack / distance))
    aiming.x = e.clientX
    aiming.y = e.clientY
    aiming.moved = true
  }
  pounce.addEventListener('pointermove', aim, {signal})
  for (const type of endsTouch)
    pounce.addEventListener(
      type,
      e => {
        if (aiming?.id !== e.pointerId) return
        const fire = type === 'pointerup' && screen() === 'play'
        if (fire) aim(e)
        aiming = null
        if (!keys.has('Space')) {
          if (fire) on.leap(false)
          else on.cancelLeap()
        }
      },
      {signal},
    )
  function clear() {
    if (aiming || keys.has('Space')) on.cancelLeap()
    aiming = dragging = null
    keys.clear()
    rest()
  }
  const weave = $('#weave') as HTMLElement
  let tapped = false
  weave.addEventListener(
    'pointerdown',
    e => {
      tapped = e.pointerType !== 'mouse'
      if (!tapped) return
      e.preventDefault()
      if (screen() !== 'play') return
      weave.setPointerCapture(e.pointerId)
      on.weave(true)
    },
    {signal},
  )
  weave.addEventListener('lostpointercapture', () => on.weave(false), {signal})
  weave.addEventListener(
    'click',
    e => {
      weave.blur()
      if (tapped && e.detail) return
      if (screen() === 'play') {
        on.weave(true)
        on.weave(false)
      }
    },
    {signal},
  )
  const down = (a: string, b: string) => (keys.has(a) || keys.has(b) ? 1 : 0)
  return {
    keys,
    lock,
    clear,
    dispose() {
      if (ends.signal.aborted) return
      ends.abort()
      clear()
    },
    way(out: Vector2) {
      out
        .set(
          down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'),
          down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown'),
        )
        .add(stick)
        .clampLength(0, 1)
      return keys.has('ShiftLeft') || keys.has('ShiftRight') ? out.multiplyScalar(REMIX.spider.stalk) : out
    },
  }
}

export type Input = ReturnType<typeof createInput>

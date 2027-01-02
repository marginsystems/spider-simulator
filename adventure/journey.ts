import {createTrail, EXIT} from './trail.ts'
import {record} from './travel.ts'
import {sendAgain} from './picture.ts'
import {PHONE} from '../src/phone.ts'
import './journey.css'
import type {Vector3} from 'three'
import type {MeshBVH} from 'three-mesh-bvh'
import type {Wardrobe} from '../src/coats.ts'
import type {hint} from '../src/hud.ts'
import type {Mirror} from '../src/mirror.ts'
import type {PathContext, WayDown} from './outside.ts'
import type {TrailContext} from './trail.ts'

export type JourneyContext = PathContext &
  TrailContext & {
    bvh: MeshBVH
    say: typeof hint
    calm?(hurried: () => boolean): void | Promise<void>
    clear(): void
    resume(look: Vector3): void
    hint?(text: string, ms?: number): void
    shadeGround?(): void
    wardrobe?: Wardrobe | null
    eyesight?: Mirror | null
  }

const NEAR = 0.4

export function createJourney(context: JourneyContext) {
  const {player, game, net} = context
  const trail = createTrail(context)
  let memory: Storage | undefined
  try {
    memory = localStorage
  } catch {}
  const book = record(memory)
  let path: WayDown | null = null,
    coming: Promise<WayDown | null> | null = null,
    part = 0,
    again = 0,
    gone = false,
    said = ''
  let told = book.far > 0
  const near = () => Math.hypot(player.pos.x - EXIT.x, player.pos.z - EXIT.z) < NEAR
  function prepare() {
    if (path || gone) return Promise.resolve(path)
    return (coming ??= import('./outside.ts')
      .then(({loadPath}) =>
        loadPath(context, book, {
          hurried: () => trail.descending,
          closed: () => gone,
          calm: () => context.calm?.(() => trail.descending || near()),
          onPart: p => {
            part = p
          },
        }),
      )
      .then(made => {
        if (gone) made.dispose()
        else {
          path = made
          performance.mark?.('way down')
        }
        return path
      })
      .catch((e: Error) => {
        coming = null
        again = 6
        part = 0
        if (!gone) console.info('The way down is not there yet:', e.message)
        return null
      }))
  }
  async function restore(goesOn: () => void) {
    if (PHONE && path && !net.street) {
      path.dispose()
      path = coming = null
      part = 0
    }
    await sendAgain(context.lens.renderer, goesOn)
    await path?.restored(goesOn)
  }
  function indoors(work: () => void) {
    if (path) path.indoors(work)
    else work()
  }
  function release() {
    trail.reset()
    player.useGround(context.bvh)
    context.resume(trail.target)
  }
  function wait(on: boolean | string) {
    const text = !on ? '' : `The way down is still loading. ${Math.floor(part * 10) * 10} %`
    if (text === said) return
    said = text
    context.say(text, 0)
  }
  function step(real: number) {
    const playing = game.screen === 'play' && !game.over && net.status === 'online'
    const was = trail.descending
    again = Math.max(0, again - real)
    if (!path && !coming && !again && playing && near()) void prepare()
    const edge = trail.update(real, playing, !!path)
    path?.idle(real)
    if (!was && trail.descending) context.clear()
    wait(edge === 'wait' || (said && !path && trail.descending && trail.far > 0.7))
    if (edge === 'floor') {
      trail.reset()
      path!.enter()
    } else if (edge === 'table') release()
    if (!told && playing && !game.lesson && !trail.descending && player.mode === 'ground' && trail.on()) {
      told = true
      context.say('This towel hangs to the floor. Walk on over the edge.', 4600)
    }
  }
  return {
    step,
    prepare,
    restore,
    indoors,
    exit: EXIT,
    get ready() {
      return !!path
    },
    get active() {
      return net.street
    },
    get descending() {
      return trail.descending
    },
    get surface() {
      return trail.surface
    },
    leap() {
      if (trail.level) release()
      return !trail.descending
    },
    get level() {
      return trail.level
    },
    move(dt: number) {
      if (path!.update(dt)) trail.climb()
    },
    cast() {
      path?.cast()
    },
    get path() {
      return path
    },
    reflect: () => !!path?.reflect(),
    exposure: () => (path ? path.exposure() : 1.48),
    dispose() {
      gone = true
      trail.dispose()
      path?.dispose()
    },
  }
}

export type Journey = ReturnType<typeof createJourney>

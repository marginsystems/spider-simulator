import type * as Three from 'three'
import type {Journey} from '../adventure/journey.ts'
import type {Audio} from '../src/audio.ts'
import type {Camera} from '../src/camera.ts'
import type {Wardrobe} from '../src/coats.ts'
import type {Cook} from '../src/cook/index.ts'
import type {Flies} from '../src/flies.ts'
import type {Input} from '../src/input.ts'
import type {Lens} from '../src/lens.ts'
import type {Lifecycle} from '../src/lifecycle.ts'
import type {stand} from '../src/net/fused.ts'
import type {join} from '../src/net/join.ts'
import type {NOTES} from '../src/notes.ts'
import type {Orbit} from '../src/orbit.ts'
import type {Player} from '../src/player.ts'
import type {ReturnLine} from '../src/return-line.ts'
import type {Game} from '../src/round.ts'
import type {Silk} from '../src/silk.ts'
import type {Spider} from '../src/spider.ts'
import type {Sun} from '../src/sun.ts'
import type {Phase, Swatter} from '../src/swatter.ts'
import type {Sway} from '../src/sway.ts'
import type {View} from '../src/view.ts'
import type {World} from '../src/world.ts'
import type {SavedRound} from './arcade.ts'
import type {Object3D, PerspectiveCamera, Scene, Vector2, Vector3} from 'three'

export type DrawCall = 'drawElements' | 'drawArrays' | 'drawElementsInstanced' | 'drawArraysInstanced'
export type DrawCalls = Record<DrawCall, (...numbers: number[]) => void>
export type TrailPoint = [y: number, body: number, z: number, x: number]
type CrossingRun = {
  high: number
  remoteHigh: number
  closest: number
  aligned: boolean
  step: number
  supported: number
  minHP: number
  ground: boolean
}
type StackRun = {
  phase: 'approach' | 'ride' | 'jump'
  ground: boolean
  stable: boolean
  frames: number
  gap: number
  minHP: number
  air: boolean
}
type WalkMetrics = {
  before: number
  frames: number
  step: number
  lens: number
  elapsed: number[]
  issues: number
  hint: number
  seen: string[]
}

type PosedStrike = {
  phase: Phase
  t: number
  gap: number | undefined
  info: Lens['renderer']['info']['render']
}
type StrikeLog = {
  strikes: number
  moved: number
  far: number
  gap: number
  off: number
  frames: number
  bad: number
  phases: Set<Phase>
  blows: number
  late?: number
}

declare global {
  interface Window {
    T: typeof Three
    NOTES: typeof NOTES
    game: Game
    net: ReturnType<typeof join>
    journey: Journey
    world: World
    sight: {covered: boolean; roof: boolean; high: number; at: Vector3; out: number}
    view: View
    orbit: Orbit
    audio: Audio
    strand: ReturnLine
    player: Player
    cam: Camera & {dusk?: number; dawn?: number; grey?: number}
    camera: PerspectiveCamera
    lens: Lens
    scene: Scene
    sun: Sun['sun']
    swatter: Swatter
    flies: Flies
    spider: Spider
    silk: Silk
    wardrobe: Wardrobe
    lifecycle: Lifecycle
    cook: Cook | null
    input: Vector2
    keys: Input['keys']
    double(): ReturnType<typeof stand> | null
    tick(real: number): void
    leap(down: boolean): void
    learn(id: string): void
    caught(at: Vector3, air: boolean, bite: number, healed?: boolean): void
    page(i: number): void
    openNotes(): void
    begin(): void
    disposeAll(): void
    setClock(seconds: number): void
    shot(
      from: readonly [number, number, number],
      to: readonly [number, number, number],
      fov?: number,
      focus?: number,
      exposure?: number,
      aperture?: number,
    ): void
    errs: string[]
    __manual: number

    draws: number
    drawFrames(on: boolean): void
    aa: [width: number, height: number, samples: number]
    saved: SavedRound[]
    shared?: number[]
    friend(state: number[] | null, id?: string, name?: string): void
    syncing(): number
    stalls: [from: number, long: number][]
    gaps: [end: number, long: number, screen: string | undefined][]
    lines: [at: number, text: string | null][]
    built?: [at: number, long: number, count: number, names: string][]
    known?: number
    t0: number
    early: number
    said: string[]
    paint?: boolean
    slow: [gap: string, trail: string | undefined, y: string, z: string, moved: string, programs: number][]
    metrics: WalkMetrics
    originScene: Scene
    originCamera: PerspectiveCamera
    parentSpider: Object3D | null
    z0: number
    netRequests: number
    samples: Set<number | undefined>
    trail: TrailPoint[] | Set<string | undefined>
    unnoticed: number
    fromBelow: Object3D[]
    leftBehind(): string[]
    seen: (string | undefined)[]
    sampler: number
    other: number
    crossing: CrossingRun
    stackRun: StackRun
    clips: Set<AudioBuffer | null>
    loops: Set<AudioBuffer | null>
    spoken: Set<AudioBuffer | null>
    initial: {scene: Scene; camera: PerspectiveCamera; spider: Spider; root: Object3D | null}
    walk(goal: number, n?: number): void
    settle(settings: {muteAudio: boolean}): void
    story: (string | undefined)[]
    flags: number
    sending: ReturnType<typeof setInterval>
    warned: boolean
    sizes: Set<number>
    black: number
    sent: number
    resets: number
    arrive(): void
    pick(key: 'supply' | 'legSupply'): void
    watch: {frames: number; claws: number; least: number; slip: number} | null
    step(frames: number): void
    until(test: () => boolean | null | undefined, most: number): number
    locations: Partial<Record<'sun' | 'shade', [x: number, y: number, z: number]>>
    plate?: {x?: number; bottom: number; free: number}
    asked: ('status' | 'checkout')[]
    answer: {ok: boolean; owned: boolean}
    pictures: [action: 'save' | 'share', full: boolean, magic: number[]][]
    awake: boolean
    chaseFrame: {max: number; line?: Pick<Sway, 'drawn'>}
    own: Swatter
    go(dt: number, at: Vector3, draw?: boolean): void
    still: Vector3
    toss: typeof Math.random
    set(at: readonly [x: number, z: number], yaw: number, phase: Phase, t: number): PosedStrike
    snap(): string
    aimed: readonly [yaw: number, pitch: number]
    before?: number
    log: StrikeLog
  }
}

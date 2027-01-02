import {createLamps} from '../adventure/lamps.ts'
import {createJourney} from '../adventure/journey.ts'
import {ended} from './together.ts'
import {HOME} from './portal.ts'
import './style.css'
import './collection.css'
import './social.css'
import './profile.css'
import './vitality.css'
import './return-line.css'
import {createReturnLine} from './return-line.ts'
import {createProfile} from './profile.ts'
import {createGoals} from './goals.ts'
import {createKeepsakes, petSwatch} from './keepsakes.ts'
import {createNest} from './nest.ts'
import {createTraining} from './training.ts'
import {createSignals} from './signals.ts'
import * as T from 'three'
import {createLens} from './lens.ts'
import {compileView} from './warmup.ts'
import {loadLevel, loadWorld} from './world.ts'
import {clothShape, createTowel} from '../adventure/towel.ts'
import {createStage, createDawn, levelGround} from './stage.ts'
import {createSpider, RIDE} from './spider.ts'
import {createPlayer, START} from './player.ts'
import {edge, hanging, sighted} from './hunt.ts'
import {createSilk} from './silk.ts'
import {createFlies} from './flies.ts'
import {createSwatter} from './swatter.ts'
import {createAudio, keepSound, soundWanted} from './audio.ts'
import {createInput} from './input.ts'
import {
  $,
  swap,
  flow,
  bump,
  roll,
  toast,
  hint as showHint,
  floater,
  createLab,
  createMarks,
  createNerve,
  struckFrom,
  dressTag,
  clearHudTimers,
} from './hud.ts'
import {createLifecycle, disposeScene, releaseRenderer} from './lifecycle.ts'
import {createArc, createCrumbs, createDust, createTufts} from './effects.ts'
import {alike, gear, screen as hairScreen, turn} from './hair.ts'
import {measure} from './size.ts'
import {blockers, field} from './light.ts'
import {createSun} from './sun.ts'
import {createView, dip} from './view.ts'
import {createCamera} from './camera.ts'
import {createRemains} from './crushed.ts'
import {createRoom} from './room.ts'
import {ASKED, createCatchUp, wakeGraphics} from './graphics.ts'
import {createMirror, mirror} from './mirror.ts'
import {NOTES, found, find, told} from './notes.ts'
import {coat, createWardrobe} from './coats.ts'
import {createCollection} from './collection.ts'
import {createTubes, glance, story} from './show.ts'
import {PRINT} from './photo.ts'
import {createOrbit} from './orbit.ts'
import {blank, take, run, fade, hunted, held, spotted, ROUND, DODGE} from './round.ts'
import {look, places, BLIND, BLOWS} from './search.ts'
import {createWait} from './wait.ts'
import {createTogether, SOFT} from './together.ts'
import {LOOK, PHONE, files} from './phone.ts'
import {createTape, keep} from './net/tape.ts'
import {tellVisit} from './visit.ts'
import {software} from './pace.ts'
import {createBreaks} from './breaks.ts'
import {LIGHT_MENU, PORTAL, createPortal} from './portal.ts'
import {REMIX} from './remix.config.ts'
import type {Journey} from '../adventure/journey.ts'
import type {Towel} from '../adventure/towel.ts'
import type {SoundArgs, SoundName} from './audio.ts'
import type {Breaks} from './breaks.ts'
import type {Camera} from './camera.ts'
import type {Wardrobe} from './coats.ts'
import type {Collection} from './collection.ts'
import type {Cook} from './cook/index.ts'
import type {Remains} from './crushed.ts'
import type {Arc, Crumbs, Dust, Tufts} from './effects.ts'
import type {Flies, Fly} from './flies.ts'
import type {Tally} from './hud.ts'
import type {Prey, Side} from './hunt.ts'
import type {Deed} from './journal.ts'
import type {Keepsakes} from './keepsakes.ts'
import type {Lens} from './lens.ts'
import type {DrawnLine} from './line-art.ts'
import type {Mirror} from './mirror.ts'
import type {Nest} from './nest.ts'
import type {Double} from './net/fused.ts'
import type {Net} from './net/join.ts'
import type {Catch, Tape} from './net/tape.ts'
import type {Note} from './notes.ts'
import type {Player, PlayerEvents} from './player.ts'
import type {Profile} from './profile.ts'
import type {ReturnLine} from './return-line.ts'
import type {Room} from './room.ts'
import type {Ending, Game, Screen} from './round.ts'
import type {Tubes} from './show.ts'
import type {Silk} from './silk.ts'
import type {Sky} from './sky.ts'
import type {Spider} from './spider.ts'
import type {Dawn} from './stage.ts'
import type {Blow, Swatter, SwatterEvents} from './swatter.ts'
import type {Together} from './together.ts'
import type {Training} from './training.ts'
import type {View} from './view.ts'
import type {Drawable} from './warmup.ts'
import type {Looks, World} from './world.ts'

type Kitchen = World & Looks
type Hang = Awaited<ReturnType<Towel['fetch']>>
type Timer = ReturnType<typeof setTimeout> | 0
type Bite = Omit<Catch, 'points'> | null
type Hunt = {near: Prey | null; nearest: number}
type Line = [name: string, value: string | number]
type Ordered = {resolve(sheet: HTMLCanvasElement): void; reject(why: unknown): void}
type Dashed = {strokeDashoffset: string | number}
type Solid = T.Object3D & {isMesh?: boolean; isLine?: boolean; isPoints?: boolean}
interface Parts {
  flies: Flies
  remains: Remains
  silk: Silk
  swatter: Swatter
  crumbs: Crumbs
  tufts: Tufts
  arc: Arc
}
interface Best {
  v?: number
  get(): number
  set(v: number): void
}
interface Lessons {
  v?: boolean
  done(): boolean | undefined
  pass(): void
}

const V = T.Vector3,
  {clamp, smoothstep, damp} = T.MathUtils,
  {texts} = REMIX
const query = new URLSearchParams(location.search),
  TEST = import.meta.env.DEV && query.has('test'),
  coarse = matchMedia('(pointer:coarse)').matches
if (TEST) {
  window.errs = []
  for (const k of ['error', 'warn'] as const) {
    const f = console[k]
    console[k] = (...a: unknown[]) => {
      errs.push(a.map(String).join(' ').slice(0, 1500))
      f(...a)
    }
  }
}
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(58, 1, 0.0035, 14)
const audio = createAudio(!TEST && soundWanted()),
  orbit = createOrbit(),
  cam: Camera & {dusk?: number; dawn?: number; grey?: number} = createCamera(camera, orbit)
const daylight = createSun(),
  {sun, close} = daylight,
  lamps = REMIX.openKitchen ? createLamps() : null,
  lights = [...daylight.lights, ...(lamps?.all ?? [])],
  wait = createWait()
let journey: Journey | undefined,
  eyesight: Mirror | null,
  lens!: Lens,
  world!: Kitchen,
  sky: Sky | null,
  coming: ReturnType<typeof loadWorld> | undefined,
  ground: ReturnType<typeof levelGround> | null,
  spider!: Spider,
  wardrobe!: Wardrobe,
  player!: Player,
  silk!: Silk,
  flies!: Flies,
  swatter!: Swatter,
  view!: View,
  remains!: Remains,
  dust!: Dust,
  crumbs!: Crumbs,
  tufts!: Tufts,
  arc!: Arc,
  tape!: Tape,
  double: Double | null | undefined = null,
  cook: Cook | null = null,
  net: Net | null = null

const best = (key: string): Best => ({
    get() {
      try {
        return Number(localStorage.getItem(key)) || 0
      } catch {
        return this.v || 0
      }
    },
    set(v) {
      this.v = v
      try {
        localStorage.setItem(key, v)
      } catch {}
    },
  }),
  store = best('spider-best'),
  life = best('spider-life')

const game = {screen: 'loading', note: 0, nest: new V(), ...blank()} as Game
const collection: Collection = createCollection({
  game,
  screen: shown,
  pause,
  notes: found(),
  best: Math.max(store.get(), life.get()),
  spare: () => coarse && skills.novice,
  busy: () => coarse && (player?.charging || !!game.over || !!$('#toast.bad.on')),
  equipped: () => milestone('equipped'),
  offerName: () => {
    profile.toggle()
    if (game.screen === 'spider') keepsakes.open()
  },
})
const trials = collection.book
const training: Training = createTraining({game, pause, catches: trials.catches, audio}),
  {skills} = training
let ordered: Ordered | null = null
const profile: Profile = createProfile({
  game,
  screen: shown,
  pause,
  coats: collection.toggle,
  skills,
  trials,
  onOwnership: owned => net?.wire.refreshSupporter(owned),
  take: () =>
    new Promise((resolve, reject) => {
      ordered = {resolve, reject}
    }),
  sound: () => audio.play('shutter'),
  chime: () => audio.play('star'),
  turn: () => morning(),
})
const keepsakes: Keepsakes = createKeepsakes({game, onEvent: milestone, openNest}),
  {pet} = keepsakes
const nest: Nest = createNest({
  name: () => pet.name,
  portrait: () => petSwatch(game.coat, pet.mark, true),
  onEvent: milestone,
  visit: openNest,
  edit: keepsakes.open,
  chime: () => audio.play('star'),
})
function milestone(kind: string, treasure?: string) {
  pet.remember(kind)
  visit.event(kind)
  if (kind === 'mission') {
    profile.announce(treasure + ' · for your nest', () => audio.play('star'))
    $('#mySpider').classList.add('new')
  }
  if (game.screen === 'spider') keepsakes.draw()
}
function openNest() {
  const playing = game.screen === 'play'
  if (playing) pause()
  if (!['menu', 'over', 'spider', 'pause'].includes(game.screen) || document.querySelector('dialog[open]')) return
  nest.open(
    playing
      ? () => {
          if (game.screen === 'pause') begin()
        }
      : null,
  )
}
function record(kind: Deed, live?: boolean) {
  profile.record(kind, live)
  if (kind === 'air') pet.remember('fly')
  pet.remember(kind)
  void nest.record(kind)
}
function onWeb(kind: string) {
  milestone(kind)
  void nest.record(kind)
}
function home() {
  nest.refresh()
  game.nickname = pet.name
}
$('#mySpider').title = 'My spider (J) · Silk nest (N)'
$('#naming').addEventListener('close', morning)
const goals = createGoals({
  skills,
  trials,
  profile,
  name: n => coat(n).name,
  open: {
    level: training.toggle,
    coat: collection.toggle,
    daily: () => profile.toggle('today'),
    day: () => profile.toggle('week'),
  },
})
const aims = () => {
  if (game.screen === 'pause') swap($('#story'), goals.draw())
}
let originalStory: string | undefined
function morning() {
  home()
  if (game.screen === 'pause') flow($('#menu'), aims)
  else if (['loading', 'menu'].includes(game.screen) && !soft) {
    originalStory ??= $('#story').textContent
    const message = pet.name
      ? 'Welcome back, ' + pet.name + '! ' + (goals.greeting || nest.line)
      : goals.greeting || originalStory
    if (message) flow($('#menu'), () => swap($('#story'), message))
  }
}
function shown(name: Screen) {
  setScreen(name)
  aims()
  if (name === 'spider') keepsakes.draw()
  if (name === 'menu') morning()
  else if (name !== 'play') home()
}
$('#training').addEventListener('close', aims)
const signals = createSignals(game, () => !!net, audio)
const watch = new T.Vector2(),
  watchTo = new T.Vector2(),
  gaze = new T.Vector2(),
  gazeTo = new T.Vector2(),
  movers = Array.from({length: 8}, () => new T.Vector3())
const input = new T.Vector2()
let clock = 0,
  wasStep = 0,
  strand!: ReturnLine,
  tied = false
const strands: DrawnLine[] = []
const tmp = new V(),
  tmp2 = new V(),
  at = new V()

const portal = createPortal(window, yes => {
  audio.hush(yes)
  soundButton()
})
function setScreen(name: Screen) {
  portal(name)
  if (name !== game.screen && game.screen !== 'loading') {
    orbit.home()
    cam.settle = cam.side = 0
  }
  game.screen = name
  document.body.dataset.screen = name
  if (['menu', 'pause', 'over'].includes(name)) $('#menu').dataset.at = name
  $('#hud').inert = name !== 'play'
  $('#menu').inert = $('#maker').inert = ['play', 'notes', 'coats', 'spider'].includes(name)
  $('#notes').inert = name !== 'notes'
  $('#closet').inert = name !== 'coats'
  $('#journal').inert = name !== 'spider'
}
function begin() {
  if (wait.failed) {
    location.reload()
    return
  }
  if (!flies || game.screen === 'play') return
  if (ended(net)) {
    if (net!.status === 'none') location.assign(HOME)
    else location.reload()
    return
  }
  if (able && net?.status !== 'online') {
    together.draw()
    return
  }
  if (game.screen === 'pause') {
    setScreen('play')
    hands.lock()
    return
  }
  fresh()
  setScreen('play')
  hands.lock()
  audio.play('go')
}
function shelve(swatted?: boolean) {
  if (game.kept) return
  game.kept = true
  void keep(window.OWA?.ghosts, tape.end(swatted))
}
const leaving = () => {
  if (tape?.enough && !game.over) shelve()
}
function fresh() {
  leaving()
  strand.clear()
  tied = false
  player.reset()
  const first = flies.reset(null, {
      from: START.at,
      look: START.look,
      shy: lessons.done() ? REMIX.flies.shy : REMIX.flies.shyFirst,
    }),
    ahead = first ? first.pos.clone().sub(START.at) : START.look
  swatter.reset()
  silk.clear()
  spider.root.position.copy(player.pos)
  spider.root.quaternion.copy(player.orientation)
  spider.whole()
  spider.plant(player.surface)
  Object.assign(game, blank(), {had: found().size, kept: false, beat: life.get()})
  view.reset()
  cam.hold = cam.drift = cam.swing = 0
  game.led = false
  game.nest.copy(player.pos)
  cam.yaw = Math.atan2(-ahead.x, -ahead.z)
  cam.pitch = 0.2
  swap($('#points'), '0')
  comboEl.classList.remove('on')
  comboLeft = ''
  clockEl.classList.remove('late')
  ringOffset = -1
  document.body.classList.toggle('world', !!net)
  tape.start()
  hint('')
  game.lesson = lessons.done() ? 0 : 1e-6
  game.stage = readAt = 0
}
function restart() {
  if (game.screen !== 'pause' || net) return
  setScreen('menu')
  begin()
}
const lessons: Lessons = {
  done() {
    try {
      return this.v || localStorage.getItem('spider-taught') === '1'
    } catch {
      return this.v
    }
  },
  pass() {
    this.v = true
    try {
      localStorage.setItem('spider-taught', '1')
    } catch {}
  },
}
function coach(real: number, nearest: number) {
  if (!game.lesson || game.over) return
  game.lesson += real
  if (game.caught) {
    game.lesson = 0
    lessons.pass()
    hint(
      coarse
        ? 'One down! Follow the arrow'
        : net
          ? 'Got it! Now mind the swatter'
          : 'Got it! More, before the alarm rings',
      4200,
    )
    return
  }
  if (player.charging) game.stage = 3
  else if (player.mode === 'ground') {
    const ready = nearest <= (game.stage === 2 ? 0.1 : 0.09) && sighted(flies.flies, player, cam.yaw, world.bvh)
    game.stage = game.walked < 0.05 ? 0 : ready ? 2 : 1
  } else return
  game.scared = Math.max(0, (game.scared || 0) - real)
  if (game.scared && game.stage < 3 && game.stage)
    hint(coarse ? 'It heard you. Push gently' : 'It heard you run. Hold Shift to creep', 0)
  else
    hint(
      [
        coarse ? 'Left thumb crawls, right thumb looks' : 'WASD to crawl, mouse to look',
        'Approach a fly slowly',
        coarse ? 'Close enough. Hold Pounce to crouch' : 'Close enough. Hold Space to crouch',
        player.prey ? 'Locked on. Let go!' : coarse ? 'Drag Pounce to aim' : 'Turn until it locks on ' + texts.prey[0],
      ][game.stage],
      0,
    )
}
function onward(real: number, guide: Fly | null | undefined) {
  if (game.caught !== 1 || !skills.novice || game.over || game.next < 0) return
  if ((game.next += real) > 4.6 && guide?.alive && guide.trip >= 1 && player.mode === 'ground' && !player.charging) {
    game.next = -1
    hint('Follow the arrow to the next one', 3600)
  }
}
function below(real: number) {
  if (!hanging(player) || !skills.novice || game.over) {
    game.under = 0
    return
  }
  const was = game.under
  game.under += real
  if (was < 1.6 && game.under >= 1.6) hint(`The ${texts.prey[1]} are on top. Crawl over the edge`, 4500)
}
function lead(real: number, {near, nearest}: Hunt) {
  if (cam.free || game.walked > 0.02) game.led = true
  const off =
    net && game.lesson && !game.led && (near?.trip as number) >= 1 && nearest < 0.25
      ? wrap(Math.atan2(player.pos.x - near!.pos.x, player.pos.z - near!.pos.z) - cam.yaw)
      : 0
  cam.swing = damp(cam.swing || 0, clamp(off * 1.6, -0.9, 0.9), 3, real)
  cam.yaw += cam.swing * real
}
function pause(cause?: 'auto' | MouseEvent) {
  if (game.screen !== 'play' || game.over) return
  menu('pause', 'Holding', 'still', goals.line, 'Keep going')
  home()
  visit.event(cause === 'auto' ? 'auto' : 'manual')
}
function menu(kind: Screen, a: string, b: string, text: string, label: string, results?: Line[]) {
  setScreen(kind)
  hands.clear()
  game.look = 0
  count()
  player?.calm()
  document.exitPointerLock?.()
  $('#menu').classList.add('round')
  flow($('#menu'), () => {
    goals.show(kind === 'pause')
    if (kind === 'pause') goals.draw()
    swap($('#titleA'), a)
    swap($('#titleB'), b)
    swap($('#story'), text)
    swap($('#label'), label)
    $('#again').hidden = kind !== 'pause' || !!net
    together.draw()
    const r = $('#results')
    r.classList.toggle('show', !!results)
    if (results)
      r.innerHTML = results.map(([k, v], i) => `<div style="--i:${i}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')
  })
}
function finish(reason: Ending, by = '') {
  if (game.over || journey?.descending || journey?.active) return
  strand.clear()
  net?.died()
  game.over = 1e-6
  game.reason = reason
  shelve(reason === 'swat')
  hint('')
  player.calm()
  if (net && game.walked) {
    const best = game.score > game.beat,
      points = game.score.toLocaleString('en')
    toast(
      reason === 'fight'
        ? best
          ? `Beaten. Best life: ${points}`
          : `${by} beat you`
        : !game.score
          ? 'Swatted'
          : best
            ? `Swatted. Your best life: ${points}`
            : `Swatted with ${points}`,
      true,
      2400,
    )
  }
}
const report = (checkpoint?: boolean) => {
  if (game.score && !net) window.OWA?.score?.(game.score, checkpoint ? {unit: 'pts', checkpoint} : {unit: 'pts'})
}
function results() {
  report()
  net?.out()
  const top = !net && game.score > store.get()
  if (top) store.set(game.score)
  const swat = game.reason === 'swat'
  menu(
    'over',
    ...((swat
      ? texts.swatted
      : game.reason === 'fight'
        ? ['Beaten', 'fairly', 'Three pounces were too many. Keep moving, and be the one who leaps first.']
        : texts.morning) as [title: string, still: string, story: string]),
    'Go again',
    [
      [top ? 'New best' : 'Score', game.score.toLocaleString('en')],
      ...((top || !store.get() ? [] : [['Best', store.get().toLocaleString('en')]]) as Line[]),
      [texts.prey[1][0].toUpperCase() + texts.prey[1].slice(1), game.caught],
      ...((found().size > game.had ? [['New facts', found().size - game.had]] : []) as Line[]),
      ['Longest', (game.longest * 100).toFixed(1) + ' cm'],
    ],
  )
  if (game.fresh) {
    game.note = NOTES.indexOf(game.fresh)
    bump($('#have'))
  }
}
const treasure = () => {
  if (net && game.score > life.get()) life.set(game.score)
}
function earn(points: number, p?: T.Vector3 | null) {
  if (game.over) return
  game.score += points
  treasure()
  trials.score(game.score)
  $('#points').textContent = game.score.toLocaleString('en')
  bump($('#points'))
  if (p) floater(p, '+' + points, camera)
}
function caught(p: T.Vector3, air: boolean, bite: Bite, healed = false) {
  const far = Math.hypot(p.x - player.launch.x, p.z - player.launch.z),
    {points, record: longest} = take(game, air, far)
  tape.caught(bite, points)
  treasure()
  trials.catch(game, air)
  record(air ? 'air' : 'fly')
  if (net && trials.catches === 3) profile.announce('Find Pip · Crawl down the towel')
  $('#points').textContent = game.score.toLocaleString('en')
  bump($('#points'))
  comboEl.textContent = '×' + game.combo
  comboLeft = '1'
  comboEl.style.setProperty('--left', 1)
  comboEl.classList.add('on')
  bump(comboEl)
  floater(p, '+' + points, camera, healed)
  audio.play('snap', game.combo)
  if (healed) audio.play('heal')
  if (air) learn('ruler')
  if (longest) toast(`Longest yet: ${(far * 100).toFixed(1)} cm`)
  else if (game.combo === 5) toast('Feast')
  if (game.caught === 8) learn('many')
}

let soft = false
const visit = tellVisit({
  win: window,
  version: __VERSION__,
  known: lessons.done(),
  state: () => ({
    game,
    player,
    net,
    skills,
    dialog: training.open,
    failed: wait.failed,
    sharp: lens?.quality(),
    soft,
    day: profile.played + Number(!profile.today),
  }),
})

const count = () => {
  $('#have').textContent = found().size + '/' + NOTES.length
}
const cards: Note[] = []
let up: Note | null = null,
  cardTimer: Timer = 0,
  readAt = 0
const tips = $('#tips') as HTMLButtonElement
game.tips = true
try {
  game.tips = localStorage.getItem('spider-tips') !== 'off'
} catch {}
function showPreference() {
  tips.setAttribute('aria-pressed', game.tips)
  document.body.classList.toggle('quiet', !game.tips)
}
showPreference()
tips.onclick = () => {
  game.tips = !game.tips
  showPreference()
  if (!game.tips) {
    hint('')
    shut()
    clearTimeout(cardTimer)
    cardTimer = cards.length = 0
    lab(0, player, false)
  }
  try {
    localStorage.setItem('spider-tips', game.tips ? 'on' : 'off')
  } catch {}
}
function hint(text: string, ms?: number) {
  if (game.tips || !text) showHint(text, ms)
}
const PAUSE = 12000
const quiet = () =>
  performance.now() > readAt && !player.charging && player.mode === 'ground' && swatter.phase === 'away' && !game.over
const reading = () => game.lesson && game.walked < 0.05 && !game.longest && !game.over
function learn(id: string) {
  const n = !reading() && find(id)
  if (!n) return
  count()
  trials.find(found())
  if (coarse && skills.novice) return
  if (!game.tips || journey?.active || journey?.descending) return
  game.fresh = n
  cards.push(n)
  if (!cardTimer) nextCard()
}
function nextCard() {
  cardTimer = 0
  if (up) return
  if (game.screen !== 'play' && game.screen !== 'pause') cards.length = 0
  if (cards.length > 2) cards.splice(0, cards.length - 2)
  if (
    cards.length &&
    (game.screen !== 'play' ||
      !quiet() ||
      (innerWidth < innerHeight && ($('#toast').classList.contains('on') || $('#hint').classList.contains('on'))))
  ) {
    cardTimer = setTimeout(nextCard, 300)
    return
  }
  const n = (up = cards.shift() || null)
  if (!n) return
  $('#cardFigure').textContent = n.figure
  $('#cardTitle').textContent = n.title
  $('#cardText').textContent = n.text
  game.calm = 0
  $('#card').classList.add('on')
  audio.play('note')
  const text = $<Parameters<typeof roll>[0]>('#cardText'),
    bare = getComputedStyle(text).display === 'none'
  let time = bare ? 6 : n.text.length / 15 + 4
  roll(text, false)
  const read = () => {
    if (up !== n) return
    if (time <= 0) {
      if (bare || text.rolled) return shut()
      roll(text, true)
      time = 5
    }
    if (game.screen === 'play') time -= 0.5
    setTimeout(read, 500)
  }
  if (coarse) read()
}
function shut() {
  if (!up) return
  up = null
  game.calm = 0
  readAt = performance.now() + PAUSE
  $('#card').classList.remove('on')
  $('#shut').blur()
  clearTimeout(cardTimer)
  cardTimer = setTimeout(nextCard, 450)
}
const again = new Set<string>()
function chat(dt: number, nearest: number) {
  if (
    game.lesson ||
    up ||
    cardTimer ||
    swatter.phase !== 'away' ||
    player.mode !== 'ground' ||
    player.charging ||
    nearest < 0.07 ||
    game.time < 12
  )
    return
  if ((game.calm += dt) < (game.told ? 22 : 9)) return
  const fresh = NOTES.filter(n => n.quiet && !found().has(n.id))
  game.calm = 0
  if (fresh.length) {
    game.told++
    learn(fresh[Math.floor(Math.random() * fresh.length)].id)
    return
  }
  if (game.told || !game.tips) return
  const old = NOTES.filter(n => found().has(n.id) && !again.has(n.id))
  if (!old.length) {
    again.clear()
    return
  }
  const n = old[Math.floor(Math.random() * old.length)]
  game.told++
  again.add(n.id)
  cards.push(n)
  nextCard()
}
function openNotes() {
  if (game.screen === 'play' || game.screen === 'loading') return
  game.from = game.screen
  setScreen('notes')
  page(up ? NOTES.indexOf(up) : game.note)
  shut()
}
function closeNotes() {
  if (game.screen === 'notes') setScreen(game.from === 'pause' ? 'pause' : game.from || 'menu')
}
function page(i: number) {
  orbit.home()
  cam.settle = cam.side = 0
  game.note = i = (i + NOTES.length) % NOTES.length
  const n = NOTES[i],
    open = found().has(n.id)
  flow($('#notes'), () => {
    swap($('#page'), `Field note ${i + 1} of ${NOTES.length}`)
    swap($('#figure'), open ? n.figure : '')
    swap($('#fact'), open ? n.title : 'Still to find')
    swap($('#words'), open ? told(n) : n.how)
    swap($('#source'), open ? n.source : '')
    $('#notes').classList.toggle('locked', !open)
  })
  ;[...$('#marks').children].forEach((b, k) => {
    b.classList.toggle('now', k === i)
    b.classList.toggle('have', found().has(NOTES[k].id))
    b.setAttribute('aria-selected', k === i)
  })
}
NOTES.forEach((n, i) => {
  const b = document.createElement('button')
  b.setAttribute('role', 'tab')
  b.setAttribute('aria-label', 'Note ' + (i + 1))
  b.append(document.createElement('i'))
  b.onclick = () => page(i)
  $('#marks').append(b)
})
$('#open').onclick = openNotes
$('#shut').onclick = shut
$('#again').onclick = restart
$('#back').onclick = closeNotes
$('#prev').onclick = () => page(game.note - 1)
$('#next').onclick = () => page(game.note + 1)
count()
document.body.classList.toggle('arcade', !!window.OWA)
const able = REMIX.openKitchen
async function enter(room: string) {
  if (net) return
  const {join} = await import('./net/join.ts')
  if (net || lifecycle.disposed) return
  net = join({
    room,
    skills,
    spider,
    dev: import.meta.env.DEV,
    game,
    scene,
    camera,
    bvh: world.bvh,
    player,
    flies,
    swatter,
    caught,
    beaten: name => finish('fight', name),
    earn,
    record,
    onWeb,
    onBeat: trials.win,
    tufts,
    struckFrom,
    dressTag,
    toast,
    hint,
    audio,
    exposed: at => exposed(at),
    sight,
    lostYou,
    coarse,
    tape,
    shelf: window.OWA?.ghosts,
  })
  ;({flies, swatter} = net)
}
const together = createTogether({able, screen: () => game.screen, net: () => net, change: enter})
morning()
if (!PORTAL && window.OWA?.open)
  $('#maker').onclick = e => {
    e.preventDefault()
    OWA.open!(($('#maker') as HTMLAnchorElement).href)
  }
else if (window.OWA) $('#maker').removeAttribute('href')

function leap(down: boolean) {
  if (down && journey?.path?.crossing) return
  leapEl.classList.toggle('down', down)
  if (
    game.screen !== 'play' ||
    game.over ||
    (able && net?.status !== 'online') ||
    (journey?.descending && !(down && journey.leap()))
  )
    return
  if (down) {
    player.press()
    if (!game.lesson) hint('')
  } else player.release()
}
const onResize = () => {
  game.still = 0
}
addEventListener('resize', onResize)
function sound() {
  if (!audio.hushed) keepSound(audio.toggle())
  soundButton()
}
function soundButton() {
  const {on} = audio,
    b = $('#sound')
  b.setAttribute('aria-pressed', on)
  b.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on')
}
const hands = createInput({
  screen: () =>
    nest.isOpen || keepsakes.editing
      ? 'home'
      : training.open
        ? 'skills'
        : (together as Together & {openDialog?: boolean}).openDialog
          ? 'rooms'
          : profile.photo.open
            ? 'photo'
            : game.screen,
  orbit,
  coarse,
  free: TEST,
  on: {
    nest: openNest,
    wear: collection.useReward,
    coats: collection.toggle,
    browse: collection.browse,
    skills: training.toggle,
    journal: profile.toggle,
    signal: signals.send,
    weave(down) {
      if (journey?.active) {
        if (down && game.screen === 'play') journey.cast()
        return
      }
      if (!down) strand?.release()
      else if (net && !game.over && game.screen === 'play') strand.press()
    },
    begin,
    restart,
    pause,
    sound,
    leap,
    shut,
    look: cam.turn,
    close: closeNotes,
    leaf: by => page(game.note + by),
    eyes: v => {
      game.look = v
    },
    cancelLeap() {
      leapEl.classList.remove('down')
      player?.calm()
    },
    point(x, y) {
      watchTo.set(x, y)
      game.watched = clock
    },
  },
})
$('#sound').onclick = sound
soundButton()
for (const press of ['pointerup', 'click', 'keydown'])
  addEventListener(
    press,
    e => {
      const onSwitch =
        e instanceof KeyboardEvent ? e.code === 'KeyM' : e.target instanceof Element && e.target.closest('#sound')
      if (!onSwitch && game.screen !== 'loading') audio.wake()
    },
    true,
  )
$('#pause').onclick = pause
$('#play').onclick = begin

function slacken() {
  const b = player.closest(tmp.copy(player.pos).addScaledVector(player.forward, -0.0125), new V())
  b.addScaledVector(player.up, 0.0004)
  let room = 0.003
  for (const t of [0.25, 0.5, 0.75])
    room = Math.min(room, player.closest(tmp.lerpVectors(player.tie, b, t), tmp2).distanceTo(tmp) * 0.6 - 0.0002)
  silk.leave(player.tie, b, Math.max(0, room), 3)
}
const events: PlayerEvents = {
  flight: (before, pos) => {
    if (!journey?.active) net?.flight(before, pos)
  },
  woven(path) {
    tied = !game.over && !!net && strand.woven(path)
  },
  caught: speed => {
    audio.play('caught', clamp(speed / 1.4, 0, 1))
    tied = true
    if (player.tie.distanceTo(player.riding!.grip) > 0.01 && !player.tether)
      silk.leave(player.tie, player.riding!.grip, 0, 1.2)
  },
  jump: () => {
    if (journey?.active) {
      net!.streetJump()
      audio.play('jump')
      return
    }
    strand.launched()
    tied = false
    audio.play('jump')
    if (player.riding) audio.play('twang', player.charge)
    game.idle = 0
    game.wave = 0
    game.film = filmed = game.prey?.foe ? DUEL : FILM
  },
  land: (fell, leapt) => {
    audio.play('land', clamp(fell, 0.2, 1))
    const d = Math.hypot(player.pos.x - player.launch.x, player.pos.z - player.launch.z)
    if (!leapt || journey?.active) return
    if (game.screen === 'play' && !game.over && player.launch.distanceTo(player.pos) > 0.008) {
      game.longest = Math.max(game.longest, d)
      trials.land(d)
      if (d >= 0.06) record('long')
      learn('pump')
      if (player.launch.y - player.pos.y > 0.035) learn('brake')
      if (d > 0.05) learn('push')
    }
    if (!tied) slacken()
    tied = false
  },
  back: slacken,
  rescue: () => {
    toast('Saved by the dragline')
    if (found().has('line') && ++game.falls) learn('hang')
    learn('line')
    audio.play('thwip')
    game.combo = 0
    comboLeft = ''
    comboEl.classList.remove('on')
  },
}
const FILM = 1 / REMIX.spider.slowMotion,
  DUEL = Math.max(FILM, 0.5),
  lab = createLab(() => Math.round(1 / filmed))
let filmed = FILM
const swat = {
  lock: () => audio.play('lock'),
  swing: () => audio.play('swing'),
  hit({hit, saved, close}: Partial<Blow>, p: T.Vector3, floor: number) {
    const d = p.distanceTo(player.pos),
      roofed = sight.roof && Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < 0.06
    audio.play(roofed ? 'thud' : 'slam')
    crumbs.burst(p, floor)
    if (roofed) crumbs.fall(player.pos, sight.high)
    game.shake = Math.max(game.shake, clamp(1.15 - d * 1.6, 0.25, 1))
    if (hit && !game.over && net?.absorb()) {
      toast('Shell broke · Swat blocked', true, 1900)
      audio.play('shield')
      return
    }
    if (hit && !game.over) {
      if (journey?.level) journey.leap()
      finish('swat')
      learn(found().has('curl') ? 'blue' : 'curl')
      player.squash = 1
      player.pin()
      spider.root.position.copy(player.pos)
      spider.root.quaternion.copy(player.orientation)
      spider.root.updateMatrixWorld(true)
      remains.leave(spider.root.matrixWorld, player.closest, -RIDE)
      audio.play('squash')
    } else if (swatter.blind && sight.covered && !game.over) {
      if (Math.hypot(p.x - player.pos.x, p.z - player.pos.z) > 0.35) return
      const points = held(game)
      learn('nest')
      if (points === null) return
      if (!points) {
        toast('They gave up')
        return
      }
      treasure()
      trials.score(game.score)
      $('#points').textContent = game.score.toLocaleString('en')
      bump($('#points'))
      toast('Kept your nerve +' + points, false, 1900)
    } else if ((saved || (sight.covered && d < 0.2)) && !game.over) {
      toast('Under cover')
      learn('nest')
    } else if (close && !game.over) {
      game.score += DODGE
      treasure()
      trials.dodge(game.score)
      void nest.record('dodge')
      pet.remember('dodge')
      $('#points').textContent = game.score.toLocaleString('en')
      bump($('#points'))
      toast('Close one +' + DODGE)
      learn('hear')
    }
  },
}
const swatOnCloth: SwatterEvents = {...swat, hit: (blow, ...at) => swat.hit(journey!.level ? blow : {}, ...at)}
function control(dt: number) {
  hands.way(input)
  if (game.over || game.screen !== 'play') input.set(0, 0)
  if (input.length() < 0.1) {
    cam.hold = view.turn.x
    cam.held.set(0, 0)
  } else if (cam.held.lengthSq() < 0.01 || Math.abs(cam.held.angleTo(input)) > 0.5) {
    cam.hold = view.turn.x
    cam.held.copy(input)
  } else cam.hold += clamp(wrap(view.turn.x - cam.hold), -0.35 * dt, 0.35 * dt)
  if (player.mode === 'ground') player.plan(input, cam.heading(), player.charging ? target() : null)
  else if (player.mode === 'silk' && player.charging) player.plan(still, cam.yaw, target(), cam.pitch)
}
function rules(dt: number, real: number) {
  watched(dt)
  if (game.over) {
    const done = fade(game, real, dt),
      again = net && game.walked
    player.squash = game.reason === 'swat' ? 1 : 0
    if (again) cam.dusk = smoothstep(game.over, 2.6, 3.15)
    if (done && again) {
      fresh()
      cam.dusk = cam.dawn = 0
      cam.set = false
      if (pet.name || trials.catches)
        hint((pet.name || 'Your spider') + ' kept level ' + skills.level + ' and your nest', 3200)
    } else if (done && game.screen === 'play') results()
    return
  }
  if (net && !tape.on) shelve()
  const {lapsed, ticked, shown, late, out} = run(game, dt)
  if (lapsed) {
    comboLeft = ''
    comboEl.classList.remove('on')
  }
  if (game.combo) {
    const left = (game.comboTime / REMIX.round.comboSeconds).toFixed(2)
    if (left !== comboLeft) {
      comboLeft = left
      comboEl.style.setProperty('--left', left)
    }
  }
  if (ticked) {
    timeEl.textContent = shown
    if (late) audio.play('tick')
    clockEl.classList.toggle('late', late)
  }
  if (!net) {
    const offset = 1 - Math.max(0, game.time / ROUND)
    if (offset !== ringOffset) {
      ringOffset = offset
      ;(ringEl.style as Dashed).strokeDashoffset = offset
    }
  }
  if (out) {
    learn('sleep')
    finish('time')
    audio.play('alarm')
    toast('Alarm!', true, 1700)
    return
  }
  if (player.mode === 'ground') {
    const inverted = player.up.y < -0.6 && player.vel.length() > 0.03
    game.walked += player.vel.length() * dt
    trials.climb(player.up.y > 0.6 ? player.pos.y : 0, inverted)
    if (inverted) learn('grip')
  }
  if (player.mode === 'ground' && player.up.y > 0.6 && player.pos.y > 0.1) learn('high')
  if (game.elapsed > 40 && !game.sent) {
    game.sent = true
    report(true)
  }
  if (game.look && (game.seen += real) > 1.2) learn('window')
  const {search} = game,
    free = swatter.phase === 'away' || (swatter.phase === 'leave' && swatter.t > 0.3)
  const next =
    !net &&
    look(
      search,
      dt,
      sight.covered && !game.lesson && game.elapsed > REMIX.swatter.firstSeconds,
      free && (search.left.length || game.attack <= 0),
      () => places(player.pos.toArray(), sight.at.toArray()),
    )
  if (search.seen) spotted(game, player.pos)
  if (next) {
    game.attack = REMIX.swatter.rest[1]
    swatter.start(at.set(next.x, 0, next.z), BLIND, {yaw: next.yaw, blind: true})
    lostYou(search.left.length === BLOWS - 1)
  }
  const pace = hunted(
    game,
    dt,
    player.pos,
    () =>
      swatter.phase === 'away' &&
      player.mode === 'ground' &&
      player.up.y > 0.5 &&
      Math.abs(player.pos.x) < 0.86 &&
      Math.abs(player.pos.z) < 0.48 &&
      exposed(),
  )
  if (pace) {
    swatter.start(player.pos, pace)
    audio.play('warn')
    toast('Move!', true, 900)
  }
}
function target() {
  const best = sighted(flies.flies, player, cam.yaw, world.bvh, dip(cam.pitch, cam.first || 0), net?.foes)
  game.prey = best || (player.leaping ? game.prey : null)
  return best && at.copy(best.pos)
}
const above = (at: T.Vector3) => {
  ray.origin.copy(at)
  ray.direction.set(0, 1, 0)
  return world.bvh.raycastFirst(ray, T.DoubleSide, 0, 0.3)?.distance ?? Infinity
}
const exposed = (at = player.pos) => above(at) === Infinity
const sight = {covered: false, roof: false, high: 0, at: new V(), out: 0}
function watched(dt: number) {
  const {pos, mode, up} = player,
    near =
      game.screen === 'play' &&
      !game.over &&
      !journey?.active &&
      !journey?.descending &&
      pos.y > -0.005 &&
      Math.abs(pos.x) < 0.86 &&
      Math.abs(pos.z) < 0.48,
    high = near ? above(pos) : Infinity
  sight.roof = high < Infinity
  sight.high = high
  sight.covered = sight.roof || (near && mode === 'ground' && up.y <= 0.5)
  if (sight.covered) sight.out = 0
  else {
    sight.at.copy(pos)
    if ((sight.out += dt) > 0.3) game.held = 0
  }
}
function lostYou(first: boolean) {
  audio.play('warn')
  if (first) toast('They lost you · Hold still', false, 2200)
}
const ray = new T.Ray(),
  UP = new V(0, 1, 0),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
let ticked = 0,
  slid = 0
function silkSounds(real: number) {
  const claws = spider.gait.taken(),
    r = player.riding
  ticked += real
  slid += real
  if (!r) return
  const fast = Math.abs(r.v)
  if (claws && ticked > 0.05) {
    ticked = 0
    audio.play('claw', fast > 0.02 ? 0.5 + fast : 0.25)
  }
  if (r.zip > 0.15 && slid > 0.085) {
    slid = 0
    audio.play('slide', r.zip * clamp(fast / 0.42, 0, 1))
  }
}
const nearFlies: (Fly | null)[] = [null, null, null, null],
  nearDist = [Infinity, Infinity, Infinity, Infinity]
function shadeGround() {
  const b = blockers.value,
    mw = spider.root.matrixWorld
  tmp.set(0, 0.2, 3.6).applyMatrix4(mw)
  b[0].set(tmp.x, tmp.y, tmp.z, 0.0043)
  tmp.set(0, 0.2, -7.4).applyMatrix4(mw)
  b[1].set(tmp.x, tmp.y, tmp.z, 0.0046)
  for (let i = 0; i < spider.legs.length; i++) {
    const f = spider.legs[i].foot
    tmp.set(f.x, f.y + 0.9, f.z).applyMatrix4(mw)
    b[2 + i].set(tmp.x, tmp.y, tmp.z, 0.00095)
  }
  for (let i = 0; i < 4; i++) {
    nearFlies[i] = null
    nearDist[i] = Infinity
  }
  if (flies) {
    const list = flies.flies
    for (let i = 0; i < list.length; i++) {
      const f = list[i]
      if (!f.g.visible || f.held > 0) continue
      const d = f.pos.distanceToSquared(player.pos)
      if (d >= nearDist[3]) continue
      let k = 3
      while (k > 0 && d < nearDist[k - 1]) {
        nearDist[k] = nearDist[k - 1]
        nearFlies[k] = nearFlies[k - 1]
        k--
      }
      nearDist[k] = d
      nearFlies[k] = f
    }
  }
  for (let i = 0; i < 4; i++) {
    const f = nearFlies[i]
    if (f) b[10 + i].set(f.pos.x, f.pos.y, f.pos.z, 0.0024)
    else b[10 + i].set(0, -9, 0, 0)
  }
}
const nerve = createNerve(),
  marks = createMarks(camera),
  reticle = $('#reticle'),
  comboEl = $('#combo'),
  ringEl = $('#ring'),
  leapEl = $('#leap'),
  timeEl = $<Tally>('#time'),
  clockEl = $('#clock')
let comboLeft = '',
  ringOffset = -1,
  reticleLocked = false,
  leapReady = false,
  leapAimed = false,
  firstHunt = false
const wayUp: {pos: T.Vector3; side: Side | null} = {pos: new V(), side: null}
function interfaceMarks(near: Prey | null) {
  const playing = game.screen === 'play' && !game.over
  const ready = playing && player.mode === 'ground' && !player.charging && !!target() && !game.prey!.foe
  const locked = Boolean(playing && player.charging && player.prey && game.prey?.alive)
  const duel = game.prey?.foe && (player.charging || player.leaping)
  if (coarse) {
    if (locked !== reticleLocked) {
      reticleLocked = locked
      reticle.classList.toggle('locked', locked)
    }
    if (ready !== leapReady) {
      leapReady = ready
      leapEl.classList.toggle('ready', ready)
    }
    if (locked !== leapAimed) {
      leapAimed = locked
      leapEl.classList.toggle('aimed', locked)
    }
    const label = locked ? 'Release' : playing && player.charging ? 'Aim' : ready && skills.novice ? 'Hold' : 'Pounce'
    if (leapEl.textContent !== label) leapEl.textContent = label
  }
  const under = playing && near && hanging(player)
  wayUp.side = under ? edge(player.pos, wayUp.side, wayUp.pos) : null
  marks(ready || locked || duel ? game.prey : under ? wayUp : near, player, playing, ready)
}
const quat = new T.Quaternion()
let tubes: Tubes | null = null
const still = new T.Vector2(),
  spinner = new V(),
  idleLook = new T.Vector2(),
  idle = new T.Vector2(),
  idle0 = new T.Vector2()
const seen = () => ({game, player, spider, view, bvh: world.bvh, clock})
function tick(real: number) {
  measure()
  signals.update()
  net?.step(real)
  together.step(real)
  if (net && game.screen === 'play' && net.status !== 'online') {
    pause('auto')
    together.draw()
  }
  if (coarse) {
    const first =
      game.screen === 'play' &&
      skills.novice &&
      !game.over &&
      game.caught < 2 &&
      !journey?.active &&
      !journey?.descending
    if (first !== firstHunt) {
      firstHunt = first
      document.body.classList.toggle('firstHunt', first)
    }
  }
  if (journey?.active || journey?.descending) {
    if (coarse) {
      if (leapEl.textContent !== 'Pounce') leapEl.textContent = 'Pounce'
      if (leapReady) {
        leapReady = false
        leapEl.classList.remove('ready')
      }
      if (leapAimed) {
        leapAimed = false
        leapEl.classList.remove('aimed')
      }
    }
    clock += real
    wardrobe.wear(game.screen === 'coats' ? collection.preview : game.coat, pet.mark)
    wardrobe.update(real)
    collection.update(real)
    hands.way(input)
    if (game.screen !== 'play') input.set(0, 0)
    if (journey.descending) {
      journey.step(real)
      spider.root.position.copy(player.pos)
      spider.root.quaternion.copy(player.orientation)
      spider.update(real, {grounded: true, velocity: player.vel, surface: journey.surface, flight: 0, wave: 0})
      spider.root.updateMatrixWorld(true)
      flies.update(
        real,
        clock,
        game.screen === 'play' ? player.pos : spinner.set(0, -9, 0),
        {
          airborne: false,
          speed: player.vel.length(),
          mouth: tmp.set(0, -3.3, 9.9).applyMatrix4(spider.head.matrixWorld),
          quat: spider.head.getWorldQuaternion(quat),
        },
        () => {},
        () => {},
      )
      watched(real)
      swatter.update(real, player.pos, player.vel, true, swatOnCloth)
    } else {
      const before = game.trail
      journey.move(real)
      spider.root.updateMatrixWorld(true)
      if (game.trail && before !== game.trail && game.screen === 'play') {
        void nest.record(game.trail)
        pet.remember(game.trail)
        if (['floor', 'pipes', 'garden', 'reunion'].includes(game.trail)) visit.event(game.trail)
      }
    }
    if (world.scene.visible) cook?.update(real)
    const focus = -tmp.copy(player.pos).applyMatrix4(camera.matrixWorldInverse).z
    cam.near = focus - 0.013
    cam.far = focus + 0.021
    cam.open = damp(cam.open, 0.19, 12, real)
    hairScreen.value.set(...lens.size())
    daylight.follow(player.pos, 0.132)
    net!.afterFrame(real)
    shadeGround()
    eyesight!.update(false)
    profile.update(camera, player)
    expose(real, game.screen === 'play', journey.reflect())
    if (ordered) {
      const shot = ordered
      ordered = null
      let sheet: HTMLCanvasElement | null = null
      try {
        sheet = document.createElement('canvas')
        sheet.width = lens.renderer.domElement.width
        sheet.height = lens.renderer.domElement.height
        sheet.getContext('2d')!.drawImage(lens.renderer.domElement, 0, 0)
        shot.resolve(sheet)
      } catch (e) {
        if (sheet) sheet.width = sheet.height = 0
        shot.reject(e)
      }
    }
    return
  }
  strand?.sync(net)
  if (game.screen === 'pause' && !net) {
    wardrobe.wear(game.coat, pet.mark)
    wardrobe.update(real)
    audio.update({})
    if ((game.still += real) < 2.5) {
      cam.frame(0, real, seen())
      arc?.(real, player, (game.screen as Screen) === 'play')
      interfaceMarks(null)
      expose(real, false)
    }
    profile.update(camera, player)
    return
  }
  game.still = 0
  if (!player.leaping || player.airTime > player.flight * 1.25)
    game.film = Math.min(1, game.film + real * 2.2 * (0.15 + game.film))
  const dt = game.screen === 'spider' ? real : real * Math.min(game.slow, game.film)
  clock += dt
  if (game.cheer! > 0) game.cheer! -= real
  const playing = game.screen === 'play'
  control(dt)
  if (playing) {
    if (game.over && game.reason === 'swat') player.vel.set(0, 0, 0)
    else player.update(dt, input, cam.heading())
    rules(dt, real)
    if (!game.over) tape.step(real)
  }
  const moving = player.vel.length() > 0.02 || player.mode !== 'ground'
  game.idle = moving ? 0 : game.idle + dt
  const curious = playing && !game.over && !game.look && game.idle > 3.2
  if (curious) {
    tmp.subVectors(camera.position, player.pos)
    tmp.addScaledVector(player.up, -tmp.dot(player.up)).normalize()
    const turn = player.forward.angleTo(tmp)
    if (turn > 0.06) {
      if (turn > 3) tmp.addScaledVector(tmp2.crossVectors(player.up, player.forward), 0.3)
      player.forward.lerp(tmp, 1 - Math.exp(-dt * 3.4)).normalize()
      if (player.up) player.update(0, input, cam.yaw)
    }
  }
  const book = game.screen === 'notes',
    pose = book && NOTES[game.note].pose,
    mine = game.screen === 'spider',
    intro = mine || game.screen === 'menu' || game.screen === 'loading' || (book && NOTES[game.note].id === 'eight'),
    leaf = book && found().has(NOTES[game.note].id) ? NOTES[game.note].id : '',
    tale = story(leaf, real),
    hello = (game.wave = playing && !game.over && !moving ? Math.max(0, (game.wave || 0) - real) : 0),
    wave =
      leaf === 'wave'
        ? tale.wave
        : intro
          ? Math.sin(clock * 0.7) > 0.55 || game.cheer! > 0
            ? 1
            : 0
          : hello || (curious && game.idle > 4.6 && game.idle % 6 < 2.6)
            ? 1
            : 0,
    lost = game.over && game.reason === 'fight' && !['menu', 'coats', 'spider'].includes(game.screen) && !book
  game.facing = false
  if (playing && game.look && !game.over && player.mode === 'ground') {
    tmp.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw))
    tmp.addScaledVector(player.up, -tmp.dot(player.up))
    if (tmp.lengthSq() > 0.02) {
      const off = player.forward.angleTo(tmp.normalize())
      game.facing = off < 0.7
      if (off > 0.02) {
        if (off > 3) tmp.addScaledVector(tmp2.crossVectors(player.up, player.forward), 0.3)
        player.forward.lerp(tmp, 1 - Math.exp(-dt * 11)).normalize()
        player.update(0, input, cam.yaw)
      }
    } else game.facing = true
  }
  const kin = playing && !game.lesson && !game.over && net ? net.beside(player.pos) : 0
  game.met = kin && kin === game.kin ? game.met + real : 0
  game.kin = kin
  if (game.met > 0.4) learn(coat(kin).id)
  wardrobe.wear(
    game.screen === 'coats' ? collection.preview : (book && NOTES[game.note].coat) || game.coat,
    book ? 0 : pet.mark,
  )
  wardrobe.update(real)
  collection.update(real)
  if (curious && game.idle > 4) learn('eight')
  if (curious && wave && game.idle > 6.6) learn('wave')
  const alone = game.watched === undefined || clock - game.watched > 4,
    looking = glance(real, idleLook)
  if (alone) watchTo.set(looking.x * 0.9, -0.1 + looking.y * 0.3)
  watch.lerp(watchTo, 1 - Math.exp(-real * (alone ? 13 : 8)))
  mirror.gaze.value.set(watch.x * 0.1 + Math.sin(clock * 4.3) * 0.05, -watch.y * 0.07)
  if (leaf === 'window') tubes ||= createTubes(spider.head)
  tubes?.update(real, leaf === 'window', mirror.gaze.value)
  idle.lerp(moving || player.charging ? idle0 : looking, 1 - Math.exp(-dt * 15))
  game.pose = damp(game.pose || 0, pose ? 1 : 0, 6, real)
  cam.grey = playing ? game.grey : damp(cam.grey || 0, game.screen === 'over' ? game.grey : 0, 7, real)
  game.waves = playing && wave
  spider.root.position.copy(player.pos)
  spider.root.quaternion.copy(player.orientation)
  const flat =
    player.squash &&
    (playing ||
      game.screen === 'over' ||
      game.screen === 'pause' ||
      (game.screen === 'notes' && NOTES[game.note].id === 'curl'))
      ? 1
      : 0
  remains?.show(!!flat)
  if (flat) remains.update(dt)
  const strung = strand?.frame(net, playing && !game.over, real)
  spider.update(dt, {
    backStep: player.backStep,
    carry: playing && !game.over && dt > 0 ? player.carried : null,
    riding: player.riding,
    feel: strand?.feel,
    grounded: player.mode === 'ground' || player.mode === 'push',
    push: player.mode === 'push',
    flight: player.airTime / Math.max(0.02, player.flight),
    velocity: player.vel,
    surface: player.foothold,
    open: player.open,
    wave,
    near: player.near,
    climb: player.haul,
    curl: tale.curl,
    reach: tale.reach,
    twitch: tale.twitch,
    clean: !wave && !moving && !leaf && (intro || playing) && clock % 11 > 8.4 && (intro || game.idle > 1.5) ? 1 : 0,
    ready: Math.max(game.pose, tale.ready, player.charging ? smoothstep(player.ready, 0, 0.16) : 0),
    squash: flat,
    beaten: lost ? 1 : 0,
    hurt: game.hurt! > 0 ? 1 : 0,
    threat: (playing && !game.over && !player.charging && game.threat) || 0,
    since: game.over,
    hold: flies ? flies.holding() : 0,
    crouch: clamp(
      Math.max(player.landing, player.charging ? smoothstep(player.ready, 0, 0.12) : 0, game.pose, tale.crouch),
      0,
      1,
    ),
    lookYaw: intro
      ? clamp(watch.x * 0.22 * Math.cos(orbit.yaw.x) + Math.sin(orbit.yaw.x) * 0.3, -0.24, 0.24)
      : idle.x * 0.17,
    lookPitch: intro ? clamp(-0.05 + watch.y * 0.09, -0.14, 0.06) : idle.y * 0.05,
  })
  if (player.mode === 'ground' && moving && playing && clock - wasStep > 0.055) {
    wasStep = clock
    audio.play('step', clamp(player.vel.length() / 0.19, 0, 1))
  }
  spider.root.updateMatrixWorld(true)
  let hunt: Hunt = {near: null, nearest: 9}
  if (flies && (net || !['coats', 'notes', 'spider'].includes(game.screen))) {
    hunt = flies.update(
      dt,
      clock,
      playing && !game.over ? player.pos : spinner.set(0, -9, 0),
      {
        airborne: player.mode === 'air',
        speed: player.vel.length(),
        mouth: tmp.set(0, -3.3, 9.9).applyMatrix4(spider.head.matrixWorld),
        quat: spider.head.getWorldQuaternion(quat),
      },
      (p, f) => caught(p, player.mode === 'air' && player.leaping, tape.bite(f)),
      () => {
        game.scared = 2.6
        if (!game.lesson) learn('fly')
        if ((!game.spooked++ || skills.novice) && !game.lesson)
          hint(`Running scares ${texts.prey[1]}. ` + (coarse ? 'Push gently' : 'Hold Shift to creep closer'))
      },
    )
    const guide = (playing && net?.guide) as Fly | null | undefined
    if (guide?.alive && guide.trip >= 1 && hunt.nearest > 0.1)
      hunt = {near: guide, nearest: guide.pos.distanceTo(player.pos)}
    if (playing) {
      coach(real, hunt.nearest)
      onward(real, guide)
      below(real)
      lead(real, hunt)
      if (!game.over) chat(real, hunt.nearest)
    }
    swatter.update(dt, player.pos, player.vel, player.mode === 'ground', swat, sight)
    cook?.update(dt)
    silk.follow(
      player,
      spinner.copy(spider.spinneret).applyMatrix4(spider.tail.matrixWorld),
      tmp.set(0, -2.6, 11).applyMatrix4(spider.root.matrixWorld),
    )
    strands.length = 0
    if (playing) silkSounds(real)
    if (strung) strands.push(strung)
    if (net) strands.push(...net.lines)
    silk.lines(strands)
    silk.update(dt, clock)
    crumbs.update(dt)
    tufts.update(dt)
    nerve(net && playing ? net.nerve : null)
  }
  if (ordered) develop()
  hairScreen.value.set(...lens.size())
  cam.frame(dt, real, seen())
  net?.afterFrame(real)
  arc?.(real, player, game.screen === 'play')
  lab(real, player, playing && !game.over && game.tips && !(coarse && skills.novice))
  if (cam.first! > 0.002) {
    gazeTo.set(Math.sin(clock * 1.3) * 0.22, Math.sin(clock * 2.1) * 0.07)
    if (hunt.near) {
      tmp.copy(hunt.near.pos).applyMatrix4(camera.matrixWorldInverse)
      if (tmp.z < 0) {
        const x = Math.atan(tmp.x / -tmp.z),
          y = Math.atan(tmp.y / -tmp.z)
        if (Math.abs(x) < 0.45 && Math.abs(y) < 0.35 && clock % 5 > 1.2) gazeTo.set(x, y)
      }
    }
    gaze.lerp(gazeTo, 1 - Math.exp(-real * 7))
    movers.forEach(m => {
      m.z *= Math.exp(-real * 5)
    })
    let k = 0
    for (const f of flies.flies)
      if (k < 7 && f.alive && f.trip < 1) {
        tmp.copy(f.pos).project(camera)
        if (tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1)
          movers[k++].set(tmp.x / 2 + 0.5, tmp.y / 2 + 0.5, 1)
      }
    if (swatter.phase !== 'away') {
      tmp.copy(swatter.at).project(camera)
      if (tmp.z < 1) movers[7].set(tmp.x / 2 + 0.5, tmp.y / 2 + 0.5, 3)
    }
  }
  tmp.copy(player.pos)
  if (swatter && swatter.phase !== 'away') tmp.lerp(swatter.at, 0.3)
  daylight.follow(tmp, playing || game.screen === 'over' ? 0.13 : 0.055)
  dust.time.value = clock
  dust.open.value = field.settled.value
  dust.map.value = sun.shadow.map?.texture as T.Texture
  dust.matrix.value.copy(sun.shadow.matrix)
  tmp.subVectors(camera.position, player.pos).normalize()
  eyesight!.update(tmp.dot(player.forward) > -0.35, coarse && game.screen === 'play' ? 3 : 1)
  shadeGround()
  interfaceMarks(hunt.near)
  audio.update({fly: hunt.nearest, level: playing ? clamp(game.combo / 5 + (player.charging ? 0.3 : 0), 0.15, 1) : 0})
  profile.update(camera, player)
  journey?.step(real)
  expose(real, playing)
}
function develop() {
  const {resolve, reject} = ordered!
  ordered = null
  try {
    resolve(
      lens.still(...PRINT, (w, h) => {
        hairScreen.value.set(w, h)
        const sharp = cam.still(seen()),
          exposure = adapt(0)
        for (let i = 0; i < 24; i++) {
          close.shadow.radius = turn.value = (turn.value + 1) % 32
          lens.render({time: clock, ...sharp, exposure, animal: spider, mist: field.settled.value})
        }
      }),
    )
  } catch (e) {
    reject(e)
  }
}
function expose(real: number, playing: boolean, settled = false) {
  const speed = player.leaping ? 0 : clamp((player.vel.length() - 0.7) * 0.9, 0, 1)
  close.shadow.radius = turn.value = (turn.value + 1) % 32
  const below = smoothstep(-player.pos.y, 0.08, 0.57)
  double?.own(game.screen === 'play' && !player.squash && wardrobe.still, wardrobe.appearance)
  lens.render({
    time: clock,
    near: cam.near,
    far: cam.far,
    aperture: cam.open,
    fade: Math.max(cam.dusk || 0, 1 - smoothstep((cam.dawn = Math.min(1, (cam.dawn || 0) + real / 1.1)), 0, 1)),
    speed: playing ? speed : 0,
    exposure: T.MathUtils.lerp(adapt(real), journey?.exposure() ?? 1, below),
    grey: cam.grey,
    eyes: smoothstep(cam.first || 0, 0.35, 0.95),
    gaze,
    movers,
    animal: spider,
    mist: field.settled.value * (1 - 0.96 * below),
    settled,
  })
}
const EXPOSURE = Number(query.get('ev')) || REMIX.light.exposure
const SHADE = 2.5,
  ROOF = 3.8,
  HANG = 9
let iris = 1
function adapt(real: number) {
  ray.origin.copy(player.pos).addScaledVector(player.up, 0.003)
  ray.direction.copy(world.sunDir)
  const shade = world.bvh.raycastFirst(ray, T.DoubleSide) ? 1 : 0
  ray.direction.copy(UP)
  const roof = shade && world.bvh.raycastFirst(ray, T.DoubleSide),
    open = roof && hanging(player) ? HANG : roof && roof.distance < 0.2 ? ROOF : shade ? SHADE : 1
  iris = damp(iris, open, shade ? 1.6 : 3, real)
  return EXPOSURE * iris
}
let room: Room | null = null,
  tornDown = false,
  sharpenTimer: Timer = 0,
  breaks: Breaks | null = null
const lifecycle = createLifecycle({
  onFrame: loop,
  onHide: leaving,
  onDispose: disposeAll,
})
const frame = (): Promise<number | void> =>
  lifecycle.disposed ? Promise.resolve() : new Promise<number | void>(r => requestAnimationFrame(r))
const steady = async () => {
  while (lifecycle.lost && !lifecycle.disposed) await frame()
}
function survive(canvas: HTMLCanvasElement) {
  lifecycle.watchContext(canvas, {
    async restore(_event, goesOn) {
      await world?.send?.()
      goesOn()
      await cook?.restore?.(goesOn)
      await journey?.restore(goesOn)
    },
    onRestored() {
      cam.dawn = game.still = 0
      eyesight?.forget()
      lens.forget()
      const film = () => room?.picture()
      if (journey) journey.indoors(film)
      else film()
    },
    onStuck: stuck,
  })
}
function disposeAll() {
  if (tornDown) return
  tornDown = true
  clearTimeout(cardTimer)
  cardTimer = 0
  cards.length = 0
  clearTimeout(sharpenTimer)
  sharpenTimer = 0
  clearHudTimers()
  removeEventListener('resize', onResize)
  leaving()
  try {
    cook?.dispose()
  } catch {}
  journey?.dispose()
  lifecycle.dispose()
  if (net) {
    try {
      net.leave()
    } catch {}
    net = null
  }
  try {
    hands.dispose()
  } catch {}
  try {
    together.dispose()
  } catch {}
  visit.dispose()
  nest.dispose()
  keepsakes.dispose()
  try {
    profile.dispose()
  } catch {}
  try {
    training.dispose()
  } catch {}
  try {
    wait.dispose()
  } catch {}
  try {
    room?.dispose()
  } catch {}
  room = null
  try {
    eyesight?.dispose()
  } catch {}
  eyesight = null
  try {
    sky?.dispose()
  } catch {}
  sky = null
  try {
    world?.dispose?.()
  } catch {}
  try {
    coming?.dispose?.()
  } catch {}
  try {
    ground?.geometry?.dispose?.()
  } catch {}
  ground = null
  try {
    lens?.dispose()
  } catch {}
  try {
    audio.dispose()
  } catch {}
  try {
    disposeScene(scene)
  } catch {}
  releaseRenderer(lens?.renderer)
}
let faults = 0,
  awake = false
function loop(ms: number) {
  if (window.__manual || lifecycle.lost || lifecycle.disposed || faults > 30) return
  try {
    if (game.screen === 'loading') wait.step(Math.min(0.1, ms / 1000))
    if (!awake) return
    visit.frame(ms)
    breaks?.frame(ms)
    dawn?.step(Math.min(0.05, ms / 1000), wait.all)
    tick(Math.min(0.05, ms / 1000))
    faults = 0
    if (dawn?.done && (game.screen === 'play' || game.screen === 'menu')) lens.adapt(ms)
  } catch (e) {
    console.error(e)
    if (++faults > 30) stuck('Something went wrong in the kitchen.')
  }
}
function stuck(why: string) {
  if (wait.failed || lifecycle.disposed) return
  if (game.screen !== 'over') {
    report()
    if (!net && game.score > store.get()) store.set(game.score)
  }
  wait.fail()
  $('#go').classList.add('up')
  menu('over', 'Stuck', 'still', why + ' Your best score is safe.', 'Load again')
}

let dawn: Dawn | null = null
const mark = (step: string) => performance.mark?.('boot: ' + step)
async function start() {
  const canvas = $('#world') as HTMLCanvasElement
  await wakeGraphics(
    () => canvas.getContext('webgl2', ASKED),
    () => new Promise<void>(r => setTimeout(r, 700)),
  )
  if (lifecycle.disposed) return
  lens = createLens(canvas, scene, camera, sun)
  survive(canvas)
  soft = software(lens.renderer.getContext())
  if (soft && !TEST)
    flow($('#menu'), () => {
      document.body.classList.add('soft')
      swap($('#story'), SOFT)
    })
  lifecycle.scheduleFrame()
  const {renderer} = lens,
    level = await loadLevel(),
    total = files(LOOK).reduce((sum, f) => sum + __SIZES__[f], 0)
  if (lifecycle.disposed) return
  ground = levelGround()
  world = {bvh: ground, sunDir: new V(...level.sun).normalize()} as Kitchen
  daylight.rise(world.sunDir, level.sunEnergy, LOOK)
  const stage = createStage(scene, START.at)
  scene.add(...lights)
  coming = loadWorld(
    level,
    renderer,
    n => {
      wait.bytes = Math.min(1, n / total)
    },
    late => {
      wait.late = late
    },
    able ? clothShape : null,
  )
  const towel = able ? createTowel() : null
  let cloth: Hang | null | undefined = null
  const woven = coming.looks
    .then(() => towel?.fetch())
    .then(put => {
      cloth = put
    })
  woven.catch(() => {})
  const others = able ? import('./net/join.ts').catch(() => null) : null
  room = createRoom(renderer, scene, sun)
  const fur: T.BufferGeometry[] = [],
    density = Number(query.get('fur')) || (coarse ? 0.45 : 1) * REMIX.spider.fur,
    twin = () => alike(fur, () => createSpider({density}))
  spider = twin()
  gear.value = spider.gear
  scene.add(spider.root)
  wardrobe = createWardrobe(spider)
  eyesight = createMirror(renderer, scene, spider, sun)
  player = createPlayer(world.bvh, events)
  player.reset()
  tape = createTape(player)
  view = createView(world.bvh)
  dust = createDust(scene)
  dawn = createDawn(scene, sun, stage)
  spider.root.position.copy(player.pos)
  spider.root.quaternion.copy(player.orientation)
  spider.whole()
  spider.plant(player.surface)
  const up = lens.warm(scene).then(() => {
    if (!lifecycle.disposed) {
      awake = true
      mark('spider')
    }
  })
  up.catch(() => {})

  const shape = await coming.shape
  if (lifecycle.disposed || !shape) return
  world = {...world, ...shape}
  wait.jobs.read = 1
  mark('shapes')
  const bvh = world.bvh,
    scenery = [world.scene, ...lights],
    here = new Set(scene.children)
  const joining = await others,
    few = coarse ? await import('./net/fused.ts').catch(() => null) : null
  if (lifecycle.disposed) return
  const parts = {flies: createFlies(scene, bvh)} as Parts
  if (towel) scene.add(towel)
  const soon = new Set(scene.children)
  Object.assign(parts, {
    remains: createRemains(scene),
    silk: createSilk(scene),
    swatter: createSwatter(scene, bvh),
    crumbs: createCrumbs(scene),
    tufts: createTufts(scene),
    arc: createArc(scene),
  })
  joining?.first(scene, bvh, coarse)
  const stand = few?.stand(spider)
  if (stand) {
    scene.add(stand.group)
    camera.layers.enable(few!.LAYER)
  }
  const late = scene.children.filter(o => !soon.has(o))
  scene.remove(...late)
  const guests = scene.children.filter(o => !here.has(o)),
    shown = guests.filter(o => o.visible)
  for (const o of guests) o.visible = false
  const looks = coming.looks.then(async l => {
    if (lifecycle.disposed) return
    Object.assign(world, l)
    await steady()
    if (lifecycle.disposed) return
    let since = performance.now()
    await l.send(
      async () => {
        if (lifecycle.disposed) return
        if (performance.now() - since > 4) {
          await frame()
          since = performance.now()
        }
      },
      n => {
        wait.jobs.sent = n
      },
    )
  })
  looks.catch(() => {})
  const next = PHONE ? createCatchUp(renderer.getContext() as WebGL2RenderingContext, frame) : frame,
    pause = async () => {
      await next()
      await steady()
    },
    drawn = (roots: T.Object3D[]) => {
      const list: Drawable[] = []
      for (const r of roots)
        r.traverse((o: Solid) => {
          if (o.isMesh || o.isLine || o.isPoints) list.push(o as Drawable)
        })
      return list
    }
  world.scene.visible = false
  scene.add(world.scene)
  await up
  await steady()
  if (lifecycle.disposed) return
  await lens.warm(
    scene,
    n => {
      wait.jobs.shaders = n
    },
    pause,
  )
  const panorama = await coming.sky
  await steady()
  if (lifecycle.disposed) return
  sky = panorama
  await sky.fill()
  if (lifecycle.disposed) return
  await steady()
  if (lifecycle.disposed) return
  mark('shaders')
  const kitchen = drawn([world.scene]),
    company = drawn(guests),
    all = kitchen.length + company.length
  let done = 0
  const tell = () => {
    wait.jobs.tried = ++done / all
  }
  await lens.rehearse(kitchen, lights, sky.texture, pause, {tell})
  if (lifecycle.disposed) return
  await lens.rehearse(company, lights, sky.texture, pause, {tell, shadows: true})
  if (lifecycle.disposed) return
  mark('drawn')
  await looks
  mark('pictures')
  const early = cloth as Hang | null | undefined
  await early?.(renderer, pause)
  await steady()
  if (lifecycle.disposed) return
  mark('cloth')
  await dawn.close()
  mark('dusk')
  await steady()
  if (lifecycle.disposed) return
  for (const o of shown) o.visible = true
  world.scene.visible = true
  world.show(scene)
  awake = false
  await room.furnish(scenery, pause)
  if (lifecycle.disposed) return
  awake = true
  mark('room')
  eyesight.forget()
  player = createPlayer(bvh, events)
  player.reset()
  tape = createTape(player)
  view = createView(bvh)
  ;({remains, silk, flies, swatter, crumbs, tufts, arc} = parts)
  flies.reset(START.at)
  strand = createReturnLine({
    player,
    skills,
    button: $('#weave') as HTMLButtonElement,
    toast,
    sound: (name: SoundName, ...a: SoundArgs) => audio.play(name, ...a),
    hint: (text, ms) => hint(text, ms),
    touch: coarse,
  })
  ground?.geometry?.dispose?.()
  ground = null
  await together.open()
  if (lifecycle.disposed) return
  if (able)
    journey = createJourney({
      pause,
      calm: (hurried: () => boolean) => breaks?.before(15_000, hurried),
      nerve,
      struckFrom,
      towel,
      lamps: lamps!,
      twin,
      say: showHint,
      kitchen: world.scene,
      daylight,
      scene,
      camera,
      player,
      bvh,
      net: net!,
      cam,
      lens,
      spider,
      swatter: parts.swatter,
      shoes: () => cook?.shoes,
      game,
      toast,
      hint,
      coarse,
      input,
      wardrobe,
      audio,
      learn,
      earn,
      shadeGround,
      eyesight,
      clear() {
        if (tape.enough) shelve(false)
        strand.clear()
        silk.clear()
        shut()
        clearTimeout(cardTimer)
        cardTimer = cards.length = 0
        game.prey = null
        game.film = 1
        game.combo = 0
        marks(null, player, false, false)
        nerve(null)
        lab(0, player, false)
        hint('')
      },
      resume(look: T.Vector3) {
        cam.blend = 0
        cam.fov = camera.fov
        cam.aim.subVectors(look, player.pos)
        view.reset()
      },
    })
  dawn.open()
  mark('menu')
  setScreen('menu')
  wait.done()
  together.draw()
  profile.refresh()
  ;($('#dailyHint') as HTMLButtonElement).disabled =
    ($('#nestShortcut') as HTMLButtonElement).disabled =
    ($('#mySpider') as HTMLButtonElement).disabled =
    ($('#skills') as HTMLButtonElement).disabled =
    ($('#collection') as HTMLButtonElement).disabled =
    tips.disabled =
      false
  if (pet.name) game.cheer = 2.2
  morning()
  const behind = lens
    .warm(compileView(drawn(late)), () => {}, pause)
    .catch((e: Error) => console.info('Some shaders come later:', e.message))
    .then(() => {
      if (lifecycle.disposed) return
      scene.add(...late)
      return lens.rehearse(drawn(late), lights, sky!.texture, pause, {shadows: true})
    })
    .catch((e: Error) => {
      if (!lifecycle.disposed) console.info('Some shaders come later:', e.message)
    })
  void behind.then(() => {
    mark('others')
    if (!lifecycle.disposed) double = stand
  })
  if (!early)
    behind
      .then(() => woven)
      .then(() => {
        if (!lifecycle.disposed) return cloth?.(renderer, pause, true)
      })
      .catch((e: Error) => {
        if (!lifecycle.disposed) console.info('The towel stays plain:', e.message)
      })
  const rest = (ms: number) =>
    new Promise<void>(r => {
      if (lifecycle.disposed) return r()
      sharpenTimer = setTimeout(() => {
        sharpenTimer = 0
        r()
      }, ms)
    })
  const begun = async () => {
    while (LIGHT_MENU && game.screen !== 'play' && !lifecycle.disposed) await rest(250)
  }
  breaks = createBreaks({rest, playing: () => game.screen === 'play', gone: () => lifecycle.disposed})
  rest(1500)
    .then(begun)
    .then(() => breaks!.before(45_000))
    .then(() => {
      if (!lifecycle.disposed)
        return world.sharpen(async () => {
          await rest(game.screen !== 'play' ? 30 : breaks!.strained ? 900 : 120)
          if (!lifecycle.disposed) await frame()
        })
    })
    .catch((e: Error) => {
      if (!lifecycle.disposed) console.info('It stays a little softer:', e.message)
    })
  void behind
    .then(() => rest(2500))
    .then(begun)
    .then(() => breaks!.before(60_000))
    .then(() => (lifecycle.disposed ? null : import('./cook/index.ts')))
    .then(m => {
      if (!m || lifecycle.disposed) return
      cook = m.createCook({
        scene,
        room: world.scene,
        renderer: lens.renderer,
        swatter: parts.swatter,
        lean: () => PHONE || breaks!.strained,
      })
      if (TEST) window.cook = cook
      return cook.ready
    })
    .catch((e: Error) => {
      if (!lifecycle.disposed) console.info('Nobody is at breakfast:', e.message)
    })
    .then(() => (PHONE ? null : breaks!.before(180_000)))
    .then(() => {
      if (!lifecycle.disposed && !PHONE) return journey?.prepare()
    })
  if (TEST)
    Object.assign(window, {
      journey,
      caught,
      net,
      sight,
      view,
      double: () => double,
      orbit,
      audio,
      game,
      strand,
      player,
      cam,
      camera,
      lens,
      scene,
      swatter,
      flies,
      spider,
      silk,
      tick,
      input,
      keys: hands.keys,
      leap,
      learn,
      page,
      openNotes,
      NOTES,
      begin,
      T,
      world,
      sun,
      close,
      wardrobe,
      lifecycle,
      disposeAll,
    })
  if (TEST)
    window.setClock = v => {
      clock = v
      wasStep = 0
    }
  if (TEST)
    window.shot = (p, l, fov = 60, focus = 0.1, ev = EXPOSURE, ap = 1) => {
      window.__manual = 1
      camera.position.set(...p)
      camera.up.set(0, 1, 0)
      camera.lookAt(...l)
      camera.fov = fov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      lens.render({time: 1, near: focus - 0.005, far: focus + 0.005, aperture: ap, exposure: ev})
    }
}
start().catch(e => {
  if (lifecycle.disposed) return
  console.error(e)
  wait.fail()
  $('#play').onclick = () => location.reload()
  flow($('#menu'), () => {
    swap($('#label'), 'Try again')
    swap(
      $('#story'),
      'The game couldn’t load all its scenes. Check your connection and WebGL 2 support, then try again.',
    )
  })
})

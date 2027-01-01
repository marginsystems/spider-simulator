import type {LineStatus} from './net/wire.ts'
import type {Ending, Game, Screen} from './round.ts'

type Action = 'named' | 'equipped' | 'nest' | 'decorated' | 'mission' | 'floor' | 'pipes' | 'garden' | 'reunion'
type Step =
  | Action
  | 'play'
  | 'move'
  | 'again'
  | 'leap'
  | 'hit'
  | 'win'
  | 'death'
  | 'catch'
  | 'catch2'
  | 'catch3'
  | 'min3'
  | 'level3'
type Count =
  | 'catches'
  | 'leaps'
  | 'swats'
  | 'losses'
  | 'wins'
  | 'lives'
  | 'rivals'
  | 'pauses'
  | 'coats'
  | 'notes'
  | 'journal'
  | 'skills'
  | 'active'
  | 'manual'
  | 'auto'
  | 'web'
  | 'helped'
  | 'missions'
  | 'treasures'
type Reading = 'load' | 'join' | 'drops' | 'alone' | 'sharp' | 'soft' | 'day' | 'level' | 'fps'
type Counts = Record<Count, number> & Partial<Record<Reading, number>>

export interface VisitState {
  game: Pick<Game, 'screen' | 'caught'> & Partial<Pick<Game, 'over' | 'walked' | 'hurt' | 'reason' | 'trail'>>
  player?: {leaping: boolean} | null
  net?: {here: number; nerve: {wins: number}; status?: LineStatus; alone?: boolean} | null
  skills?: {level: number}
  dialog?: boolean
  failed?: boolean
  sharp?: number
  soft?: boolean
  day?: number
}
interface VisitOptions {
  version: string
  known?: boolean
}
type Timer = ReturnType<typeof setInterval> | number
export interface VisitPage {
  OWA?: OpenWebArcade
  parent: {postMessage(message: PlayLog, target: string): void}
  postMessage?(message: PlayLog, target: string): void
  performance: {now(): number}
  document: {hidden: boolean}
  setInterval(step: () => void, ms: number): Timer
  clearInterval(timer?: Timer): void
}

const PLACES = ['loading', 'menu', 'play', 'pause', 'over', 'notes', 'coats', 'spider']
const OPENED: Partial<Record<Screen, Count>> = {pause: 'pauses', notes: 'notes', coats: 'coats', spider: 'journal'}
const actions = new Set<string | undefined>([
  'named',
  'equipped',
  'nest',
  'decorated',
  'mission',
  'floor',
  'pipes',
  'garden',
  'reunion',
])
const counts = new Set<string>(['manual', 'auto', 'web', 'helped'])

export function createVisit({version, known = false}: VisitOptions) {
  const steps: Partial<Record<Step, number>> = {},
    n = {
      catches: 0,
      leaps: 0,
      swats: 0,
      losses: 0,
      wins: 0,
      lives: 0,
      rivals: 0,
      pauses: 0,
      coats: 0,
      notes: 0,
      journal: 0,
      skills: 0,
    } as Counts
  let s = 0,
    ready: number | null = null,
    screen: Screen = 'loading',
    at: string = 'loading',
    since: number | null = null,
    by: Ending | null = null,
    mode: 'kitchen' | 'solo' | null = null,
    caught = 0,
    leaping = false,
    over = false,
    skills: boolean | undefined = false,
    wins = 0,
    frames = 0,
    seconds = 0,
    joined = false
  const reach = (k: Step) => {
    if (ready !== null && !(k in steps)) steps[k] = Math.round(s - ready)
  }
  let active = 0
  Object.assign(n, {active: 0, manual: 0, auto: 0, web: 0, helped: 0, missions: 0, treasures: 0})
  function event(kind: string) {
    if (actions.has(kind)) reach(kind as Action)
    if (counts.has(kind)) n[kind as Count]++
    if (kind === 'mission') {
      n.missions++
      n.treasures++
    }
  }
  function look(dt: number, {game, player, net, skills: trained, dialog, failed, sharp, soft, day}: VisitState) {
    s += dt
    if (since !== null) since += dt
    if (game.screen !== 'loading' && ready === null) {
      ready = s
      n.load = Math.round(s)
    }
    if (net && ready !== null) {
      const on = net.status === 'online' && !net.alone
      if (on && !('join' in n)) n.join = Math.round(s - ready)
      if (joined && !on) n.drops = (n.drops || 0) + 1
      joined = on
      if (net.alone) n.alone = 1
    }
    if (sharp) n.sharp = Math.round(sharp * 100)
    if (soft) n.soft = 1
    if (day && !n.day) n.day = day
    const playing = game.screen === 'play',
      dead = game.over! > 0
    if (playing && !dead && !dialog && !failed) active += dt
    n.active = Math.floor(active + 1e-6)
    if (game.screen !== screen) {
      const k = OPENED[game.screen]
      if (k) n[k]++
      screen = game.screen
    }
    if (dialog && !skills) n.skills++
    skills = dialog
    at = failed ? 'stuck' : playing && dead ? 'dead' : PLACES.includes(screen) ? screen : at
    if (trained) n.level = trained.level
    if (net) n.rivals = Math.max(n.rivals, net.here)
    const won = net?.nerve.wins || 0
    if (won > wins) {
      n.wins += won - wins
      reach('hit')
      reach('win')
    }
    wins = won
    if (game.hurt! > 0) reach('hit')
    if (game.caught > caught) n.catches += game.caught - caught
    caught = game.caught
    if (actions.has(game.trail)) reach(game.trail as Action)
    if (n.catches >= 2) reach('catch2')
    if (n.catches) reach('catch')
    if (n.catches >= 3) reach('catch3')
    if (dead && !over) {
      if (game.reason === 'swat' || game.reason === 'fight') {
        n[game.reason === 'swat' ? 'swats' : 'losses']++
        since = 0
        by = game.reason
        reach('death')
      }
    }
    if (playing && !dead && (over || !n.lives)) n.lives++
    over = dead
    if (!playing) return
    reach('play')
    mode = net ? 'kitchen' : 'solo'
    if (!dead && game.walked! > 0.02) {
      reach('move')
      if (by) reach('again')
    }
    if (player?.leaping && !leaping) {
      n.leaps++
      reach('leap')
    }
    leaping = !!player?.leaping
    if (s - ready! >= 180) reach('min3')
    if (n.level! >= 3) reach('level3')
  }
  return {
    look,
    event,
    frame(ms: number) {
      if (screen === 'play' && ms < 1000) {
        frames++
        seconds += ms / 1000
      }
    },
    read: () => ({
      v: version,
      s: Math.round(s),
      at,
      since: since === null ? null : Math.round(since),
      by,
      mode,
      known,
      steps: {...steps},
      n: {...n, ...(seconds > 5 && {fps: Math.round(frames / seconds)})},
    }),
  }
}

export function tellVisit({
  win,
  version,
  known,
  state,
}: VisitOptions & {win: VisitPage; state: () => VisitState}): Pick<Visit, 'event' | 'frame'> & {dispose(): void} {
  if (!win.OWA || win.parent === win) return {event() {}, frame() {}, dispose() {}}
  const visit = createVisit({version, known})
  let last = win.performance.now(),
    told = 0
  const post = () => win.parent.postMessage({owa: 'play-log', log: visit.read()}, '*')
  const timer = win.setInterval(() => {
    const now = win.performance.now(),
      dt = Math.min(1, (now - last) / 1000)
    last = now
    if (win.document.hidden) return
    visit.look(dt, state())
    if (++told % 5 === 1) post()
  }, 200)
  function event(kind: string) {
    visit.look(0, state())
    visit.event(kind)
    post()
  }
  return {
    event,
    frame: visit.frame,
    dispose() {
      win.clearInterval(timer)
    },
  }
}

export type Visit = ReturnType<typeof createVisit>
export type PlayLog = {owa: 'play-log'; log: ReturnType<Visit['read']>}

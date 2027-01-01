import type {Screen} from './round.ts'

interface ScriptPage {
  document: {createElement(tag: 'script'): HTMLScriptElement; head: {append(script: HTMLScriptElement): void}}
}
type Moment = 'loadingStart' | 'loadingStop' | 'gameplayStart' | 'gameplayStop'
type Settings = {muteAudio?: boolean}
type CrazyGame = {[moment in Moment]?: () => void} & {
  settings?: Settings
  addSettingsChangeListener?(heed: (settings?: Settings) => void): void
}
export interface CrazyPage extends ScriptPage {
  CrazyGames?: {SDK: {init(): Promise<void>; environment: string; game: CrazyGame}}
}
export interface Y8Page extends ScriptPage {
  addEventListener(kind: 'y8sdk.ready', heard: () => void, options: {once: boolean}): void
  y8?: {
    sdk(): {
      init(app: {appId: string; autoLogin: boolean}, game: {gameId: string; preloadAdBreaks: string}): void
    }
  }
}
export interface Host {
  ready(): void
  playing(yes: boolean): void
}

export const PORTAL = typeof __PORTAL__ === 'string' ? __PORTAL__ : ''
export const LINKED = PORTAL === 'itch' || PORTAL === 'gamejolt'
export const LIGHT_MENU = PORTAL === 'crazygames'
export const HOME = 'https://openwebarcade.com/games/spider-simulator'

export const CRAZYGAMES_SCRIPT = 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  Y8_SCRIPT = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js'
function fetchScript(win: ScriptPage, src: string, onload: (() => void) | null = null) {
  const script = win.document.createElement('script')
  script.src = src
  script.async = true
  script.onload = onload
  win.document.head.append(script)
}
export function crazygames(win: CrazyPage, mute: (yes: boolean) => void = () => {}): Host {
  const said: Moment[] = []
  let game: CrazyGame | null = null
  const say = (name: Moment) => {
    if (game)
      try {
        game[name]?.()
      } catch (e) {
        console.warn('CrazyGames:', e)
      }
    else said.push(name)
  }
  fetchScript(win, CRAZYGAMES_SCRIPT, async () => {
    try {
      const sdk = win.CrazyGames!.SDK
      await sdk.init()
      if (['crazygames', 'local'].includes(sdk.environment)) {
        game = sdk.game
        said.splice(0).forEach(say)
        const heed = (s?: Settings) => mute(!!s?.muteAudio)
        heed(game.settings)
        game.addSettingsChangeListener?.(heed)
      }
    } catch (e) {
      console.warn('CrazyGames:', e)
    }
  })
  say('loadingStart')
  return {ready: () => say('loadingStop'), playing: yes => say(yes ? 'gameplayStart' : 'gameplayStop')}
}
export function y8(win: Y8Page, appId: string, gameId: string): Host {
  win.addEventListener(
    'y8sdk.ready',
    () => {
      try {
        win.y8!.sdk().init({appId, autoLogin: false}, {gameId, preloadAdBreaks: 'auto'})
      } catch (e) {
        console.warn('Y8:', e)
      }
    },
    {once: true},
  )
  fetchScript(win, Y8_SCRIPT)
  return {ready() {}, playing() {}}
}

export function follow(host: Host) {
  let loaded = false,
    playing = false
  return (screen: Screen) => {
    if (screen === 'loading') return
    if (!loaded) {
      loaded = true
      host.ready()
    }
    if (playing !== (screen === 'play')) {
      playing = !playing
      host.playing(playing)
    }
  }
}
export function createPortal(win: CrazyPage & Y8Page, mute: (yes: boolean) => void): (screen: Screen) => void {
  if (PORTAL === 'crazygames') return follow(crazygames(win, mute))
  if (PORTAL === 'y8') return follow(y8(win, __Y8_APP__, __Y8_GAME__))
  return () => {}
}

export type Portal = ReturnType<typeof createPortal>

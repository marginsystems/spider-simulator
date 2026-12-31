// @ts-nocheck
export const PORTAL = typeof __PORTAL__ === 'string' ? __PORTAL__ : ''
export const LINKED = PORTAL === 'itch' || PORTAL === 'gamejolt'
export const LIGHT_MENU = PORTAL === 'crazygames'
export const HOME = 'https://openwebarcade.com/games/spider-simulator'

export const CRAZYGAMES_SCRIPT = 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  Y8_SCRIPT = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js'
function fetchScript(win, src, onload = null) {
  const script = win.document.createElement('script')
  script.src = src
  script.async = true
  script.onload = onload
  win.document.head.append(script)
}
export function crazygames(win, mute = () => {}) {
  const said = []
  let game = null
  const say = name => {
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
      const sdk = win.CrazyGames.SDK
      await sdk.init()
      if (['crazygames', 'local'].includes(sdk.environment)) {
        game = sdk.game
        said.splice(0).forEach(say)
        const heed = s => mute(!!s?.muteAudio)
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
export function y8(win, appId, gameId) {
  win.addEventListener(
    'y8sdk.ready',
    () => {
      try {
        win.y8.sdk().init({appId, autoLogin: false}, {gameId, preloadAdBreaks: 'auto'})
      } catch (e) {
        console.warn('Y8:', e)
      }
    },
    {once: true},
  )
  fetchScript(win, Y8_SCRIPT)
  return {ready() {}, playing() {}}
}

export function follow(host) {
  let loaded = false,
    playing = false
  return screen => {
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
export function createPortal(win, mute) {
  if (PORTAL === 'crazygames') return follow(crazygames(win, mute))
  if (PORTAL === 'y8') return follow(y8(win, __Y8_APP__, __Y8_GAME__))
  return () => {}
}

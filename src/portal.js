// Where this copy of the game runs, when it is not Open Web Arcade. Other sites take the game as a zip and give it no
// server, so the kitchen opens without one and the bots come in (net/still.js). `npm run build:portal itch` fills in the
// name. In every other build it is empty, and none of this is in there.
export const PORTAL = typeof __PORTAL__ === 'string' ? __PORTAL__ : ''
// Only these let a game link to a page of its own. The others refuse a build that names any outside address.
export const LINKED = PORTAL === 'itch' || PORTAL === 'gamejolt'
export const HOME = 'https://openwebarcade.com/games/spider-simulator'

// Their SDK says when it is ready, and wants to know when somebody is playing. The game never waits for it: an ad
// blocker may keep it out.
export function crazygames(win) {
  const sdk = win.CrazyGames?.SDK, said = []
  let game = null
  const say = name => { if (game) try { game[name]?.() } catch (e) { console.warn('CrazyGames:', e) } else said.push(name) }
  Promise.resolve().then(() => sdk?.init()).then(() => {
    if (['crazygames', 'local'].includes(sdk?.environment)) { game = sdk.game; said.splice(0).forEach(say) }
  }).catch(e => console.warn('CrazyGames:', e))
  say('loadingStart')
  return {ready: () => say('loadingStop'), playing: yes => say(yes ? 'gameplayStart' : 'gameplayStop')}
}
export const Y8_SCRIPT = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js'
export function y8(win, appId) {
  win.addEventListener('y8sdk.ready', () => { try { win.y8.sdk().init({appId, autoLogin: false}) } catch (e) { console.warn('Y8:', e) } }, {once: true})
  const script = win.document.createElement('script'); script.src = Y8_SCRIPT; script.async = true; win.document.head.append(script)
  return {ready() {}, playing() {}}
}

// Follows the screens of the game: loaded once, then in play or not.
export function follow(host) {
  let loaded = false, playing = false
  return screen => {
    if (screen === 'loading') return
    if (!loaded) { loaded = true; host.ready() }
    if (playing !== (screen === 'play')) { playing = !playing; host.playing(playing) }
  }
}
export function createPortal(win) {
  if (PORTAL === 'crazygames') return follow(crazygames(win))
  if (PORTAL === 'y8') return follow(y8(win, __Y8_APP__))
  return () => {}
}

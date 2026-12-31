// The arcade owns account state and checkout. No receipts, user IDs or
// entitlement flags are stored alongside the spider's local progress.
const arcade = new Set(['https://openwebarcade.com', 'https://spider-simulator.openwebarcade.com'])
const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
const sku = 'supporter'
// Only the page around the game may answer it, and only when that is the arcade.
export const fromArcade = (win, e) => e.source === win.parent && (arcade.has(e.origin) || local.test(win.location.origin) && local.test(e.origin))

export function createArcade(win, {onOwnership, onPreview, say = (el, text) => { el.textContent = text }} = {}) {
  const doc = win.document, panel = doc.querySelector('#support'), copy = panel.querySelector('p')
  const wear = doc.querySelector('#tryBadge'), buy = doc.querySelector('#getBadge'), prompt = doc.querySelector('#guestSave')
  const save = doc.querySelector('#saveSpider'), skip = doc.querySelector('#skipSave')
  const end = new AbortController(), {signal} = end
  let request, timer, eligible = false, shown = false, played = false, owned = false, trying = false
  let heard; const told = new Promise(r => { heard = r })
  const post = message => win.parent.postMessage(message, '*')
  const guest = (action, reason) => post({owa: 'save-spider', action, ...(reason && {reason})})
  // Nobody watches a closed row, so only an open one changes its words in motion.
  const tell = text => panel.hidden ? copy.textContent = text : say(copy, text)
  const offer = () => owned ? 'Badge active. Other players see it above your name.'
    : trying ? 'Only you can see this preview. Buy it once to show it in multiplayer. Cosmetic only.'
    : 'Show this badge above your name in multiplayer. One-time purchase, cosmetic only.'
  // The badge on your own spider, on this screen only. The room never hears of it.
  function preview(on) {
    if (on === trying) return
    trying = on
    wear.setAttribute('aria-pressed', on)
    onPreview?.(on)
    if (!owned) tell(offer())
  }
  function purchase(action) {
    clearTimeout(timer)
    request = {owa: 'game-purchase', id: win.crypto.getRandomValues(new Uint32Array(4)).join('-'), action, sku}
    buy.disabled = true
    timer = setTimeout(() => finish(null), 8000)
    post(request)
  }
  function finish(result) {
    clearTimeout(timer)
    heard()
    buy.disabled = false
    if (result?.ok === true && typeof result.owned === 'boolean') {
      owned = result.owned
      onOwnership?.(owned)
      if (owned) preview(false) // the real one is on
      tell(offer())
      wear.hidden = buy.hidden = owned
      panel.hidden = false
    } else if (request.action === 'checkout') {
      tell('Checkout couldn’t open. Try again in a moment.')
    } else {
      preview(false)
      panel.hidden = true
    }
    request = null
  }
  win.addEventListener('message', e => {
    if (!fromArcade(win, e)) return
    const data = e.data
    if (data?.owa === 'save-spider' && typeof data.eligible === 'boolean') eligible = data.eligible
    if (request && data?.owa === 'game-purchase' && data.id === request.id && data.sku === sku) finish(data)
  }, {signal})
  buy.addEventListener('click', () => purchase('checkout'), {signal})
  wear.addEventListener('click', () => preview(!trying), {signal})
  guest('status')

  // The pointer can still be locked during the brief multiplayer death
  // animation. Leave it alone and offer keyboard actions.
  function close() { prompt.hidden = true }
  // My spider covers the offer for a while. It takes no keys nobody can see, and comes back with the menu.
  const covered = () => doc.body?.dataset.screen === 'spider'
  function signup() { if (!prompt.hidden) { close(); guest('signup') } }
  save.addEventListener('click', signup, {signal})
  skip.addEventListener('click', close, {signal})
  prompt.addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation() }, {signal})
  win.addEventListener('keydown', e => {
    if (prompt.hidden || covered() || doc.querySelector('dialog[open]') || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.code === 'KeyG') signup()
    if (e.code === 'KeyL') close()
  }, {signal})
  return {
    // Once the arcade has said for the first time whether the badge is owned, or did not answer.
    told,
    // My spider opens: without a preview from the last time.
    status() {
      preview(false)
      if (request?.action !== 'checkout') purchase('status')
    },
    update(game) {
      if (shown && prompt.hidden) return
      if (game.screen === 'play') played = true
      const died = game.screen === 'play' && game.over && (game.reason === 'swat' || game.reason === 'fight')
      const exiting = played && game.screen === 'menu'
      // The same offer stays open on the results screen, but never across a respawn.
      if (!prompt.hidden && (game.screen === 'over' || game.screen === 'spider')) return
      if (!died && !exiting) { if (!prompt.hidden) close(); return }
      if (shown || !eligible || doc.hidden || doc.querySelector('dialog[open]')) return
      shown = true
      prompt.hidden = false
      guest('shown', died ? 'death' : 'exit')
    },
    dispose() { end.abort(); clearTimeout(timer); close() }
  }
}

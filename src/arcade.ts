import type {Ending, Screen} from './round.ts'

export interface PurchaseRequest {
  owa: 'game-purchase'
  id: string
  action: 'status' | 'checkout'
  sku: string
}
export interface SaveRequest {
  owa: 'save-spider'
  action: 'status' | 'shown' | 'signup'
  reason?: 'death' | 'exit'
}
export interface PurchaseReply {
  owa: 'game-purchase'
  id: string
  sku: string
  ok?: boolean
  owned?: boolean
}
export interface SaveReply {
  owa: 'save-spider'
  eligible?: boolean
}
export interface ArcadeParent {
  postMessage(message: PurchaseRequest | SaveRequest, origin: string): void
}
export interface ArcadeFrame {
  parent: {postMessage(message: {owa: string}, origin: string): void}
  location: Pick<Location, 'origin'>
}
export interface ArcadeWindow extends ArcadeFrame {
  parent: ArcadeParent
  document: Pick<Document, 'querySelector' | 'hidden'> & {body?: HTMLElement}
  crypto: Pick<Crypto, 'getRandomValues'>
  addEventListener: Window['addEventListener']
}
export interface SupporterBadge {
  onOwnership?: (owned: boolean) => void
  onPreview?: (on: boolean) => void
  say?: (el: HTMLElement, text: string) => void
}
interface Moment {
  screen: Screen
  over?: number
  reason?: Ending
}

const arcade = new Set(['https://openwebarcade.com', 'https://spider-simulator.openwebarcade.com'])
const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
const sku = 'supporter'
export const fromArcade = (win: ArcadeFrame, e: Pick<MessageEvent, 'source' | 'origin'>) =>
  e.source === win.parent && (arcade.has(e.origin) || (local.test(win.location.origin) && local.test(e.origin)))

export function createArcade(
  win: ArcadeWindow,
  {
    onOwnership,
    onPreview,
    say = (el, text) => {
      el.textContent = text
    },
  }: SupporterBadge = {},
) {
  const doc = win.document,
    panel = doc.querySelector<HTMLElement>('#support')!,
    copy = panel.querySelector('p')!
  const wear = doc.querySelector<HTMLButtonElement>('#tryBadge')!,
    buy = doc.querySelector<HTMLButtonElement>('#getBadge')!,
    prompt = doc.querySelector<HTMLElement>('#guestSave')!
  const save = doc.querySelector<HTMLButtonElement>('#saveSpider')!,
    skip = doc.querySelector<HTMLButtonElement>('#skipSave')!
  const end = new AbortController(),
    {signal} = end
  let request: PurchaseRequest | null | undefined,
    timer: ReturnType<typeof setTimeout> | undefined,
    eligible = false,
    shown = false,
    played = false,
    owned = false,
    trying = false
  let heard: () => void
  const told = new Promise<void>(r => {
    heard = r
  })
  const post = (message: PurchaseRequest | SaveRequest) => win.parent.postMessage(message, '*')
  const guest = (action: SaveRequest['action'], reason?: SaveRequest['reason']) =>
    post({owa: 'save-spider', action, ...(reason && {reason})})
  const tell = (text: string) => (panel.hidden ? (copy.textContent = text) : say(copy, text))
  const offer = () =>
    owned
      ? 'Badge active. Other players see it above your name.'
      : trying
        ? 'Only you can see this preview. Buy it once to show it in multiplayer. Cosmetic only.'
        : 'Show this badge above your name in multiplayer. One-time purchase, cosmetic only.'
  function preview(on: boolean) {
    if (on === trying) return
    trying = on
    wear.setAttribute('aria-pressed', on)
    onPreview?.(on)
    if (!owned) tell(offer())
  }
  function purchase(action: PurchaseRequest['action']) {
    clearTimeout(timer)
    request = {owa: 'game-purchase', id: win.crypto.getRandomValues(new Uint32Array(4)).join('-'), action, sku}
    buy.disabled = true
    timer = setTimeout(() => finish(null), 8000)
    post(request)
  }
  function finish(result: PurchaseReply | null) {
    clearTimeout(timer)
    heard()
    buy.disabled = false
    if (result?.ok === true && typeof result.owned === 'boolean') {
      owned = result.owned
      onOwnership?.(owned)
      if (owned) preview(false)
      tell(offer())
      wear.hidden = buy.hidden = owned
      panel.hidden = false
    } else if (request!.action === 'checkout') {
      tell('Checkout couldn’t open. Try again in a moment.')
    } else {
      preview(false)
      panel.hidden = true
    }
    request = null
  }
  win.addEventListener(
    'message',
    e => {
      if (!fromArcade(win, e)) return
      const data = e.data as PurchaseReply | SaveReply | null | undefined
      if (data?.owa === 'save-spider' && typeof data.eligible === 'boolean') eligible = data.eligible
      if (request && data?.owa === 'game-purchase' && data.id === request.id && data.sku === sku) finish(data)
    },
    {signal},
  )
  buy.addEventListener('click', () => purchase('checkout'), {signal})
  wear.addEventListener('click', () => preview(!trying), {signal})
  guest('status')

  function close() {
    prompt.hidden = true
  }
  const covered = () => doc.body?.dataset.screen === 'spider'
  function signup() {
    if (!prompt.hidden) {
      close()
      guest('signup')
    }
  }
  save.addEventListener('click', signup, {signal})
  skip.addEventListener('click', close, {signal})
  prompt.addEventListener(
    'keydown',
    e => {
      if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation()
    },
    {signal},
  )
  win.addEventListener(
    'keydown',
    e => {
      if (
        prompt.hidden ||
        covered() ||
        doc.querySelector('dialog[open]') ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey
      )
        return
      if (e.code === 'KeyG') signup()
      if (e.code === 'KeyL') close()
    },
    {signal},
  )
  return {
    told,
    status() {
      preview(false)
      if (request?.action !== 'checkout') purchase('status')
    },
    update(game: Moment) {
      if (shown && prompt.hidden) return
      if (game.screen === 'play') played = true
      const died = game.screen === 'play' && game.over && (game.reason === 'swat' || game.reason === 'fight')
      const exiting = played && game.screen === 'menu'
      if (!prompt.hidden && (game.screen === 'over' || game.screen === 'spider')) return
      if (!died && !exiting) {
        if (!prompt.hidden) close()
        return
      }
      if (shown || !eligible || doc.hidden || doc.querySelector('dialog[open]')) return
      shown = true
      prompt.hidden = false
      guest('shown', died ? 'death' : 'exit')
    },
    dispose() {
      end.abort()
      clearTimeout(timer)
      close()
    },
  }
}

export type Arcade = ReturnType<typeof createArcade>

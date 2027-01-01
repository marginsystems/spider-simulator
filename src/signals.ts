import type {Audio} from './audio.ts'
import type {Game} from './round.ts'

type Signal = [word: string, path: string]
const signals: Signal[] = [
  [
    'Wave',
    '<path d="M6 12 4 9a1.4 1.4 0 0 0-2 2l4 7a7.5 7.5 0 0 0 13-6l-2-6a1.5 1.5 0 0 0-3 1l.4 2L11 3a1.4 1.4 0 0 0-2.5 1.4l3 6L7 5a1.35 1.35 0 0 0-2 1.8l4 6M18 2q3 1 4 5M2 17l2 4"/>',
  ],
  [
    'Love',
    '<path fill="currentColor" d="M12 21C10 18 2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-8 10-10 13Z"/>',
  ],
  ['Duel?', '<path d="m4 20 5-5m-5-1 6 6m-2-4 1-4L18 3h3v3l-9 9-4 1Zm12 4-6-6m0 6 6-6M7 10 3 6V3h3l4 4"/>'],
  ['Good game', '<path d="M10 7a5 5 0 0 0-8 4v2a5 5 0 0 0 8 4v-5H7m15-5a5 5 0 0 0-8 4v2a5 5 0 0 0 8 4v-5h-3"/>'],
]
const drawing = (path: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`
const visible = new WeakMap<Element, number>()
export function showSignal(tag: Element, n: number) {
  if ((visible.get(tag) || 0) === n) return
  tag.querySelector('.signal')?.remove()
  visible.set(tag, n)
  if (!signals[n - 1]) return
  const [word, path] = signals[n - 1],
    bubble = document.createElement('span')
  bubble.className = 'signal'
  bubble.innerHTML = drawing(path) + word
  tag.append(bubble)
}

export function createSignals(
  game: Pick<Game, 'over' | 'screen' | 'wave' | 'signal'>,
  shared: () => boolean,
  audio?: Pick<Audio, 'play'>,
) {
  const tray = document.querySelector('#signals')!,
    mine = document.querySelector('#mySignal')!
  let until = 0,
    next = 0
  function send(n: number) {
    if (game.over || game.screen !== 'play' || !signals[n - 1]) return
    if (!shared()) {
      if (n === 1) game.wave = 1.8
      return
    }
    const now = performance.now()
    if (now < next) return
    until = now + 2200
    next = now + 2600
    game.signal = n
    if (n === 1 || n === 4) game.wave = 1.8
    showSignal(mine, n)
    tray.children[n - 1].classList.add('lit')
    audio?.play('emote', n)
  }
  signals.forEach(([word, path], i) => {
    const button = document.createElement('button')
    button.title = word + ' (' + (i + 1) + ')'
    button.setAttribute('aria-label', word)
    button.innerHTML = drawing(path) + `<kbd>${i + 1}</kbd>`
    button.addEventListener('pointerdown', e => {
      e.preventDefault()
      send(i + 1)
    })
    button.onclick = e => {
      if (!e.detail) send(i + 1)
    }
    tray.append(button)
  })
  function update() {
    if (game.signal && (game.screen !== 'play' || game.over || !shared() || performance.now() >= until)) {
      tray.children[game.signal - 1].classList.remove('lit')
      game.signal = 0
      showSignal(mine, 0)
    }
  }
  return {send, update}
}

export type Signals = ReturnType<typeof createSignals>

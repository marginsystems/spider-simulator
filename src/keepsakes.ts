import {companion, firsts, marks, nickname} from './companion.ts'
import {swatch} from './swatch.ts'
import type {Game} from './round.ts'
import './keepsakes.css'

interface KeepsakesOptions {
  game: Pick<Game, 'coat' | 'cheer'>
  onEvent: (kind: 'named') => void
  openNest: () => void
}

const suggestions = [
  'Mochi',
  'Pebble',
  'Miso',
  'Fern',
  'Bramble',
  'Peach',
  'Ziggy',
  'Clove',
  'Button',
  'Maple',
  'Fig',
  'Pepper',
]
const patterns = [
  '',
  '<path d="m32 37 6 8-6 8-6-8Z" fill="#ffc24c"/>',
  '<g fill="#49eadf"><circle cx="27" cy="42" r="3.2"/><circle cx="37" cy="42" r="3.2"/><circle cx="32" cy="50" r="3.2"/></g>',
  '<path d="M32 52C14 40 27 34 32 41C37 34 50 40 32 52" fill="#ff6486"/>',
]

export const petSwatch = (coat: number, mark: number, wave?: boolean) =>
  swatch(coat, wave).replace('</svg>', patterns[mark] + '</svg>')
export function createKeepsakes({game, onEvent, openNest}: KeepsakesOptions) {
  const pet = companion(),
    get = (id: string) => document.getElementById(id)!
  const dialog = get('naming') as HTMLDialogElement,
    field = get('petName') as HTMLInputElement,
    options = get('markings'),
    edit = get('petEdit')
  let preview: number,
    next = Math.floor(Math.random() * suggestions.length)
  const choose = (n: number) => {
    preview = n
    for (const [i, button] of buttons.entries()) button.setAttribute('aria-pressed', i === n)
  }
  const buttons: HTMLButtonElement[] = marks.map((word, i) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.onclick = () => choose(i)
    button.textContent = word
    options.append(button)
    return button
  })
  function draw() {
    edit.querySelector('strong')!.textContent = pet.name || 'Name your spider'
    edit.querySelector('small')!.textContent = pet.personality + ' · Edit'
    get('petStatus').textContent = pet.saved ? '' : 'Storage unavailable. Changes last for this visit.'
    const list = get('memories').querySelector('ol')!
    get('memories').hidden = !pet.history.length
    list.replaceChildren(
      ...pet.history.map(([key, date]) => {
        const item = document.createElement('li'),
          time = document.createElement('time')
        item.textContent = firsts[key]
        time.textContent = new Date(date).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})
        item.append(time)
        return item
      }),
    )
  }
  function open() {
    if (document.querySelector('dialog[open]:not(#silkNest)')) return
    field.value = pet.name
    for (const [i, button] of buttons.entries()) {
      button.replaceChildren(marks[i])
      button.insertAdjacentHTML('afterbegin', petSwatch(game.coat, i))
    }
    choose(pet.mark)
    dialog.showModal()
    dialog.scrollTop = 0
  }
  get('suggestName').onclick = () => {
    if (field.value === suggestions[next]) next = (next + 1) % suggestions.length
    field.value = suggestions[next]
    next = (next + 1) % suggestions.length
    field.setCustomValidity('')
  }
  for (const event of ['pointerdown', 'keydown', 'wheel']) dialog.addEventListener(event, e => e.stopPropagation())
  field.oninput = () => field.setCustomValidity('')
  dialog.onclose = () => field.setCustomValidity('')
  get('nameBack').onclick = () => dialog.close()
  get('petForm').onsubmit = e => {
    e.preventDefault()
    const value = nickname(field.value)
    if (field.value.trim() && !value) {
      field.setCustomValidity('Try a name with letters or numbers.')
      field.reportValidity()
      return
    }
    const renamed = value && pet.name !== value
    pet.choose(value, preview)
    if (renamed) onEvent('named')
    draw()
    dialog.close()
    game.cheer = 1.7
  }
  edit.onclick = open
  get('petNest').onclick = openNest
  function refresh() {
    pet.refresh()
    draw()
  }
  addEventListener('storage', refresh)
  draw()
  return {
    pet,
    draw,
    open,
    get editing() {
      return dialog.open
    },
    dispose() {
      removeEventListener('storage', refresh)
      dialog.close()
    },
  }
}

export type Keepsakes = ReturnType<typeof createKeepsakes>

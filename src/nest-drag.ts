import {piece} from './nest-art.ts'

interface Hand {
  button: HTMLButtonElement
  id: number
  from?: number
  places: number[]
  pointer: number
  x: number
  y: number
  target?: HTMLButtonElement
}
export type Place = (index: number, next: number, places: number[], from?: number) => void

export function nestDrag(
  panel: HTMLDialogElement,
  buttons: HTMLButtonElement[],
  pieces: (HTMLButtonElement | null)[],
  book: {readonly places: number[]},
  place: Place,
) {
  const ghost = document.createElement('div')
  ghost.className = 'nestCarry'
  ghost.hidden = true
  panel.append(ghost)
  let hand: Hand | null | undefined,
    suppress = false

  function reset() {
    if (!hand) return
    suppress = true
    ghost.hidden = true
    hand.button.classList.remove('carrying')
    hand.target?.classList.remove('target')
    hand = null
  }
  function hit(x: number, y: number) {
    if (!document.elementFromPoint(x, y)?.closest('.nestWeb')) return
    return buttons.find(button => {
      const r = button.getBoundingClientRect()
      return Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) <= Math.max(25, r.width / 2 + 3)
    })
  }
  panel.addEventListener('pointerdown', e => {
    if (hand || !e.isPrimary) return reset()
    suppress = false
    if (e.button) return
    const button = (e.target as Element).closest('button')
    if (!button) return
    const places = book.places,
      index = buttons.indexOf(button)
    const from = index >= 0 ? index : undefined
    const id = from === undefined ? pieces.indexOf(button) : places[from]
    if (id <= 0) return
    button.setPointerCapture(e.pointerId)
    hand = {button, id, from, places, pointer: e.pointerId, x: e.clientX, y: e.clientY}
  })
  panel.addEventListener('pointermove', e => {
    if (hand?.pointer !== e.pointerId) return
    const {clientX: x, clientY: y} = e
    if (ghost.hidden) {
      if (Math.hypot(x - hand.x, y - hand.y) < 7) return
      ghost.innerHTML = piece(hand.id)
      ghost.hidden = false
      hand.button.classList.add('carrying')
    }
    ghost.style.left = x + 'px'
    ghost.style.top = y - (e.pointerType === 'touch' ? 32 : 0) + 'px'
    const target = hit(x, y)
    if (target !== hand.target) {
      hand.target?.classList.remove('target')
      target?.classList.add('target')
      hand.target = target
    }
  })
  panel.addEventListener('pointerup', e => {
    if (hand?.pointer !== e.pointerId) return
    if (ghost.hidden) {
      hand = null
      return
    }
    const {from, id, places} = hand
    const to = buttons.indexOf(hit(e.clientX, e.clientY)!)
    reset()
    if (to >= 0 && places[to] !== id) place(to, id, places, from)
  })
  panel.addEventListener(
    'click',
    e => {
      if (suppress && e.detail) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
    true,
  )
  for (const event of ['lostpointercapture', 'pointercancel'] as const) {
    panel.addEventListener(event, e => {
      if (hand?.pointer === e.pointerId) reset()
    })
  }
  panel.addEventListener('keydown', e => {
    if (!hand) return
    if (e.key === 'Escape') e.preventDefault()
    reset()
  })
  for (const event of ['close', 'scroll']) panel.addEventListener(event, reset)
  window.addEventListener('blur', reset)
  window.addEventListener('resize', reset)
  return () => {
    reset()
    window.removeEventListener('blur', reset)
    window.removeEventListener('resize', reset)
  }
}

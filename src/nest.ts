import {createNestBook, treasures, NEST_KEY} from './nest-book.ts'
import {canopy, knots, piece} from './nest-art.ts'
import {nestDrag} from './nest-drag.ts'
import {untilNext} from './journal.ts'
import type {NestBook} from './nest-book.ts'
import './nest.css'

interface NestOptions {
  name: () => string
  portrait: () => string
  onEvent: (kind: 'decorated' | 'nest' | 'mission', treasure?: string) => void
  visit: () => void
  edit: () => void
  chime: () => void
}

const routes = ['Quick', 'Explore', 'Challenge']
const knotNames = ['Top left', 'Top centre', 'Top right', 'Bottom left', 'Bottom centre', 'Bottom right']

export function createNest({name, portrait, onEvent, visit, edit, chime}: NestOptions) {
  const book = createNestBook(),
    panel = document.createElement('dialog')
  panel.id = 'silkNest'
  panel.setAttribute('aria-labelledby', 'nestTitle')
  panel.innerHTML = `<header><h2 id="nestTitle"><span></span> <em>nest</em></h2>
      <button class="nestEdit" title="Name and markings" aria-label="Name and markings">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
          <path d="M4 15 15 4a3.53 3.53 0 0 1 5 5L9 20l-6 1ZM13 6l5 5"/>
        </svg><span></span>
      </button>
      <button class="nestBack" autofocus>Back</button></header>
    <div class="nestBody">
      <section aria-label="Decorate your nest">
        <div class="nestWeb">${canopy}</div>
        <div class="nestShelf"><p role="status" class="nestHelp"></p><b></b></div>
        <div class="nestTray" aria-label="Treasures" role="group"></div>
      </section>
      <section aria-label="Daily missions">
        <h3>Daily missions <b></b></h3>
        <div class="nestList"></div>
        <p class="nestNext"></p>
      </section>
    </div>`
  document.body.append(panel)
  const find = (s: string) => panel.querySelector<HTMLElement>(s)!
  const web = find('.nestWeb'),
    help = find('.nestHelp'),
    tray = find('.nestTray')
  const back = find('.nestBack'),
    host = document.createElement('button')
  const hint = document.getElementById('dailyHint')!,
    shortcut = document.getElementById('nestShortcut')!
  const offer = document.getElementById('nestFind')!,
    journal = document.querySelector('#petNest small')!
  let resume: (() => void) | null | undefined,
    offered = 0,
    chosen = 0,
    timer: ReturnType<typeof setInterval> | undefined,
    placing = false
  hint.onclick = shortcut.onclick = visit
  offer.onpointerdown = e => {
    if (e.pointerType !== 'mouse' && !e.button) {
      e.preventDefault()
      visit()
    }
  }
  offer.onclick = () => {
    if (!offer.hidden) visit()
  }
  find('.nestEdit').onclick = edit
  back.onclick = () => {
    panel.close()
    if (resume) {
      back.blur()
      resume()
    }
  }
  for (const event of ['keydown', 'pointerdown', 'wheel'] as const)
    panel.addEventListener(event, e => {
      if (panel.open) e.stopPropagation()
    })
  function react(knot?: HTMLButtonElement) {
    chime()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const leg = host.querySelector('.foreleg')
    leg?.getAnimations().forEach(animation => animation.cancel())
    leg?.animate([{rotate: '0deg'}, {rotate: '-24deg'}, {rotate: '15deg'}, {rotate: '-20deg'}, {rotate: '0deg'}], 650)
    const heart = document.createElement('span')
    heart.className = 'nestHeart'
    heart.setAttribute('aria-hidden', 'true')
    heart.textContent = '♥'
    host.append(heart)
    const rise = heart.animate(
      [
        {opacity: 0, transform: 'translateY(8px)'},
        {opacity: 1, offset: 0.28},
        {opacity: 0, transform: 'translateY(-24px)'},
      ],
      870,
    )
    rise.onfinish = () => heart.remove()
    knot?.animate([{scale: 0.86}, {scale: 1.12}, {scale: 1}], 360)
  }
  async function place(index: number, next: number, places: number[], from?: number) {
    if (placing || !panel.open) return
    placing = true
    const old = places[index]
    let change: Awaited<ReturnType<NestBook['place']>>
    try {
      change = await book.place(index, next, {from, expected: old})
    } finally {
      placing = false
    }
    if (!panel.isConnected) return
    if (change === 'hung') onEvent('decorated')
    links()
    if (!panel.open) return
    if (change) chosen = 0
    arrange()
    if (!change) help.textContent = 'The web changed. Try again.'
    else if (next) {
      help.textContent =
        change === 'swapped'
          ? treasures[next] + ' swapped with ' + treasures[old] + '.'
          : treasures[next] + ' ' + change + '. Tap to put away.'
      react(buttons[index])
    } else help.textContent = treasures[old] + ' put away.'
    nextTime()
  }
  const buttons = knots.map(([x, y], i) => {
    const button = document.createElement('button')
    button.className = 'nestKnot'
    button.style.left = x + '%'
    button.style.top = y + '%'
    button.onclick = () => {
      const places = book.places,
        old = places[i],
        next = chosen === old ? 0 : chosen
      if (!next && !old) {
        help.textContent = 'Choose a treasure below, then tap a knot.'
        tray.querySelector<HTMLButtonElement>('button:not([hidden])')?.focus()
        return
      }
      void place(i, next, places)
    }
    web.append(button)
    return button
  })
  host.className = 'nestHost'
  host.onclick = () => {
    help.textContent = (name() || 'Your spider') + ' waves back!'
    react()
  }
  web.append(host)
  const pieces = treasures.map((label, id) => {
    if (!id) return null
    const button = document.createElement('button')
    button.innerHTML = piece(id) + '<small></small><i aria-hidden="true">New</i>'
    button.onclick = () => {
      chosen = chosen === id ? 0 : id
      arrange()
      if (chosen && web.getBoundingClientRect().top < find('header').getBoundingClientRect().bottom - 1) {
        panel.scrollTop = 0
      }
    }
    tray.append(button)
    return button
  })
  const stopDrag = nestDrag(panel, buttons, pieces, book, place)
  function arrange() {
    const places = book.places,
      fresh = book.fresh
    if (!book.copies(chosen)) chosen = 0
    for (const [i, button] of buttons.entries()) {
      const id = places[i],
        move = chosen && chosen !== id
      button.innerHTML = id ? piece(id) : '<span aria-hidden="true">+</span>'
      button.classList.toggle('filled', !!id)
      const action = move
        ? 'Hang ' + treasures[chosen] + (id ? ' instead of ' + treasures[id] : '')
        : id
          ? 'Put away ' + treasures[id]
          : 'Empty knot'
      button.setAttribute('aria-label', knotNames[i] + ' · ' + action)
    }
    web.classList.toggle('choosing', !!chosen)
    pieces.forEach((button, id) => {
      if (!button) return
      const n = book.copies(id)
      button.hidden = !n
      const recent = fresh.includes(id)
      button.classList.toggle('new', recent)
      button.title = treasures[id]
      button.setAttribute(
        'aria-label',
        treasures[id] + (n > 1 ? ', ' + n + ' collected' : '') + (recent ? ', new' : ''),
      )
      button.setAttribute('aria-pressed', chosen === id)
      button.querySelector('small')!.textContent = n > 1 ? '×' + n : ''
    })
    const kinds = pieces.filter(b => b && !b.hidden).length
    find('.nestShelf b').textContent = kinds + '/' + (treasures.length - 1) + ' collected'
    help.textContent = chosen
      ? treasures[chosen] + (places.every(Boolean) ? ' · Tap to replace a piece.' : ' · Tap a knot to hang it.')
      : places.some(Boolean)
        ? 'Drag to move. Tap to put away.'
        : 'Drag a treasure or tap it, then a knot.'
  }
  const missions = routes.map(label => {
    const row = document.createElement('div')
    row.innerHTML =
      '<span></span><div><small>' +
      label +
      ' · <b></b></small><strong></strong><div class="bar"><i></i></div></div><b></b>'
    find('.nestList').append(row)
    return row
  })
  function nextTime() {
    find('.nestNext').textContent = book.saved
      ? 'New missions in ' + untilNext(Date.now()) + '. Treasures stay with you.'
      : 'Storage unavailable. Your nest may be lost on reload.'
  }
  function line() {
    const next = book.routes.find(route => !route.complete)
    return next ? next.task + ' · ' + next.value + '/' + next.goal : 'All 3 missions complete'
  }
  function links() {
    const id = book.fresh[0]
    journal.textContent = book.missions + '/3 missions' + (id ? ' · New' : '')
    hint.textContent = 'Silk nest · ' + (id ? 'Hang ' + treasures[id] : line()) + '  ›'
    shortcut.classList.toggle('new', !!id)
    shortcut.querySelector('span')!.innerHTML = id ? piece(id) : ''
    shortcut.title = id ? 'Hang ' + treasures[id] + ' (N)' : 'Silk nest (N)'
    if (!book.fresh.includes(offered)) offered = 0
    offer.hidden = !offered
    if (offered) {
      offer.querySelector('span')!.innerHTML = piece(offered)
      offer.setAttribute('aria-label', 'Nest · Hang ' + treasures[offered])
    }
  }
  function refresh(select = false) {
    book.refresh()
    links()
    if (!panel.open) return
    if (select) chosen = book.fresh[0] || 0
    const called = name()
    const label = document.createElement('bdi')
    label.textContent = called || 'My'
    find('#nestTitle span').replaceChildren(label, called ? '’s' : '')
    panel.classList.toggle('longName', called.length > 7)
    find('.nestEdit span').textContent = called ? 'Edit' : 'Name'
    host.innerHTML = portrait()
    host.setAttribute('aria-label', 'Wave to ' + (called || 'your spider'))
    arrange()
    find('h3 b').textContent = book.missions + ' / 3'
    book.routes.forEach(({task, goal, value, complete, prize}, i) => {
      const row = missions[i]
      row.classList.toggle('earned', complete)
      ;(row.firstChild as HTMLElement).innerHTML = piece(prize)
      row.querySelector('small b')!.textContent = treasures[prize]
      row.querySelector('strong')!.textContent = task
      row.querySelector('i')!.style.transform = 'scaleX(' + value / goal + ')'
      row.lastChild!.textContent = complete ? '✓' : value + ' / ' + goal
      ;(row.lastChild as HTMLElement).setAttribute('aria-label', complete ? 'Earned' : value + ' of ' + goal)
    })
    nextTime()
  }
  const changed = (e: StorageEvent) => {
    if (!e.key || e.key === NEST_KEY) refresh()
  }
  window.addEventListener('storage', changed)
  panel.onclose = () => {
    if (!panel.open) clearInterval(timer)
  }
  return {
    open(again?: (() => void) | null) {
      if (panel.open) return
      resume = again
      offered = 0
      back.textContent = resume ? 'Resume' : 'Back'
      panel.showModal()
      refresh(true)
      panel.scrollTop = 0
      clearInterval(timer)
      timer = setInterval(() => (Math.floor(Date.now() / 86400000) !== book.day ? refresh() : nextTime()), 15000)
      onEvent('nest')
    },
    async record(kind: string) {
      const prizes = await book.record(kind)
      if (!panel.isConnected) return
      for (const id of prizes) onEvent('mission', treasures[id])
      if (panel.open) refresh(!chosen && !!prizes.length)
      else if (prizes.length) {
        offered = prizes[0]
        links()
      }
    },
    refresh,
    get isOpen() {
      return panel.open
    },
    get missions() {
      return book.missions
    },
    get treasures() {
      return book.total
    },
    get line() {
      return line()
    },
    dispose() {
      clearInterval(timer)
      stopDrag()
      hint.onclick = shortcut.onclick = offer.onclick = offer.onpointerdown = null
      window.removeEventListener('storage', changed)
      panel.remove()
    },
  }
}

export type Nest = ReturnType<typeof createNest>

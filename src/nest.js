import {createNestBook, treasures, NEST_KEY} from './nest-book.js'
import {canopy, knots, piece} from './nest-art.js'
import {REMIX} from './remix.config.js'
import {swatch} from './swatch.js'
import {untilNext} from './journal.js'
import './nest.css'

const routes = ['Quick', 'Explore', 'Challenge']
const knotNames = ['Top left', 'Top centre', 'Top right', 'Bottom left', 'Bottom centre', 'Bottom right']

// Opened over a menu. Touch and keyboard use the same two choices, no drag required.
export function createNest({name = () => '', coat = () => 0, portrait = () => swatch(coat()), onEvent = () => {}} = {}) {
  const book = createNestBook(), panel = document.createElement('dialog')
  panel.id = 'silkNest'
  panel.setAttribute('aria-labelledby', 'nestTitle')
  panel.innerHTML = `<header><h2 id="nestTitle"><span></span> <em>nest</em></h2><button autofocus>Back</button></header>
    <div class="nestBody">
      <section aria-label="Decorate your nest">
        <div class="nestWeb">${canopy}<div class="nestHost"></div></div>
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
  const find = s => panel.querySelector(s)
  const web = find('.nestWeb'), help = find('.nestHelp'), tray = find('.nestTray')
  const back = find('header button')
  back.onclick = () => panel.close()
  // Leave Escape to the native dialog. Turning the spider and the game shortcuts
  // listen on the window, including while a profile is behind us.
  for (const event of ['keydown', 'pointerdown', 'wheel']) panel.addEventListener(event, e => e.stopPropagation())
  let chosen = 0, timer
  const buttons = knots.map(([x, y], i) => {
    const button = document.createElement('button')
    button.style.left = x + '%'
    button.style.top = y + '%'
    button.onclick = () => {
      const old = book.places[i], next = chosen === old ? 0 : chosen
      if (!next && !old) {
        help.textContent = 'Choose a treasure below, then tap a knot.'
        tray.querySelector('button:not([hidden])')?.focus()
        return
      }
      if (book.place(i, next)) {
        chosen = 0
        arrange()
        help.textContent = next ? treasures[next] + ' hung. Tap it to put it away.' : treasures[old] + ' returned to your collection.'
        if (next) onEvent('decorated')
      }
      nextTime()
    }
    web.append(button)
    return button
  })
  const pieces = treasures.map((label, id) => {
    if (!id) return null
    const button = document.createElement('button')
    button.innerHTML = piece(id) + '<small></small>'
    button.onclick = () => {
      chosen = chosen === id ? 0 : id
      arrange()
    }
    tray.append(button)
    return button
  })
  function arrange() {
    const places = book.places
    if (!book.copies(chosen)) chosen = 0
    for (const [i, button] of buttons.entries()) {
      const id = places[i], move = chosen && chosen !== id
      button.innerHTML = id ? piece(id) : '<span aria-hidden="true">+</span>'
      button.classList.toggle('filled', !!id)
      const action = move ? 'Hang ' + treasures[chosen] + (id ? ' instead of ' + treasures[id] : '') : id ? 'Put away ' + treasures[id] : 'Empty knot'
      button.setAttribute('aria-label', knotNames[i] + ' · ' + action)
    }
    web.classList.toggle('choosing', !!chosen)
    pieces.forEach((button, id) => {
      if (!button) return
      const n = book.copies(id)
      button.hidden = !n
      button.title = treasures[id]
      button.setAttribute('aria-label', treasures[id] + (n > 1 ? ', ' + n + ' collected' : ''))
      button.setAttribute('aria-pressed', chosen === id)
      button.querySelector('small').textContent = n > 1 ? '×' + n : ''
    })
    const kinds = pieces.filter(b => b && !b.hidden).length
    find('.nestShelf b').textContent = kinds + ' / ' + (treasures.length - 1) + ' collected'
    help.textContent = chosen ? treasures[chosen] + ' · Tap a knot to hang it.' :
      places.some(Boolean) ? 'Tap a hanging treasure to put it away.' : 'Pick a treasure below, then tap any knot.'
  }
  const missions = routes.map(label => {
    const row = document.createElement('div')
    row.innerHTML = '<span></span><div><small>' + label + ' · <b></b></small><strong></strong><div class="bar"><i></i></div></div><b></b>'
    find('.nestList').append(row)
    return row
  })
  function nextTime() {
    find('.nestNext').textContent = book.saved ? 'New missions in ' + untilNext(Date.now()) + '. Treasures stay with you.' :
      'Storage unavailable. Your nest may be lost on reload.'
  }
  function refresh() {
    book.refresh()
    if (!panel.open) return
    const called = name()
    find('#nestTitle span').textContent = called ? called + '’s' : 'My'
    find('.nestHost').innerHTML = portrait()
    arrange()
    find('h3 b').textContent = book.missions + ' / 3'
    book.routes.forEach(({task, goal, value, complete, prize}, i) => {
      const row = missions[i]
      row.classList.toggle('earned', complete)
      row.firstChild.innerHTML = piece(prize)
      row.querySelector('small b').textContent = treasures[prize]
      row.querySelector('strong').textContent = task + (i === 2 && REMIX.openKitchen ? ' or snare ' + REMIX.texts.prey[0] + ' on silk' : '')
      row.querySelector('i').style.transform = 'scaleX(' + value / goal + ')'
      row.lastChild.textContent = complete ? '✓' : value + ' / ' + goal
      row.lastChild.setAttribute('aria-label', complete ? 'Earned' : value + ' of ' + goal)
    })
    nextTime()
  }
  const changed = e => { if (!e.key || e.key === NEST_KEY) refresh() }
  window.addEventListener('storage', changed)
  panel.onclose = () => { if (!panel.open) clearInterval(timer) }
  return {
    open() {
      if (panel.open) return
      chosen = 0
      panel.showModal()
      refresh()
      panel.scrollTop = 0
      clearInterval(timer)
      timer = setInterval(() => Math.floor(Date.now() / 86400000) !== book.day ? refresh() : nextTime(), 15000)
      onEvent('nest')
    },
    record(kind) {
      const prizes = book.record(kind)
      for (const id of prizes) onEvent('mission', treasures[id])
      if (panel.open) refresh()
    },
    refresh,
    get isOpen() { return panel.open },
    get missions() { return book.missions },
    get treasures() { return book.total },
    get line() {
      const next = book.routes.find(route => !route.complete)
      return next ? next.task + ' · ' + next.value + '/' + next.goal : 'All 3 missions complete'
    },
    dispose() {
      clearInterval(timer)
      window.removeEventListener('storage', changed)
      panel.remove()
    }
  }
}

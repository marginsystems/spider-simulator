import {$} from './hud.js'
import {coat} from './coats.js'
import {createTrials, trialFor, trials} from './trials.js'
import {swatch} from './swatch.js'
import {REMIX} from './remix.config.js'

const name = n => n ? coat(n).name : 'Original coat'
const progress = (t, v) => (['combo', 'score', 'haul', 'jump', 'height'].includes(t.key) ? 'Best ' : '') + v + ' / ' + t.goal
const shortcut = matchMedia('(pointer:coarse)').matches ? 'Pause to wear it' : 'Press C to try it on'

export function createCollection({game, screen, pause, notes, best}) {
  const button = $('#collection'), rack = $('#swatches'), action = $('#choose'), tracker = $('#tracker')
  const book = createTrials({notes, best, changed})
  const rewards = []
  let from, preview, latest, remaining = 0
  const buttons = trials.map(({coat: n}) => {
    const b = document.createElement('button')
    b.innerHTML = swatch(n)
    b.onclick = () => select(n)
    rack.append(b)
    return b
  })
  function count() {
    $('#owned').textContent = book.total + '/' + trials.length
    button.setAttribute('aria-label', 'Coats · ' + book.total + ' of ' + trials.length + ' earned')
    $('#worn').innerHTML = swatch(book.worn)
    game.coat = book.worn || REMIX.spider.coat
  }
  count()
  function select(n) {
    preview = n
    const t = trialFor(n), earned = book.earned(n), worn = book.worn === n, active = book.focus()
    $('#coatCount').textContent = 'Coats  ·  ' + book.total + ' of ' + trials.length + ' earned'
    $('#species').textContent = name(n)
    $('#latin').textContent = n ? coat(n).latin : 'Your first spider'
    $('#task').textContent = earned ? worn ? 'Wearing now' : 'Ready to wear' : t.task
    $('#progress').textContent = earned ? '✓' : progress(t, book.value(t))
    $('#threadBar i').style.transform = 'scaleX(' + (earned ? 1 : book.value(t) / t.goal) + ')'
    $('#tip').textContent = !earned ? t.tip : !n ? 'Your own markings, just as you started.' : 'Earned · ' + (t.key === 'score' ? '1,500 points or a duel win' : t.task)
    action.textContent = earned ? worn ? 'Wearing' : 'Wear coat' : t === active ? 'Tracking' : 'Track goal'
    action.disabled = earned ? worn : t === active
    buttons.forEach((b, i) => {
      const trial = trials[i], k = trial.coat, have = book.earned(k)
      b.classList.toggle('locked', !have)
      b.classList.toggle('equipped', book.worn === k)
      b.classList.toggle('tracked', active === trial)
      b.setAttribute('aria-pressed', k === n)
      b.title = name(k) + ' · ' + (have ? book.worn === k ? 'Wearing' : 'Earned' : trial.task)
      b.setAttribute('aria-label', b.title)
    })
    $('#original').setAttribute('aria-pressed', n === 0)
  }
  function toggle() {
    if (game.screen === 'coats') {
      screen(from)
      return
    }
    if (button.disabled || game.screen === 'notes') return
    if (game.screen === 'play') pause()
    if (!['pause', 'menu', 'over'].includes(game.screen)) return
    from = game.screen
    screen('coats')
    select(rewards[0]?.coat ?? latest ?? book.focus()?.coat ?? book.worn)
    rewards.length = remaining = 0
    latest = undefined
    button.classList.remove('new')
  }
  button.onclick = $('#return').onclick = toggle
  $('#original').onclick = () => select(0)
  action.onclick = () => {
    if (book.earned(preview)) { book.wear(preview); count() }
    else book.track(preview)
    select(preview)
    $('#return').focus({preventScroll: true})
  }
  function browse(by) {
    const i = trials.findIndex(t => t.coat === preview)
    // Original is outside the grid. Enter it at the near end in either direction.
    const next = i < 0 ? (by < 0 ? trials.length - 1 : 0) : (i + by + trials.length) % trials.length
    select(trials[next].coat)
    buttons[next].focus({preventScroll: true})
  }

  // The first catch earns a coat, but the lesson and swatter warnings keep their own space.
  let showing
  function changed(unlocked) {
    if (!unlocked.length) return
    rewards.push(...unlocked)
    count()
    button.classList.add('new')
    showing = undefined
    if (game.screen === 'coats') select(preview)
  }
  function update(dt) {
    const won = rewards.length > 0, t = rewards[0] || book.focus()
    const visible = !!t && game.screen === 'play' && !game.over && !game.lesson
    if (tracker.hidden !== !visible) tracker.hidden = !visible
    if (!visible) return
    if (won) {
      latest = t.coat
      if (!remaining) remaining = 4.5
      // On a small screen the instruction and aiming panels get the space first.
      if (innerHeight > 330 && !(innerHeight <= 420 && ($('#hint').classList.contains('on') || $('#toast').classList.contains('on'))) && !$('#lab').classList.contains('on')) {
        remaining = Math.max(0, remaining - dt)
        if (!remaining) rewards.shift()
      }
    }
    const value = book.value(t), id = t.coat + '-' + value
    if (showing === id) return
    showing = id
    tracker.classList.toggle('won', won)
    tracker.querySelector('span').innerHTML = swatch(t.coat)
    tracker.querySelector('strong').textContent = won ? 'New coat · ' + name(t.coat) : t.task
    tracker.querySelector('small').textContent = won ? shortcut : name(t.coat) + '  ·  ' + progress(t, value)
  }
  return {book, update, toggle, browse, get preview() { return preview || REMIX.spider.coat }}
}

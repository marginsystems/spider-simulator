import {$, swap, SPRING} from './hud.ts'
import {coat} from './coats.ts'
import {createTrials, queueRewards, trialFor, trials} from './trials.ts'
import {swatch} from './swatch.ts'
import {REMIX} from './remix.config.ts'
import {mastery} from './journal.ts'
import type {Game, Screen} from './round.ts'
import type {Route, Trial} from './trials.ts'

interface CollectionOptions {
  game: Pick<Game, 'screen' | 'coat' | 'over' | 'lesson' | 'nickname' | 'mastery' | 'wave'>
  screen: (name: Screen) => void
  pause: () => void
  notes: ReadonlySet<string>
  best: number
  spare?: () => boolean
  equipped?: () => void
  offerName?: () => void
  busy?: () => boolean
}

const name = (n: number) => (n ? coat(n).name : 'Original coat')
const progress = (t: Route, v: number) =>
  (['combo', 'score', 'haul', 'jump', 'height'].includes(t.key) ? 'Best ' : '') + v + ' / ' + t.goal
const touch = matchMedia('(pointer:coarse)').matches

export function createCollection({
  game,
  screen,
  pause,
  notes,
  best,
  spare = () => false,
  equipped,
  offerName,
  busy = () => false,
}: CollectionOptions) {
  const button = $('#collection') as HTMLButtonElement,
    rack = $('#swatches'),
    action = $('#choose') as HTMLButtonElement,
    tracker = $('#tracker')
  const book = createTrials({notes, best, changed})
  const rewards: Trial[] = []
  const quick = $('#quickWear')
  let naming = 0
  let from: Screen,
    preview: number,
    latest: number | undefined,
    remaining = 0
  const buttons: HTMLButtonElement[] = trials.map(({coat: n}) => {
    const b = document.createElement('button')
    b.innerHTML = swatch(n)
    if (!coat(n).latin) {
      b.className = 'special'
      b.append(name(n))
    }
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
  function select(n: number) {
    preview = n
    const t = trialFor(n),
      earned = book.earned(n),
      worn = book.worn === n,
      active = book.focus()
    const route = t && book.route(t),
      other = t?.alt && (route === t ? t.alt : t)
    $('#coatCount').textContent = 'Coats  ·  ' + book.total + ' of ' + trials.length + ' earned'
    $('#species').textContent = name(n)
    $('#latin').textContent = n ? coat(n).latin || 'Special coat' : 'Your first spider'
    $('#task').textContent = earned ? (worn ? 'Wearing now' : 'Ready to wear') : route!.task
    $('#progress').textContent = earned ? '✓' : progress(route!, book.value(route!))
    $('#threadBar i').style.transform = 'scaleX(' + (earned ? 1 : book.value(route!) / route!.goal) + ')'
    if (!n) $('#tip').textContent = 'Your own markings, just as you started.'
    else if (earned)
      $('#tip').textContent = 'Earned · ' + (t!.key === 'score' ? '1,500 points or a duel win' : route!.task)
    else
      $('#tip').textContent = other
        ? 'Or ' + other.task.toLowerCase() + ' · ' + progress(other, book.value(other))
        : t!.tip
    action.textContent = earned ? (worn ? 'Wearing' : 'Wear coat') : t === active ? 'Tracking' : 'Track goal'
    action.disabled = earned ? worn : t === active
    buttons.forEach((b, i) => {
      const trial = trials[i],
        k = trial.coat,
        have = book.earned(k),
        mastered = game.mastery?.[k] === mastery
      b.classList.toggle('mastered', mastered)
      b.classList.toggle('locked', !have)
      b.classList.toggle('equipped', book.worn === k)
      b.classList.toggle('tracked', active === trial)
      b.setAttribute('aria-pressed', k === n)
      b.title =
        name(k) +
        ' · ' +
        (have
          ? book.worn === k
            ? 'Wearing'
            : 'Earned'
          : trial.task + (trial.alt ? ' or ' + trial.alt.task.toLowerCase() : '')) +
        (mastered ? ' · Mastered' : '')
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
    if (!['pause', 'menu', 'over', 'spider'].includes(game.screen)) return
    from = game.screen
    screen('coats')
    naming = 0
    select(rewards[0]?.coat ?? latest ?? book.focus()?.coat ?? book.worn)
    rewards.length = remaining = 0
    latest = undefined
    button.classList.remove('new')
  }
  button.onclick = $('#return').onclick = toggle
  $('#original').onclick = () => select(0)
  action.onclick = () => {
    if (book.earned(preview)) {
      book.wear(preview)
      count()
      equipped?.()
    } else book.track(preview)
    select(preview)
    $('#return').focus({preventScroll: true})
  }
  function browse(by: number) {
    const i = trials.findIndex(t => t.coat === preview)
    let next = i < 0 ? (by < 0 ? trials.length - 1 : 0) : (i + by + trials.length) % trials.length
    if (i >= 0 && Math.abs(by) === 6) {
      const row = (Math.floor(i / 6) + Math.sign(by) + 3) % 3
      const col = i >= 12 ? (i - 12) * 2 : i % 6
      next = row * 6 + (row === 2 ? Math.floor(col / 2) : col)
    }
    select(trials[next].coat)
    buttons[next].focus({preventScroll: true})
  }

  let showing: string | undefined
  function useReward() {
    if (game.screen !== 'play' || game.over || tracker.hidden) return
    if (naming) {
      naming = 0
      offerName?.()
      return
    }
    const item = rewards[0]
    if (!item || !book.earned(item.coat) || latest !== item.coat) return
    book.wear(item.coat)
    count()
    equipped?.()
    rewards.shift()
    remaining = 0
    showing = undefined
    game.wave = 1.5
    if (item.key === 'catches' && item.goal === 1 && !game.nickname) naming = 6
    tracker.hidden = true
  }
  quick.onpointerdown = e => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      e.preventDefault()
      useReward()
    }
  }
  quick.onclick = e => {
    if (!e.detail || e.pointerType === 'mouse' || (!e.pointerType && !touch)) useReward()
  }
  function changed(unlocked: Trial[]) {
    if (!unlocked.length) return
    const first = rewards[0]
    queueRewards(rewards, unlocked)
    if (first !== rewards[0]) remaining = 0
    count()
    button.classList.add('new')
    showing = undefined
    if (game.screen === 'coats') select(preview)
  }
  function update(dt: number) {
    if (game.nickname) naming = 0
    if (
      (naming || rewards.length) &&
      (busy() ||
        $('#lab').classList.contains('on') ||
        (!touch && innerHeight <= 330) ||
        (innerHeight <= 420 && ($('#hint').classList.contains('on') || $('#toast').classList.contains('on'))) ||
        (innerWidth <= innerHeight && $('#card').classList.contains('on')))
    ) {
      tracker.hidden = true
      return
    }
    if (naming && game.screen === 'play' && !game.over) {
      naming = Math.max(0, naming - dt)
      if (naming) {
        if (showing === 'name' && !tracker.hidden) return
        showing = 'name'
        tracker.hidden = false
        quick.hidden = !touch
        quick.textContent = 'Name'
        tracker.querySelector('strong')!.textContent = 'Your spider'
        tracker.querySelector('small')!.textContent = touch ? 'Stripes on!' : 'Press V to name it'
        return
      }
      showing = undefined
    }
    const won = rewards.length > 0,
      t = rewards[0] || book.focus()
    const visible = !!t && game.screen === 'play' && !game.over && !game.lesson && (won || !spare())
    if (tracker.hidden !== !visible) tracker.hidden = !visible
    if (!visible) return
    quick.hidden = !touch || !won
    if (quick.textContent !== 'Wear') quick.textContent = 'Wear'
    if (won) {
      latest = t.coat
      if (!remaining) remaining = touch ? 8 : 5
      remaining = Math.max(0, remaining - dt)
      if (!remaining) {
        rewards.shift()
        tracker.hidden = true
        return
      }
    }
    const route = book.route(t),
      value = book.value(route),
      id = t.coat + '-' + route.key + '-' + value + (won ? 'x' : '')
    if (showing === id) return
    showing = id
    tracker.classList.toggle('won', won)
    const icon = tracker.querySelector('span')!
    if (icon.dataset.coat !== '' + t.coat) {
      ;(icon.dataset as Record<string, string | number | undefined>).coat = t.coat
      icon.innerHTML = swatch(t.coat)
      icon.animate?.([{opacity: 0, scale: 0.6}, {}], {duration: 520, easing: SPRING})
    }
    swap(tracker.querySelector('strong')!, won ? (touch ? '' : 'New coat · ') + name(t.coat) : route.task)
    swap(
      tracker.querySelector('small')!,
      won ? (touch ? 'New coat' : 'V to wear · C to browse') : name(t.coat) + '  ·  ' + progress(route, value),
    )
  }
  return {
    book,
    update,
    toggle,
    browse,
    useReward,
    get preview() {
      return preview || REMIX.spider.coat
    },
  }
}

export type Collection = ReturnType<typeof createCollection>

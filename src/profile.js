import {$, swap} from './hud.js'
import {COATS, coat} from './coats.js'
import {createJournal, mastery, titles, untilNext} from './journal.js'
import {levels, XP} from './skills.js'
import {brings, gift, times, WEEK} from './days.js'
import {swatch} from './swatch.js'
import {REMIX} from './remix.config.js'
import {createArcade} from './arcade.js'
import {createNameplate} from './nameplate.js'
import {LINKED, PORTAL} from './portal.js'
import {createPhoto} from './photo.js'

const counters = [['catches', 'Catch', 'Catches'], ['hits', 'Hit', 'Hits'], ['wins', 'Win', 'Wins'], ['rescues', 'Rescue', 'Rescues'], ['days', 'Daily hunt', 'Daily hunts']]
const emblems = [
  'M3 18Q9 5 20 6m-5-4 5 4-4 5M4 21h16',
  'M12 20V9M12 15Q1 15 2 4q9 1 10 9 1-8 10-9 1 11-10 11',
  'M3 3l4 1 13 15M21 3l-4 1L4 19m-1-5 6 6m6 0 6-6',
  'M12 21C-4 10 4 1 12 7c8-6 16 3 0 14ZM9 12h6m-3-3v6',
  'M4 6h16v14H4ZM8 3v5m8-5v5M4 10h16m-11 5 2 2 4-4',
  'M3 6l5 5 4-8 4 8 5-5-2 11H5Zm3 15h12',
  'M12 2l9 6-9 5-9-5Zm-9 11 9 5 9-5M3 17l9 5 9-5',
  'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z'
]
function bar(parent, label) {
  const el = document.createElement('div'), fill = document.createElement('i')
  el.className = 'bar'
  el.setAttribute('role', 'progressbar')
  el.setAttribute('aria-valuemin', 0)
  el.append(fill)
  parent.append(el)
  return (value, goal, text = label) => {
    el.setAttribute('aria-label', text)
    el.setAttribute('aria-valuemax', goal)
    el.setAttribute('aria-valuenow', value)
    fill.style.transform = 'scaleX(' + value / goal + ')'
  }
}
// screen(name) goes there. The spider itself is the real one in the kitchen: camera.js frames it, orbit.js turns it.
export function createProfile({game, screen, pause, coats, skills, trials, onOwnership, take, sound, chime, turn}) {
  const book = createJournal({catches: trials.catches, air: trials.air, coats: COATS.length + 1})
  const button = $('#mySpider'), hint = $('#dailyHint'), back = $('#journalBack')
  const plate = createNameplate($('#journalAccount'))
  let supporter = false
  const badge = {
    say: swap,
    onOwnership: owned => { supporter = owned; plate.supporter(owned); onOwnership?.(owned) },
    onPreview: on => { plate.preview(on); if (on) game.cheer = 1.7 } // it waves, to show off the badge
  }
  const arcade = !PORTAL && REMIX.openKitchen && window.OWA?.realtime && window !== window.parent ? createArcade(window, badge) : null
  const photo = createPhoto({take, sound, hosted: !PORTAL && !!window.OWA && window !== window.parent,
    from: {game: REMIX.texts.title.join(' '), place: REMIX.openKitchen && (!PORTAL || LINKED) ? 'openwebarcade.com' : ''},
    // An owner's badge belongs on the very first picture too, but nobody waits long for a slow answer.
    sure: () => Promise.race([arcade?.told, new Promise(done => setTimeout(done, 1500))]),
    words: () => ({name: plate.name, title: titles[book.title - 1]?.name, coat: game.coat ? coat(game.coat).name : 'Original coat', level: skills.level, stars: skills.stars, supporter})})
  let from = 'menu', opener = null, worn = -1, catches = 9 // since today counted, on this page
  const news = []
  const isOpen = () => game.screen === 'spider'
  // How much of the window the words leave to the animal. Offsets, because they ignore the slide into view.
  const panel = $('#journal')
  function measure() {
    game.free = Math.max(.3, innerWidth < innerHeight ? panel.offsetTop / innerHeight : 1 - (panel.offsetLeft + panel.offsetWidth) / innerWidth)
  }
  const sized = new ResizeObserver(measure)
  sized.observe(panel)
  addEventListener('resize', measure)
  game.mastery = book.training
  const choices = titles.map(t => {
    const b = document.createElement('button')
    b.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + emblems[t.id - 1] + '"/></svg><span><strong>' + t.name + '</strong><small>' + t.task + '</small></span><b></b>'
    b.onclick = () => {
      book.wear(book.title === t.id ? 0 : t.id)
      if (book.title) game.cheer = 1.7 // it waves, to show off the new title
      draw()
    }
    $('#titles').append(b)
    return b
  })
  const records = counters.map(() => {
    const el = document.createElement('div'), n = document.createElement('b'), label = document.createElement('span')
    el.append(n, label)
    $('#records').append(el)
    return {n, label}
  })
  const routes = [0, 1].map(() => {
    const el = document.createElement('div'), row = document.createElement('p'), label = document.createElement('span'), n = document.createElement('b')
    row.append(label, n)
    el.append(row)
    $('#routes').append(el)
    return {el, label, n, fill: bar(el)}
  })
  const mastered = bar($('#bond'))
  const called = n => coat(n).name
  // The seven days, and what each of them brings.
  const week = Array.from({length: WEEK}, (_, i) => {
    const el = document.createElement('li'), {xp, coat: n} = gift(i + 1), top = document.createElement('b'), what = document.createElement('span')
    top.textContent = i + 1
    if (n) top.insertAdjacentHTML('beforeend', swatch(n))
    what.textContent = xp ? '+' + xp : 'Start'
    el.append(top, what)
    el.title = 'Day ' + (i + 1) + (xp ? ': ' + brings(i + 1, called) : '')
    $('#week ol').append(el)
    return el
  })
  function route({el, label, n, fill}, text, value, goal) {
    label.textContent = text
    n.textContent = value === goal ? '✓' : value + ' / ' + goal
    el.classList.toggle('done', value === goal)
    fill(value, goal, text)
  }
  const alone = () => !REMIX.openKitchen || skills.peace || $('#table').hidden // no rivals to hit
  // `settled`: the panel is in view, so words that change do it in motion.
  function draw(settled = true) {
    const d = book.daily, stats = book.stats, solo = alone()
    const max = skills.level === levels.length
    game.title = book.title
    const spar = d.spar * d.goal > d.progress * d.hits && !solo
    const task = spar ? 'Hit or rescue rivals' : d.task
    const amount = spar ? d.spar + '/' + d.hits : d.progress + '/' + d.goal
    hint.textContent = d.complete ? 'Daily hunt complete  ✓  ·  ' + stats.days + ' total' : 'Daily hunt  ·  ' + task + '  ' + amount + '  ›'
    if (!isOpen()) return
    const say = (el, text) => settled ? swap(el, text) : el.textContent = text
    const n = worn = game.coat, rank = book.training[n], wearing = titles[book.title - 1]
    $('#standing').textContent = 'Level ' + skills.level + (skills.stars ? ' ★' + skills.stars : '') + '  ·  ' + (max ? skills.toStar + ' XP to ★' + (skills.stars + 1)
      : (levels[skills.level] - skills.xp) + ' XP to level ' + (skills.level + 1))
    say($('#identity'), n ? coat(n).name : 'Original coat')
    say($('#bond b'), rank === mastery ? 'Mastered ✦' : 'Mastery ' + rank + ' / ' + mastery)
    mastered(rank, mastery, 'Coat mastery')
    counters.forEach(([k, one, many], i) => {
      records[i].n.textContent = stats[k].toLocaleString('en')
      records[i].label.textContent = stats[k] === 1 ? one : many
    })
    const {played} = stats, next = played + 1
    say($('#dayName'), book.today ? 'Day ' + played : 'Day ' + next)
    say($('#dayGift'), book.today ? 'Today ✓' : played ? '+' + gift(next).xp + ' XP' : '')
    say($('#dayHint'), (book.today ? 'Tomorrow: ' + brings(next, called) : played ? 'Your first catch today: ' + brings(next, called) : 'Catch a fly to start. Day 2: ' + brings(2, called)) + '. Every day you play counts, even if you skip one.')
    week.forEach((el, i) => { el.classList.toggle('done', i < played); el.classList.toggle('next', !book.today && i === played); el.toggleAttribute('aria-current', !book.today && i === played) })
    say($('#huntName'), d.name)
    say($('#bonus'), d.complete ? 'Complete ✓' : '+' + XP.daily + ' XP')
    route(routes[0], d.task, d.progress, d.goal)
    route(routes[1], 'Or score hits or rescues', d.spar, d.hits)
    // Once it is complete, only the way it was done is left.
    routes[0].el.hidden = d.complete && d.progress < d.goal
    routes[1].el.hidden = solo || d.complete && d.spar < d.hits
    const title = titles.find(t => t.key === 'days' && t.goal > stats.days)
    say($('#prize'), (title ? title.name + ' title at ' + title.goal + ' daily hunts. ' : '') + 'Next hunt in ' + untilNext(Date.now()) + '.')
    say($('#titleCount'), titles.filter(book.earned).length + ' of ' + titles.length)
    say($('#titleHint'), wearing ? 'Showing ' + wearing.name + '. Press it again to take it off.' : 'Wear an earned title above your name.')
    choices.forEach((b, i) => {
      const t = titles[i], have = book.earned(t)
      b.disabled = !have
      b.setAttribute('aria-pressed', t.id === book.title)
      b.querySelector('b').textContent = have ? '✓' : stats[t.key] + '/' + t.goal
      b.style.setProperty('--done', have ? 0 : stats[t.key] / t.goal)
    })
    const save = window.OWA ? 'Saved in this browser. Sign in on Open Web Arcade to sync it.' : 'Saved in this browser.'
    $('#journalFoot').textContent = (rank < mastery ? 'Master a coat with ' + mastery + ' catches, hits or rescues in it. ' : '') + (book.saved ? save : 'Storage unavailable. Progress may be lost on reload.')
  }
  function refresh() { book.refresh(); draw() }
  function close() {
    if (!isOpen()) return
    screen(from)
    // Hand the focus back to what opened it, so Enter and Tab go on from there.
    if (opener?.isConnected && opener !== document.body) opener.focus({preventScroll: true})
    else document.activeElement?.blur()
    opener = null
  }
  // `part`: the section to show first, for whoever comes from one of the goals.
  function toggle(part) {
    if (isOpen()) return close()
    if (game.screen === 'play') pause()
    if (button.disabled || !['menu', 'pause', 'over'].includes(game.screen)) return
    button.classList.remove('new')
    from = game.screen
    opener = document.activeElement
    screen('spider')
    arcade?.status()
    photo.ready()
    book.refresh()
    draw(false)
    $('#ledger').scrollTop = typeof part === 'string' ? $('#' + part).offsetTop - 8 : 0
    back.focus({preventScroll: true})
  }
  function record(kind, live) {
    const {completed, unlocked, mastered, played} = book.record(kind, game.coat, live)
    if (kind !== 'long') skills.gain(kind)
    if (played > 1) { skills.gain('day', times(played)); news.push({text: 'Day ' + played + ' · +' + gift(played).xp + ' XP', sound: chime}) }
    // Once a day, when the hunt is on its way: what the next day brings.
    if (played) catches = 0
    if ((kind === 'fly' || kind === 'air') && ++catches === 3) { const {coat: n, xp} = gift(book.stats.played + 1); news.push({text: 'Tomorrow · ' + (n ? called(n) + ' coat' : '+' + xp + ' XP')}) }
    const before = skills.totalXP
    if (completed) skills.gain('daily')
    trials.progress(book.stats)
    draw()
    if (!completed && !unlocked.length && !mastered) return
    button.classList.add('new')
    const msg = completed ? 'Daily hunt ✓' + (skills.totalXP > before ? ' +' + (skills.totalXP - before) + ' XP' : '')
      : unlocked.length ? 'New title · ' + unlocked[0].name : 'Coat mastered!'
    news.push({text: msg})
  }
  // One message at a time beside the level, and a new level goes first.
  function tell() {
    const meter = $('#level')
    if (!news.length || game.screen !== 'play' || meter.querySelector('span')) return
    const {text, sound} = news.shift(), flash = document.createElement('span')
    flash.textContent = text
    flash.setAttribute('role', 'status')
    flash.className = 'reward'
    meter.append(flash)
    flash.onanimationend = () => flash.remove()
    sound?.()
  }
  button.onclick = hint.onclick = back.onclick = toggle
  // Coats comes back here, see collection.js.
  $('#journalCoats').onclick = coats
  addEventListener('storage', refresh)
  // A kitchen can stay open for days. Keep the displayed hunt current even in the menu, and at once for who comes back to the tab.
  const tick = () => { if (!document.hidden) { refresh(); turn?.() } }
  const timer = setInterval(tick, 60000)
  document.addEventListener('visibilitychange', tick)
  trials.progress(book.stats)
  draw()
  return {toggle, record, refresh, photo, get daily() { return book.daily }, get played() { return book.stats.played }, get today() { return book.today }, get solo() { return alone() },
    update(camera, player) {
      arcade?.update(game)
      tell()
      if (isOpen() && worn !== game.coat) draw(false) // it changed in Coats
      const {level, stars} = skills
      plate.update({camera, player, on: isOpen(), title: titles[book.title - 1]?.name || '', badge: 'Lv ' + level + (stars ? ' ' + '★'.repeat(Math.min(3, stars)) : '')})
    },
    dispose() { plate.dispose(); photo.dispose(); arcade?.dispose(); clearInterval(timer); document.removeEventListener('visibilitychange', tick); removeEventListener('storage', refresh); removeEventListener('resize', measure); sized.disconnect() }}
}

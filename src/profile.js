import {$} from './hud.js'
import {COATS, coat} from './coats.js'
import {swatch} from './swatch.js'
import {createJournal, mastery, titles} from './journal.js'
import {levels, XP} from './skills.js'
import {REMIX} from './remix.config.js'
import {createArcade} from './arcade.js'

const counters = [['catches', 'Catches'], ['hits', 'Hits'], ['wins', 'Wins'], ['rescues', 'Rescues'], ['days', 'Daily hunts']]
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
export function createProfile({game, pause, skills, trials, onOwnership}) {
  const book = createJournal({catches: trials.catches, air: trials.air, coats: COATS.length + 1})
  const panel = $('#journal'), button = $('#mySpider'), hint = $('#dailyHint')
  const arcade = REMIX.openKitchen && window.OWA?.realtime && window !== window.parent ? createArcade(window, onOwnership) : null
  game.mastery = book.training
  const choices = titles.map(t => {
    const b = document.createElement('button')
    b.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + emblems[t.id - 1] + '"/></svg><span><strong>' + t.name + '</strong><small></small></span>'
    b.onclick = () => { book.wear(book.title === t.id ? 0 : t.id); draw() }
    $('#titles').append(b)
    return b
  })
  function draw() {
    const d = book.daily, stats = book.stats, solo = !REMIX.openKitchen || skills.peace || $('#table').hidden
    const max = skills.level === levels.length
    game.title = book.title
    const spar = d.spar * d.goal > d.progress * d.hits && !solo
    const task = spar ? 'Hit or rescue rivals' : d.task
    const amount = spar ? d.spar + '/' + d.hits : d.progress + '/' + d.goal
    hint.textContent = d.complete ? 'Daily hunt complete  ✓  ·  ' + stats.days + ' total' : 'Daily hunt  ·  ' + task + '  ' + amount + '  ›'
    if (!panel.open) return
    const n = game.coat, rank = book.training[n], wearing = titles[book.title - 1]
    $('#portrait').innerHTML = swatch(n)
    $('#identity').textContent = (n ? coat(n).name : 'Original coat') + ' · ' + (rank === mastery ? 'Mastered' : rank + '/' + mastery + ' mastery')
    $('#records').innerHTML = counters.map(([k, label]) => '<div><b>' + stats[k].toLocaleString('en') + '</b>' + label + '</div>').join('')
    $('#huntName').textContent = d.name
    $('#bonus b').textContent = d.complete ? 'Complete ✓' : '+' + XP.daily + ' XP'
    $('#bonus small').textContent = max ? skills.toStar + ' XP to ★' + (skills.stars + 1)
      : (levels[skills.level] - skills.xp) + ' XP to Lv ' + (skills.level + 1)
    const row = (label, value, goal) => '<div><span>' + label + '</span><b>' + value + ' / ' + goal + '</b></div><progress aria-label="' + label + '" max="' + goal + '" value="' + value + '"></progress>'
    $('#routes').innerHTML = row(d.task, d.progress, d.goal) + (solo ? '' : row('Or score hits or rescues', d.spar, d.hits))
    const next = [3, 10, 30].find(k => k > stats.days)
    const reward = next === 3 ? coat(14).name : next === 10 ? coat(15).name : 'Legend'
    $('#prize').textContent = (next ? reward + ' at ' + next + ' daily hunts. ' : '') + 'New hunt at 00:00 UTC.'
    $('#titleCount').textContent = titles.filter(book.earned).length + ' / ' + titles.length
    $('#titleHint').textContent = wearing ? 'Showing ' + wearing.name + '. Select again to remove.' : 'Choose an earned title to show other players.'
    choices.forEach((b, i) => {
      const t = titles[i], have = book.earned(t)
      b.disabled = !have
      b.setAttribute('aria-pressed', t.id === book.title)
      b.querySelector('small').textContent = t.task + (have ? ' ✓' : t.goal > 1 ? ' · ' + stats[t.key] + '/' + t.goal : '')
    })
    const save = window.OWA ? 'Saved locally. Open Web Arcade can sync progress when signed in.' : 'Saved in this browser.'
    $('#journalFoot').textContent = 'Master a coat with ' + mastery + ' catches, hits or rescues while wearing it. ' + (book.saved ? save : 'Storage unavailable. Progress may be lost on reload.')
  }
  function refresh() { book.refresh(); draw() }
  function toggle() {
    if (panel.open) return panel.close()
    if (game.screen === 'play') pause()
    if (button.disabled || !['menu', 'pause', 'over'].includes(game.screen)) return
    button.classList.remove('new')
    panel.showModal()
    arcade?.status()
    refresh()
    panel.scrollTop = 0
  }
  function record(kind, live) {
    const {completed, unlocked, mastered} = book.record(kind, game.coat, live)
    if (kind !== 'long') skills.gain(kind)
    const before = skills.totalXP
    if (completed) skills.gain('daily')
    trials.progress(book.stats)
    draw()
    if (!completed && !unlocked.length && !mastered) return
    button.classList.add('new')
    const msg = completed ? 'Daily hunt ✓' + (skills.totalXP > before ? ' +' + (skills.totalXP - before) + ' XP' : '')
      : unlocked.length ? 'New title · ' + unlocked[0].name : 'Coat mastered!'
    const flash = document.createElement('span')
    flash.textContent = msg
    flash.setAttribute('role', 'status')
    const meter = $('#level')
    meter.querySelector('.reward')?.remove()
    flash.className = 'reward'
    if (meter.querySelector('span')) flash.style.animationDelay = '3s'
    meter.append(flash)
    flash.onanimationend = () => flash.remove()
  }
  button.onclick = hint.onclick = $('#journalBack').onclick = toggle
  addEventListener('storage', refresh)
  // A kitchen can stay open for days. Keep the displayed hunt current even in the menu.
  const timer = setInterval(refresh, 60000)
  trials.progress(book.stats)
  draw()
  return {toggle, record, refresh, get open() { return panel.open },
    update() { arcade?.update(game) },
    dispose() { arcade?.dispose(); clearInterval(timer); removeEventListener('storage', refresh) }}
}

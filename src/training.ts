import {createSkills, levels, starXP, traits} from './skills.ts'
import {$} from './hud.ts'
import type {Audio} from './audio.ts'
import type {Game} from './round.ts'
import type {Trait} from './skills.ts'

interface TrainingOptions {
  game: Pick<Game, 'screen'>
  pause: () => void
  catches: number
  audio?: Pick<Audio, 'play'>
}

const labels: Record<Trait, [label: string, description: string, path: string]> = {
  spring: ['Pounce', 'Push rivals 8% harder per rank', 'M3 19c1-8 6-13 15-13M14 2l5 4-4 5M4 21h16'],
  grip: ['Grip', 'Take 10% less push per rank', 'M12 2 3 6v5q1 7 9 11 8-4 9-11V6zM8 12l3 3 5-6'],
  mend: ['Mend', 'Heal 1s sooner per rank', 'M4 8a9 9 0 1 1 0 8M4 3v5h5M9 12h6m-3-3v6'],
}

export function createTraining({game, pause, catches, audio}: TrainingOptions) {
  const panel = $('#training') as HTMLDialogElement,
    opener = $('#skills') as HTMLButtonElement,
    meter = $('#level')
  const skills = createSkills({catches, changed: draw})
  const buttons = traits.map(k => {
    const b = document.createElement('button'),
      [label, description, path] = labels[k]
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><div><strong>${label}</strong><small>${description}</small></div><span></span><b>+</b>`
    b.onclick = () => {
      const before = skills.ranks[k]
      skills.spend(k)
      if (skills.ranks[k] > before) audio?.play('tick')
    }
    $('#traits').append(b)
    return b
  })
  function draw(up?: number, star?: boolean) {
    const {xp, level, free, peace, ranks, stars, toStar} = skills,
      next = levels[level],
      start = levels[level - 1]
    const amount = next ? (xp - start) / (next - start) : 1 - toStar / starXP
    const goal = next ? next - xp + ' XP to Lv ' + (level + 1) : toStar + ' XP to next star'
    const rank = level + (stars ? ' ★' + stars : '')
    const fill = 'scaleX(' + amount + ')'
    $('#xpBar i').style.transform = $('#level i').style.transform = fill
    $('#level strong').textContent = 'Lv ' + rank + (free ? ' +' : '')
    $('#skills b').textContent = 'Lv ' + rank + (free ? ' +' + free : '')
    $('#skills small').textContent = goal
    opener.style.setProperty('--progress', amount * 100 + '%')
    opener.title = 'Spider skills (K) · Level ' + rank + ' · ' + goal
    opener.classList.toggle('new', !!free)
    $('#rank').textContent = 'Level ' + rank
    $('#experience').textContent = next ? xp + ' / ' + next + ' XP' : goal
    $('#trainingGuide span').textContent = next
      ? 'Your level stays with you across lives and coats.'
      : 'You have ' +
        skills.totalXP.toLocaleString('en') +
        ' XP. Every ' +
        starXP +
        ' XP after level ' +
        level +
        ' earns a star to show other players.'
    $('#unused').textContent = free + ' skill point' + (free === 1 ? '' : 's')
    $('#peace').textContent = peace ? 'On' : 'Off'
    $('#peace').setAttribute('aria-pressed', peace)
    ;($('#refund') as HTMLButtonElement).disabled = level - 1 === free
    document.body.classList.toggle('peaceful', peace)
    for (const [i, b] of buttons.entries()) {
      const k = traits[i],
        n = ranks[k]
      b.querySelector('span')!.textContent = n + '/3'
      b.querySelector('b')!.textContent = n === 3 ? '✓' : '+'
      b.disabled = !free || n === 3
      b.setAttribute('aria-label', labels[k][0] + ', rank ' + n + ' of 3. ' + labels[k][1])
    }
    if ((up || star) && game.screen === 'play') {
      audio?.play(star ? 'star' : 'level')
      const flash = document.createElement('span')
      if (star) flash.textContent = '★ Star ' + stars + ' earned!'
      else flash.innerHTML = `<b>Level ${+level} · </b>+${+up!} skill point${up! > 1 ? 's' : ''}`
      flash.setAttribute('role', 'status')
      meter.querySelector('span')?.remove()
      meter.append(flash)
      flash.onanimationend = () => flash.remove()
    }
  }
  function toggle() {
    if (panel.open) return panel.close()
    if (game.screen === 'play') pause()
    if (opener.disabled || !['menu', 'pause', 'over'].includes(game.screen)) return
    panel.showModal()
    panel.scrollTop = 0
  }
  opener.onclick = $('#skillsBack').onclick = toggle
  $('#refund').onclick = skills.refund
  $('#peace').onclick = () => skills.peaceful(!skills.peace)
  const onStorage = () => skills.refresh()
  addEventListener('storage', onStorage)
  draw()
  return {
    skills,
    toggle,
    dispose() {
      removeEventListener('storage', onStorage)
    },
    get open() {
      return panel.open
    },
  }
}

export type Training = ReturnType<typeof createTraining>

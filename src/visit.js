// How far a visit gets, for the people who make the game: which steps were reached and when, a few counts, and the screen
// the player was on last. It only looks at the game, never changes it. The arcade around it passes the numbers on; nothing
// is sent anywhere else, and nothing here says who is playing.
const PLACES = ['loading', 'menu', 'play', 'pause', 'over', 'notes', 'coats', 'spider']
const OPENED = {pause: 'pauses', notes: 'notes', coats: 'coats', spider: 'journal'}
const actions = new Set(['named','equipped','nest','decorated','mission','floor','pipes','garden','reunion'])
const counts = new Set(['manual','auto','web','helped'])

// look() takes {game, player, net, skills, dialog, failed, sharp, soft, day}, called a few times a second with the seconds in between.
export function createVisit({version, known = false}) {
  const steps = {}, n = {catches: 0, leaps: 0, swats: 0, losses: 0, wins: 0, lives: 0, rivals: 0, pauses: 0, coats: 0, notes: 0, journal: 0, skills: 0}
  let s = 0, ready = null, screen = 'loading', at = 'loading', since = null, by = null, mode = null, caught = 0, leaping = false, over = false, skills = false, wins = 0, frames = 0, seconds = 0, joined = false
  const reach = k => { if (ready !== null && !(k in steps)) steps[k] = Math.round(s - ready) }
  let active = 0
  Object.assign(n, {active: 0, manual: 0, auto: 0, web: 0, helped: 0, missions: 0, treasures: 0})
  function event(kind) {
    if (actions.has(kind)) reach(kind)
    if (counts.has(kind)) n[kind]++
    if (kind === 'mission') { n.missions++; n.treasures++ }
  }
  function look(dt, {game, player, net, skills: trained, dialog, failed, sharp, soft, day}) {
    s += dt
    if (since !== null) since += dt
    if (game.screen !== 'loading' && ready === null) { ready = s; n.load = Math.round(s) }
    // Seconds at the menu until the kitchen was open, how often the line to the others broke, and whether it runs without them.
    if (net && ready !== null) { const on = net.status === 'online' && !net.alone; if (on && !('join' in n)) n.join = Math.round(s - ready); if (joined && !on) n.drops = (n.drops || 0) + 1; joined = on; if (net.alone) n.alone = 1 }
    if (sharp) n.sharp = Math.round(sharp * 100) // per cent of the full picture, see pace.js
    if (soft) n.soft = 1 // the browser draws without the graphics card
    if (day && !n.day) n.day = day // which day of playing this is for them, see days.js
    const playing = game.screen === 'play', dead = game.over > 0
    if (playing && !dead && !dialog && !failed) active += dt
    n.active = Math.floor(active + 1e-6)
    if (game.screen !== screen) { const k = OPENED[game.screen]; if (k) n[k]++; screen = game.screen }
    if (dialog && !skills) n.skills++
    skills = dialog
    at = failed ? 'stuck' : playing && dead ? 'dead' : PLACES.includes(screen) ? screen : at
    if (trained) n.level = trained.level
    if (net) n.rivals = Math.max(n.rivals, net.here)
    const won = net?.nerve.wins || 0; if (won > wins) { n.wins += won - wins; reach('hit'); reach('win') } wins = won
    if (game.hurt > 0) reach('hit')
    // A new life starts at nothing again.
    if (game.caught > caught) n.catches += game.caught - caught
    caught = game.caught
    if (actions.has(game.trail)) reach(game.trail)
    if (n.catches >= 2) reach('catch2')
    if (n.catches) reach('catch'); if (n.catches >= 3) reach('catch3')
    if (dead && !over) {
      if (game.reason === 'swat' || game.reason === 'fight') { n[game.reason === 'swat' ? 'swats' : 'losses']++; since = 0; by = game.reason; reach('death') }
    }
    if (playing && !dead && (over || !n.lives)) n.lives++
    over = dead
    if (!playing) return
    reach('play'); mode = net ? 'kitchen' : 'solo'
    if (!dead && game.walked > .02) { reach('move'); if (by) reach('again') }
    if (player?.leaping && !leaping) { n.leaps++; reach('leap') }
    leaping = !!player?.leaping
    if (s - ready >= 180) reach('min3')
    if (n.level >= 3) reach('level3')
  }
  return {
    look, event,
    // Only while somebody plays: a menu may rest.
    frame(ms) { if (screen === 'play' && ms < 1000) { frames++; seconds += ms / 1000 } },
    read: () => ({v: version, s: Math.round(s), at, since: since === null ? null : Math.round(since), by, mode, known, steps: {...steps}, n: {...n, ...(seconds > 5 && {fps: Math.round(frames / seconds)})}})
  }
}

// Looks five times a second and tells the page around the game once a second. On its own page there is nobody to tell.
export function tellVisit({win, version, known, state}) {
  if (!win.OWA || win.parent === win) return {event() {}, frame() {}, dispose() {}}
  const visit = createVisit({version, known}); let last = win.performance.now(), told = 0
  const post = () => win.parent.postMessage({owa: 'play-log', log: visit.read()}, '*')
  const timer = win.setInterval(() => {
    const now = win.performance.now(), dt = Math.min(1, (now - last) / 1000); last = now
    if (win.document.hidden) return
    visit.look(dt, state())
    if (++told % 5 === 1) post()
  }, 200)
  function event(kind) {
    // A pause on loss of focus may be the last thing we hear. Capture it before the timer sleeps.
    visit.look(0, state())
    visit.event(kind)
    post()
  }
  return {event, frame: visit.frame, dispose() { win.clearInterval(timer) }}
}

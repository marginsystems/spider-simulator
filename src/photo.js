// The photo button in My spider: a clean picture of your own spider from the side you turned to you, with its name under
// it, to save or to send to somebody. main.js draws it, this file prints it, shows it and hands it over.
import {$, swap} from './hud.js'
import {fromArcade} from './arcade.js'

const PAPER = '#fff6e6', BUTTER = '#ffd98a'
export const PRINT = [1200, 1500]
const HEART = 'M10 17C7 14 1 10 1 5.5a5 5 0 0 1 9-3 5 5 0 0 1 9 3C19 10 13 14 10 17Z'

// What is written on it. An account without a name of its own is called p- and a number, a guest Guest- and a number.
// Nobody wants that on a picture.
export function wording({name = '', title = '', coat, level, stars = 0, supporter = false}) {
  return {name: /^(p-[0-9a-f]{8,}|Guest-[0-9A-F]{4,})$/.test(name) || !name ? 'My spider' : name, title, line: coat + '  ·  Level ' + level + (stars ? ' ★' + stars : ''), supporter}
}
// `game` and `place` say where it comes from. A site that names no other site gets no `place`.
export function print(shot, {name, title, line, supporter}, {game, place}) {
  const [W, H] = PRINT, edge = 68, sheet = document.createElement('canvas'), g = sheet.getContext('2d')
  sheet.width = W; sheet.height = H
  g.imageSmoothingQuality = 'high'
  g.drawImage(shot, 0, 0, W, H)
  const dark = g.createLinearGradient(0, H * .66, 0, H)
  for (const [at, a] of [[0, 0], [.45, .42], [1, .88]]) dark.addColorStop(at, `rgba(20,10,5,${a})`)
  g.fillStyle = dark; g.fillRect(0, 0, W, H)
  g.shadowColor = '#140600b0'; g.shadowBlur = 14; g.shadowOffsetY = 2
  const say = (text, x, y, font, color, {right = false, tight = 0, most = 1e4} = {}) => {
    let size = Number(font.match(/(\d+)px/)[1])
    const face = font.replace(/\d+px/, '$px')
    g.font = font; if ('letterSpacing' in g) g.letterSpacing = tight * size + 'px'
    const wide = g.measureText(text).width
    if (wide > most) { size *= most / wide; g.font = face.replace('$', size.toFixed(1)); if ('letterSpacing' in g) g.letterSpacing = tight * size + 'px' }
    g.textAlign = right ? 'right' : 'left'; g.fillStyle = color; g.fillText(text, x, y)
    return {wide: g.measureText(text).width, size}
  }
  const low = H - 66, high = low - 64
  const brand = say(game, W - edge, place ? high + 14 : low, '800 40px Fraunces, serif', PAPER, {right: true, tight: -.035}).wide
  if (place) say(place, W - edge, low, '500 34px Barlow, sans-serif', PAPER, {right: true})
  const tall = say(name, edge, high, '800 112px Fraunces, serif', PAPER, {tight: -.045, most: W - edge * 2 - brand - 44}).size
  say(line, edge, low, '700 38px Barlow, sans-serif', PAPER, {most: W - edge * 2 - brand - 44})
  let x = edge; const above = high - tall * .82 - 24
  if (supporter) {
    g.save(); g.font = '700 34px Barlow, sans-serif'; if ('letterSpacing' in g) g.letterSpacing = '0px'
    const wide = g.measureText('Supporter').width + 74, gold = g.createLinearGradient(0, above - 40, 0, above + 14)
    gold.addColorStop(0, '#ffe9ac'); gold.addColorStop(1, '#ffc567')
    g.fillStyle = gold; g.beginPath(); g.roundRect ? g.roundRect(x, above - 40, wide, 54, 9) : g.rect(x, above - 40, wide, 54); g.fill()
    g.shadowColor = 'transparent'; g.textAlign = 'left'; g.fillStyle = '#421b09'; g.fillText('Supporter', x + 56, above - 1)
    g.translate(x + 17, above - 28); g.scale(1.6, 1.6); g.fillStyle = '#a62416'; g.fill(new Path2D(HEART)); g.restore()
    x += wide + 20
  }
  if (title) say(title, x, above, 'italic 600 50px Fraunces, serif', BUTTER, {tight: -.01})
  return sheet
}

// Saves a picture or opens the phone's share sheet. A game on the arcade sits in a frame that may do neither, so the page
// around it does it. Both answer 'done', 'cancelled' or 'failed'.
export function createKeeper(win, hosted) {
  const nav = win.navigator, touch = !!win.matchMedia?.('(pointer:coarse)').matches, end = new AbortController(), asked = new Map()
  const file = blob => new win.File([blob], 'my-spider.jpg', {type: 'image/jpeg'})
  let ways = {save: false, share: false}
  function ask(action, more = {}, wait = 4000) {
    const id = win.crypto.getRandomValues(new Uint32Array(4)).join('-')
    return new Promise(done => {
      // Counted in steps: a moment in which the game is busy is one step, so it cannot use up the time for the answer.
      const timer = setInterval(() => { if ((wait -= 250) <= 0) asked.get(id)(null) }, 250)
      asked.set(id, answer => { clearInterval(timer); asked.delete(id); done(answer) })
      win.parent.postMessage({owa: 'picture', id, action, ...more}, '*')
    })
  }
  if (hosted) win.addEventListener('message', e => { if (e.data?.owa === 'picture' && fromArcade(win, e)) asked.get(e.data.id)?.(e.data) }, {signal: end.signal})
  return {
    get ways() { return ways },
    // Asked when My spider opens. A picture waits for the answer, so its buttons are right from the start.
    async look() {
      if (hosted) { const a = await ask('status', {}, 2000); if (a) ways = {save: a.save === true, share: a.share === true}; return ways }
      let share = false; try { share = touch && !!nav.canShare?.({files: [file('')]}) } catch {}
      // On an iPhone a download ends up among the files. The share sheet puts it with the photos.
      const apple = /iP(hone|ad|od)/.test(nav.userAgent) || nav.platform === 'MacIntel' && nav.maxTouchPoints > 1
      return ways = {save: !(apple && share), share}
    },
    async keep(action, blob) {
      if (hosted) return (await ask(action, {data: await blob.arrayBuffer()}, action === 'share' ? 6e5 : 4000))?.result || 'failed'
      if (action === 'share') return nav.share({files: [file(blob)]}).then(() => 'done', e => e?.name === 'AbortError' ? 'cancelled' : 'failed')
      const a = win.document.createElement('a'), url = win.URL.createObjectURL(blob)
      a.href = url; a.download = 'my-spider.jpg'; a.click(); setTimeout(() => win.URL.revokeObjectURL(url), 60000)
      return 'done'
    },
    dispose() { end.abort(); for (const f of [...asked.values()]) f(null) }
  }
}

// take() gives the bare picture on a canvas, words() what to write on it, once sure() is done.
export function createPhoto({take, words, sure, from, hosted, sound}) {
  const button = $('#snap'), panel = $('#photo'), image = $('#print'), save = $('#printSave'), share = $('#printShare'), note = $('#photo p')
  const keeper = createKeeper(window, hosted), touch = matchMedia('(pointer:coarse)').matches
  const byHand = touch ? 'Hold a finger on the picture to save it.' : 'Right-click the picture to save it.'
  let blob = null, url = '', gone = false, looked = null
  function flash() {
    const light = document.createElement('div'); light.id = 'flash'; document.querySelector('#shade').after(light)
    light.onanimationend = () => light.remove()
  }
  async function shoot() {
    if (button.disabled) return
    button.disabled = true; sound(); flash()
    try {
      const [shot, ways] = await Promise.all([take(), looked ??= keeper.look(), sure()]), said = wording(words())
      await Promise.all(['800 40px Fraunces', 'italic 600 40px Fraunces', '500 40px Barlow', '700 40px Barlow'].map(f => document.fonts.load(f, said.name))).catch(() => {})
      const sheet = print(shot, said, from)
      const next = await new Promise(done => sheet.toBlob(done, 'image/jpeg', .92))
      if (!next) throw Error('The picture could not be written')
      if (gone) return
      URL.revokeObjectURL(url); blob = next; url = image.src = URL.createObjectURL(blob)
      image.alt = [said.name, said.title, said.line, said.supporter && 'Supporter'].filter(Boolean).join(', ')
      await image.decode().catch(() => {})
      save.hidden = !ways.save; share.hidden = !ways.share
      share.textContent = ways.save ? 'Share' : 'Save or share'
      // On another site the frame may refuse a download without a word. Then this still works.
      note.textContent = !ways.save && !ways.share || !hosted && window !== window.parent ? byHand : 'Turn or zoom your spider for another shot.'
      button.disabled = false
      if (document.body.dataset.screen !== 'spider') return
      button.focus({preventScroll: true}) // closing hands the focus back to it
      panel.showModal()
    } finally { button.disabled = false }
  }
  async function hand(action, b) {
    if (!blob || b.disabled) return
    b.disabled = true
    const how = await keeper.keep(action, blob)
    b.disabled = false
    if (gone || how === 'cancelled') return
    swap(note, how === 'failed' ? 'That did not work. ' + byHand : action === 'save' ? 'Saved to your downloads.' : 'Done.')
  }
  button.onclick = () => shoot().catch(e => console.error(e))
  save.onclick = () => hand('save', save)
  share.onclick = () => hand('share', share)
  $('#printBack').onclick = () => panel.close()
  return {
    get open() { return panel.open },
    ready: () => { looked = keeper.look() },
    dispose() { gone = true; keeper.dispose(); URL.revokeObjectURL(url); if (panel.open) panel.close() }
  }
}

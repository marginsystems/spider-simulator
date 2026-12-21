// Films a run frame by frame with the HUD drawn in. Needs tools/film-server.mjs.
import {pilot, seedRandom} from '/tools/pilot.js'
import {createAudio} from '/src/audio.js'
const {game, player, cam, tick, begin, lens, audio, T} = window
const W = 1920, H = 1080, page = Object.assign(document.createElement('canvas'), {width: W, height: H}), g = page.getContext('2d')
const toast = document.querySelector('#toast'), source = document.querySelector('#world')
// Sounds are logged against the video frame they belong to, then rendered offline by soundtrack().
const log = []; let rolling = false
audio.play = (...a) => { if (rolling) log.push([count, 'play', a]) }; audio.update = a => { if (rolling) log.push([count, 'update', [a]]) }
let sent = Promise.resolve(), count = 0, pop = 0, shown = 0, floats = []
const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3)
function text(s, x, y, font, color, align = 'left') { g.font = font; g.textAlign = align; g.shadowColor = '#000a'; g.shadowBlur = 22; g.shadowOffsetY = 2; g.fillStyle = color; g.fillText(s, x, y); g.shadowBlur = 0; g.shadowOffsetY = 0 }
function hud(alpha) {
  g.globalAlpha = alpha; const s = game.score; if (s !== shown) { floats.push({s: '+' + (s - shown), t: 0}); shown = s; pop = 1 } pop *= .9
  g.save(); g.translate(54, 96); g.scale(1 + pop * .3, 1 + pop * .3); text(s.toLocaleString('en'), 0, 0, '800 72px Fraunces', '#fff6e6'); const w = g.measureText(s.toLocaleString('en')).width; if (game.combo > 1) text('×' + game.combo, w + 16, 0, '700 46px Barlow', '#ffd98a'); g.restore()
  const k = Math.max(0, game.time / 75), late = game.time < 10; g.lineWidth = 4; g.fillStyle = '#1a0f0866'; g.beginPath(); g.arc(W / 2, 62, 38, 0, 7); g.fill(); g.strokeStyle = late ? '#ff6a4d' : '#ffd98a'; g.beginPath(); g.arc(W / 2, 62, 38, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); g.stroke(); text(String(Math.max(0, Math.ceil(game.time))), W / 2, 73, '700 31px Barlow', '#fff6e6', 'center')
  for (const f of floats) { f.t += 1 / 60; g.globalAlpha = alpha * Math.min(1, f.t * 8) * Math.max(0, Math.min(1, 3 - f.t * 3)); text(f.s, W / 2, H * .4 - ease(f.t) * 90 - (floats.length - 1 - floats.indexOf(f)) * 62, '800 54px Fraunces', '#ffd98a', 'center') }
  floats = floats.filter(f => f.t < 1); g.globalAlpha = alpha
  if (toast.classList.contains('on') && !toast.textContent.startsWith('Close')) text(toast.textContent, W / 2, H * .24, 'italic 600 56px Fraunces', toast.classList.contains('bad') ? '#ff8a6a' : '#ffd98a', 'center')
  g.globalAlpha = 1
}
async function frame({ui = 0, title = 0, black = 0} = {}) {
  g.drawImage(source, 0, 0, W, H); if (ui) hud(ui)
  if (title) { g.globalAlpha = title * .75; const f = g.createLinearGradient(0, 0, W * .7, 0); f.addColorStop(0, '#140a05'); f.addColorStop(1, '#140a0500'); g.fillStyle = f; g.fillRect(0, 0, W, H); g.globalAlpha = title; const y = (1 - ease(title)) * 40; text('Spider', 100, 500 + y, '800 190px Fraunces', '#fff6e6'); text('Simulator', 100, 640 + y, 'italic 600 140px Fraunces', '#ffd98a'); text('Free in your browser. Open source.', 108, 730 + y, '500 38px Barlow', '#fff6e6'); g.globalAlpha = 1 }
  if (black) { g.globalAlpha = black; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1 }
  const blob = page.toDataURL('image/jpeg', .96).slice(23); await sent;  sent = fetch('http://localhost:5210/frame', {method: 'POST', body: blob}); count++
}
export const end = async () => { await sent; await fetch('http://localhost:5210/end', {method: 'POST'}); return count }
// The menu portrait, waving. `title` fades in the end card.
export async function portrait(frames, {from = 0, title = false} = {}) {
  rolling = false; window.setClock(from); game.screen = 'menu'; document.body.dataset.screen = 'menu'; player.reset(); cam.smooth = null
  for (let i = 0; i < 30; i++) tick(1 / 60)
  rolling = true; for (let i = 0; i < frames; i++) { tick(1 / 60); await frame({title: title ? ease((i - 20) / 30) : 0, black: title && i > frames - 20 ? 0 : Math.max(0, 1 - i / 12) * (title ? 0 : 1)}) }
}
export async function run(seed, ranges) {
  window.keys.clear(); window.leap(false); rolling = false; seedRandom(seed); game.screen = 'menu'; begin(); window.setClock(0); shown = 0; const ai = pilot(), last = ranges.at(-1)[1], draw = lens.render
  for (let i = 0; i < last * 60; i++) { const on = ranges.some(([a, b]) => i >= a * 60 && i < b * 60); lens.render = on ? draw : () => {}; rolling = on; if (i / 60 > (ranges.wait ?? .9)) ai(1 / 60); tick(1 / 60); if (on) await frame({ui: Math.min(1, i / 40)}); else shown = game.score }
  lens.render = draw
}

// The spider waves from its patch of sun. The swatter disagrees.
export async function splat(frames, {wait = 34, score = 4200} = {}) {
  const {swatter, flies, keys} = window; keys.clear()
  rolling = false; seedRandom(5); game.screen = 'menu'; begin(); window.setClock(3); flies.flies.forEach(f => { f.alive = false; f.wait = 99 })
  const draw = lens.render; lens.render = () => {}; for (let i = 0; i < 90; i++) { cam.free = 9; cam.pitch = .2; tick(1 / 60) } lens.render = draw
  rolling = true; game.score = shown = score; game.idle = 6; floats = []; cam.blend = 1
  for (let i = 0; i < frames; i++) { cam.free = 9; if (i === wait) swatter.start(player.pos, 1.25); tick(1 / 60); await frame({ui: 1}) }
}

// The logged sounds, rendered in step with the frames.
export async function soundtrack() {
  const rate = 48000, off = new OfflineAudioContext(2, Math.ceil(count / 60 * rate), rate), go = off.resume.bind(off), Context = window.AudioContext, every = window.setInterval
  Object.defineProperty(off, 'state', {get: () => 'running'}); off.resume = () => {}
  let music = () => {}, i = 0; window.AudioContext = function () { return off }; window.setInterval = f => { music = f; return 0 }
  const sound = createAudio(); sound.toggle(); window.AudioContext = Context; window.setInterval = every
  const at = n => { while (i < log.length && log[i][0] <= n) { const [, kind, a] = log[i++]; sound[kind](...a) } music() }
  at(0); for (let n = 1; n < count; n++) off.suspend(n / 60).then(() => { at(n); go() })
  const b = await off.startRendering(), l = b.getChannelData(0), r = b.getChannelData(1), v = new DataView(new ArrayBuffer(44 + l.length * 4)), str = (o, t) => [...t].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + l.length * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, l.length * 4, true)
  for (let k = 0; k < l.length; k++) { v.setInt16(44 + k * 4, Math.max(-1, Math.min(1, l[k])) * 32767, true); v.setInt16(46 + k * 4, Math.max(-1, Math.min(1, r[k])) * 32767, true) }
  await fetch('http://localhost:5210/wav', {method: 'POST', body: v.buffer}); return log.filter(x => x[1] === 'play').length
}

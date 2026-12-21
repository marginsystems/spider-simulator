import './style.css'
import * as T from 'three'
import {createLens} from './lens.js'
import {loadWorld} from './world.js'
import {createSpider, RIDE} from './spider.js'
import {createPlayer, START} from './player.js'
import {createSilk} from './silk.js'
import {createFlies} from './flies.js'
import {createSwatter} from './swatter.js'
import {createAudio} from './audio.js'
import {screen as hairScreen} from './hair.js'

const $ = s => document.querySelector(s), V = T.Vector3, {clamp, lerp, smoothstep, damp} = T.MathUtils
const query = new URLSearchParams(location.search), TEST = import.meta.env.DEV && query.has('test'), coarse = matchMedia('(pointer:coarse)').matches
if (TEST) { window.errs = []; for (const k of ['error', 'warn']) { const f = console[k]; console[k] = (...a) => { errs.push(a.map(String).join(' ').slice(0, 1500)); f(...a) } } }
const ROUND = 75, scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 1, .0035, 14)
const audio = createAudio()
const sun = new T.DirectionalLight(0xffffff, 1), close = new T.DirectionalLight(0x000000, 1)
let lens, world, spider, player, silk, flies, swatter

// ---------------------------------------------------------------- interface
function swap(el, text) { if (el.textContent === text) return; el.textContent = text; el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap') }
function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') }
let toastTimer, hintTimer
function toast(text, bad = false, ms = 1100) { const t = $('#toast'); t.textContent = text; t.classList.toggle('bad', bad); t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms) }
function hint(text, ms = 5200) { const h = $('#hint'); clearTimeout(hintTimer); if (!text) return h.classList.remove('on'); h.textContent = text; h.classList.add('on'); hintTimer = setTimeout(() => h.classList.remove('on'), ms) }
function floater(p, text) { const v = p.clone().project(camera), b = document.createElement('b'); b.textContent = text; b.style.left = clamp(v.x * 50 + 50, 6, 92) + '%'; b.style.top = clamp(50 - v.y * 50, 12, 84) + '%'; $('#floaters').append(b); b.onanimationend = () => b.remove() }
const store = {get() { try { return Number(localStorage.getItem('spider-best')) || 0 } catch { return this.v || 0 } }, set(v) { this.v = v; try { localStorage.setItem('spider-best', v) } catch {} }}

// ---------------------------------------------------------------- state
const game = {screen: 'loading', time: ROUND, score: 0, combo: 0, comboTime: 0, best: 0, caught: 0, topCombo: 0, swing: 0, idle: 0, onTable: 0, attack: 0, over: 0, reason: '', shake: 0, slow: 1, grey: 0, elapsed: 0, taught: 0, tick: 0}
const cam = {yaw: 0, pitch: .24, dist: .1, pos: new V(), look: new V(), fov: 58, free: 0, roll: 0, focus: .1, blend: 0, arm: .1, lean: new V(), dodge: new V(), side: new V(), dir: new V(), gap: 0}
const keys = new Set(), stick = new T.Vector2(), input = new T.Vector2()
let clock = 0, hold = false, last = 0, wasStep = 0
const tmp = new V(), tmp2 = new V(), spin = new V(), at = new V()

function setScreen(name) { game.screen = name; document.body.dataset.screen = name; $('#hud').setAttribute('aria-hidden', name !== 'play') }
function begin() {
  if (!world || game.screen === 'play') return
  if (game.screen === 'pause') { setScreen('play'); lock(); return }
  player.reset(); flies.reset(); swatter.reset(); silk.clear(); silk.hide(0); silk.hide(1); spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.plant(player.surface)
  Object.assign(game, {time: ROUND, score: 0, combo: 0, comboTime: 0, caught: 0, topCombo: 0, swing: 0, idle: 0, onTable: 0, attack: 0, over: 0, slow: 1, grey: 0, shake: 0, elapsed: 0, tick: 0})
  cam.yaw = Math.atan2(-START.look.x, -START.look.z); cam.pitch = .2; $('#points').textContent = '0'; $('#combo').classList.remove('on'); $('#clock').classList.remove('late')
  setScreen('play'); lock(); audio.play('go')
  hint(coarse ? 'Tap Jump, then hold it in the air to swing' : 'Space to jump. Hold it in the air to swing from the lights', 6500)
}
function pause() { if (game.screen !== 'play' || game.over) return; menu('pause', 'Holding', 'still', 'Spiders are very good at this.', 'Keep going') }
function menu(kind, a, b, text, label, results) {
  setScreen(kind); keys.clear(); stick.set(0, 0); hold = false; document.exitPointerLock?.()
  swap($('#titleA'), a); swap($('#titleB'), b); swap($('#story'), text); swap($('#label'), label)
  const r = $('#results'); r.classList.toggle('show', !!results)
  if (results) r.innerHTML = results.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
}
function finish(reason) {
  if (game.over) return
  game.over = 1e-6; game.reason = reason; hint(''); player.release()
}
function results() {
  const top = game.score > store.get(); if (top) store.set(game.score)
  const swat = game.reason === 'swat'
  menu('over', swat ? 'Swatted' : 'Good', swat ? 'flat' : 'morning', swat ? 'When a red outline appears, be on any other part of the table.' : top ? 'The giants are awake and you have a new best.' : `The alarm got you. Your best is ${store.get().toLocaleString('en')}.`, 'Go again',
    [['Score', game.score.toLocaleString('en')], ['Flies', game.caught], ['Best combo', '×' + Math.max(1, game.topCombo)]])
}
function caught(p) {
  game.combo = Math.min(8, game.combo + 1); game.comboTime = 4.5; game.topCombo = Math.max(game.topCombo, game.combo); game.caught++
  const air = player.mode !== 'ground', points = 100 * game.combo * (air ? 2 : 1); game.score += points; game.time = Math.min(ROUND, game.time + 2)
  $('#points').textContent = game.score.toLocaleString('en'); bump($('#points')); $('#combo').textContent = '×' + game.combo; $('#combo').classList.toggle('on', game.combo > 1); if (game.combo > 1) bump($('#combo'))
  floater(p, '+' + points); audio.play('snap', game.combo); game.slow = air ? .35 : .7
  if (air && player.mode === 'swing') toast(['Mid-swing', 'Pendulum snack', 'Fly by'][game.caught % 3]); else if (game.combo === 5) toast('Feast')
}

// ---------------------------------------------------------------- input
const lock = () => { if (!coarse && !TEST) try { $('#world').requestPointerLock?.()?.catch?.(() => {}) } catch {} }
function leap(down) {
  hold = down; $('#leap').classList.toggle('down', down)
  if (game.screen !== 'play' || game.over) return
  if (!down) return player.release()
  if (player.mode === 'ground') player.jump(input, cam.yaw); else if (player.mode === 'air') player.attach(cam.yaw)
}
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && (game.screen === 'play' || !document.activeElement?.matches('button'))) e.preventDefault()
  if (e.repeat) return
  keys.add(e.code)
  if (e.code === 'KeyM') sound()
  else if (game.screen === 'play') { if (e.code === 'Space') leap(true); else if (e.code === 'Escape' || e.code === 'KeyP') pause() }
  else if ((e.code === 'Enter' || e.code === 'Space') && !$('#play').disabled && document.activeElement !== $('#play') && document.activeElement !== $('#sound')) begin()
})
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') leap(false) })
addEventListener('blur', () => { keys.clear(); pause() })
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && game.screen === 'play' && !coarse && !TEST) pause() })
function look(dx, dy, k) { cam.yaw -= dx * k; cam.pitch = clamp(cam.pitch + dy * k, -.75, 1.25); cam.free = 1.6 }
let dragging = null
addEventListener('pointermove', e => { if (game.screen !== 'play') return; if (document.pointerLockElement) look(e.movementX, e.movementY, .0023); else if (dragging && dragging.id === e.pointerId) { look(e.clientX - dragging.x, e.clientY - dragging.y, coarse ? .006 : .004); dragging.x = e.clientX; dragging.y = e.clientY } })
$('#world').addEventListener('pointerdown', e => { if (game.screen !== 'play') return; if (!coarse && !document.pointerLockElement) lock(); dragging = {id: e.pointerId, x: e.clientX, y: e.clientY} })
addEventListener('pointerup', e => { if (dragging?.id === e.pointerId) dragging = null })
const pad = $('#stick'), nub = pad.firstElementChild
const steer = e => { const r = pad.getBoundingClientRect(); stick.set((e.clientX - r.left - r.width / 2) / 40, -(e.clientY - r.top - r.height / 2) / 40).clampLength(0, 1); nub.style.transform = `translate(${stick.x * 34}px,${-stick.y * 34}px)` }
pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); steer(e) }); pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) steer(e) }); pad.addEventListener('lostpointercapture', () => { stick.set(0, 0); nub.style.transform = '' })
$('#leap').addEventListener('pointerdown', e => { e.preventDefault(); $('#leap').setPointerCapture(e.pointerId); leap(true) }); $('#leap').addEventListener('lostpointercapture', () => leap(false))
function sound() { const on = audio.toggle(), b = $('#sound'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on') }
$('#sound').onclick = sound; $('#pause').onclick = pause; $('#play').onclick = begin

// ---------------------------------------------------------------- particles: dust in the beams and crumbs under the swatter
function createDust() {
  const n = 700, p = new Float32Array(n * 3), k = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) { p.set([(Math.random() - .5) * 2, Math.random() * .75, (Math.random() - .5) * 1.3], i * 3); k.set([Math.random() * 6.28, .4 + Math.random()], i * 2) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('k', new T.BufferAttribute(k, 2))
  const m = new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: {time: {value: 0}, screen: hairScreen, map: {value: null}, matrix: {value: new T.Matrix4()}}, vertexShader: `#include <packing>
    attribute vec2 k;uniform float time;uniform vec2 screen;uniform sampler2D map;uniform mat4 matrix;varying float vL;
    void main(){vec3 p=position+vec3(sin(time*.21*k.y+k.x),sin(time*.17+k.x*3.)*.6,cos(time*.19*k.y+k.x*2.))*.035;vec4 s=matrix*vec4(p,1.);s.xyz/=s.w;vL=step(s.z-.001,unpackRGBAToDepth(texture2D(map,s.xy)));
    vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(.00042*k.y*projectionMatrix[1][1]*screen.y/-v.z,1.2,26.);vL*=min(1.,.03/-v.z+.3)*smoothstep(.01,.04,-v.z);}`,
    fragmentShader: 'varying float vL;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(2.4,1.8,1.15)*smoothstep(.5,.1,d)*vL,1.);}'})
  const o = new T.Points(g, m); o.frustumCulled = false; scene.add(o); return m.uniforms
}
function createCrumbs() {
  const n = 90, geo = new T.IcosahedronGeometry(1, 0), mat = new T.MeshStandardMaterial({color: 0x9a5f2c, roughness: .9}), mesh = new T.InstancedMesh(geo, mat, n), list = []
  mesh.castShadow = true; mesh.frustumCulled = false; mesh.count = n; scene.add(mesh)
  for (let i = 0; i < n; i++) list.push({p: new V(0, -9, 0), v: new V(), s: 0, r: Math.random() * 6})
  const m = new T.Matrix4(), q = new T.Quaternion(), s = new V()
  return {burst(at, floor, amount = 60, power = 1) { let k = 0; for (const c of list) { if (k >= amount) break; if (c.s > .0002) continue; k++; const a = Math.random() * 6.28, r = .035 + Math.random() * .03; c.p.set(at.x + Math.cos(a) * r, floor + .003, at.z + Math.sin(a) * r); c.v.set(Math.cos(a) * (.1 + Math.random() * .35), .15 + Math.random() * .5, Math.sin(a) * (.1 + Math.random() * .35)).multiplyScalar(power); c.s = .0006 + Math.random() * .0016; c.f = floor } },
    update(dt) { for (let i = 0; i < n; i++) { const c = list[i]; if (c.s > .0001) { c.v.y -= 2.4 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < c.f + c.s) { c.p.y = c.f + c.s; c.v.y *= -.35; c.v.x *= .7; c.v.z *= .7 } c.s *= Math.exp(-dt * .55); c.r += dt * 9 * c.v.length() } else c.s = 0; mesh.setMatrixAt(i, m.compose(c.p, q.setFromAxisAngle(s.set(.5, .7, .5).normalize(), c.r), s.setScalar(Math.max(c.s, 1e-7)))) } mesh.instanceMatrix.needsUpdate = true }}
}
let dust, crumbs

// ---------------------------------------------------------------- loop
const events = {
  jump: () => { audio.play('jump'); game.idle = 0 },
  attach: p => { audio.play('thwip'); game.taught = 2; hint('') },
  release: (p, far) => { audio.play('release'); game.swing = Math.max(game.swing, far); silk.leave(p, tmp.copy(p).setY(p.y - player.rope * .55), 0, 3) },
  land: (hard, fell) => { audio.play('land', clamp(fell, .2, 1)); if (player.launch.distanceTo(player.pos) > .05) silk.leave(player.launch, tmp.copy(player.pos).addScaledVector(player.up, -RIDE * .0008), .012 + player.launch.distanceTo(player.pos) * .05) },
  rescue: () => { toast('Saved by the dragline'); audio.play('thwip'); game.combo = 0; $('#combo').classList.remove('on') }
}
const swat = {
  lock: () => audio.play('lock'), swing: () => audio.play('swing'),
  hit(inside, near, p, floor) {
    audio.play('slam'); crumbs.burst(p, floor); const d = p.distanceTo(player.pos); game.shake = Math.max(game.shake, clamp(1.15 - d * 1.6, .25, 1))
    if (inside && !game.over && exposed()) { finish('swat'); audio.play('squash') }
    else if (near && !game.over) { game.score += 250; $('#points').textContent = game.score.toLocaleString('en'); bump($('#points')); toast('Close one +250') }
  }
}
function control(dt) {
  const down = (a, b) => keys.has(a) || keys.has(b) ? 1 : 0
  input.set(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown')).add(stick).clampLength(0, 1)
  if (game.over || game.screen !== 'play') input.set(0, 0)
  // Holding the key through a jump throws silk at the top of the arc.
  if (hold && player.mode === 'air' && player.airTime > .17 && player.vel.y < .22 && !game.over) player.attach(cam.yaw)
}
function rules(dt, real) {
  if (game.over) { game.over += real; game.slow = damp(game.slow, game.reason === 'swat' ? .55 : .25, 6, dt); game.grey = damp(game.grey, .75, 2.4, dt); player.squash = game.reason === 'swat' ? 1 : 0; if (game.over > (game.reason === 'swat' ? 2.3 : 2.4) && game.screen === 'play') results(); return }
  game.elapsed += dt; game.time -= dt; game.slow = damp(game.slow, 1, 5, dt)
  if (game.combo && (game.comboTime -= dt * (player.mode === 'ground' ? 1 : .45)) <= 0) { game.combo = 0; $('#combo').classList.remove('on') }
  const shown = Math.max(0, Math.ceil(game.time)); if (shown !== game.tick) { game.tick = shown; $('#time').textContent = shown; if (shown <= 10) { audio.play('tick'); $('#clock').classList.add('late') } else $('#clock').classList.remove('late') }
  $('#ring').style.strokeDashoffset = 1 - Math.max(0, game.time / ROUND)
  if (game.time <= 0) { finish('time'); audio.play('alarm'); toast('Alarm!', true, 1700); return }
  // The swatter goes for spiders that stay on the ground.
  game.onTable = player.mode === 'ground' ? game.onTable + dt : Math.max(0, game.onTable - dt * 2.2); game.attack -= dt
  const patience = lerp(6.5, 2.6, clamp(game.elapsed / 90, 0, 1))
  if (game.elapsed > 13 && game.attack <= 0 && game.onTable > patience && swatter.phase === 'away' && player.up.y > .5 && Math.abs(player.pos.x) < .86 && Math.abs(player.pos.z) < .48 && exposed()) { swatter.start(player.pos, lerp(1, 1.7, clamp(game.elapsed / 100, 0, 1))); game.attack = lerp(6, 3, clamp(game.elapsed / 90, 0, 1)); audio.play('warn'); toast('Move!', true, 900) }
}
// A leaping spider bends its arc toward a fly that is close and roughly ahead.
function pounce(dt) {
  if (player.mode !== 'air' && player.mode !== 'swing' || game.over) return
  let best = null, near = .15
  for (const f of flies.flies) if (f.alive) { const d = f.pos.distanceTo(player.pos); if (d < near && tmp.subVectors(f.pos, player.pos).dot(player.vel) > d * player.vel.length() * .45) { near = d; best = f } }
  if (best) player.vel.addScaledVector(tmp.subVectors(best.pos, player.pos).normalize(), (player.mode === 'swing' ? 3.2 : 4.6) * (1 - near / .19) * dt)
}
// Under a plate or between two books the swatter cannot reach.
const exposed = () => { ray.origin.copy(player.pos); ray.direction.set(0, 1, 0); const h = world.bvh.raycastFirst(ray, T.DoubleSide); return !h || h.distance > .3 }
const ray = new T.Ray(), fan = new V(), UP = new V(0, 1, 0), FAN = [[0, .5], [.6, .15], [-.6, .15], [1.2, .2], [-1.2, .2], [0, 1.1], [2, .2], [-2, .2], [Math.PI, .2]]
function frameCamera(dt, real) {
  const portrait = camera.aspect < 1, fly = player.mode !== 'ground'
  if (game.screen === 'menu' || game.screen === 'loading') {
    // Portrait shot: the spider looks at whoever is holding the screen.
    const t = clock * .16, a = Math.atan2(player.forward.x, player.forward.z) + .1 + Math.sin(t) * .2, d = portrait ? .064 : .05 + Math.sin(t * .7) * .003
    at.copy(player.pos).addScaledVector(player.up, .001); cam.pos.set(at.x + Math.sin(a) * d, at.y + .004 + Math.sin(t * 1.3) * .0015, at.z + Math.cos(a) * d)
    tmp.subVectors(at, cam.pos).normalize(); tmp2.set(-tmp.z, 0, tmp.x)
    cam.look.copy(at).addScaledVector(tmp2, portrait ? 0 : -.0125); if (portrait) cam.look.y -= .013
    camera.position.copy(cam.pos); camera.lookAt(cam.look); cam.fov = portrait ? 52 : 38; cam.focus = d - .006; cam.blend = 0; cam.roll = 0
  } else {
    cam.blend = Math.min(1, cam.blend + real * .85); const ease = 1 - Math.pow(1 - cam.blend, 4)
    cam.free = Math.max(0, cam.free - real); if (game.screen === 'over') cam.yaw += real * .1
    if (cam.free === 0 && !game.over) { // ease in behind the direction of travel
      const h = Math.hypot(player.vel.x, player.vel.z)
      if (h > .05) { const want = Math.atan2(-player.vel.x, -player.vel.z), diff = Math.atan2(Math.sin(want - cam.yaw), Math.cos(want - cam.yaw)); if (Math.abs(diff) < 2.3) cam.yaw += diff * (1 - Math.exp(-dt * (fly ? 1.5 : .8))) }
      cam.pitch = damp(cam.pitch, fly ? .1 : .27, .7, dt)
    }
    const speed = player.vel.length(), want = (player.mode === 'swing' ? .118 : fly ? .105 : .07) * (portrait ? 1.35 : 1) * (game.over ? .75 : 1)
    cam.dist = damp(cam.dist, want, 3.2, dt)
    // Rise to the framing point only as far as there is room above the spider.
    const lift = .011 + cam.dist * .07; ray.origin.copy(player.pos); ray.direction.copy(player.up).multiplyScalar(.6).add(tmp.set(0, .4, 0)).normalize(); const roof = world.bvh.raycastFirst(ray, T.DoubleSide)
    at.copy(player.pos).addScaledVector(ray.direction, Math.min(lift, roof ? Math.max(0, roof.distance - .006) : lift))
    if (cam.smooth) cam.smooth.lerp(at, 1 - Math.exp(-dt * (fly ? 17 : 14))); else cam.smooth = at.clone(); if (cam.smooth.distanceTo(at) > .25) cam.smooth.copy(at)
    tmp.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch))
    // On a wall or an underside, swing out to the open side of the surface so the spider is never behind it.
    cam.lean.lerp(tmp2.copy(player.up).multiplyScalar(player.mode === 'ground' ? clamp(1.15 - player.up.y * 1.25, 0, 1.5) : 0), 1 - Math.exp(-dt * 3.2)); tmp.add(cam.lean).normalize()
    // Stay outside the cake.
    tmp2.subVectors(cam.smooth, player.pos); const gap = tmp2.length(); if (gap > 1e-5) { ray.origin.copy(player.pos); ray.direction.copy(tmp2).multiplyScalar(1 / gap); const block = world.bvh.raycastFirst(ray, T.DoubleSide); if (block && block.distance < gap + .003) cam.smooth.copy(player.pos).addScaledVector(ray.direction, Math.max(0, block.distance - .004)) }
    // Look for open air: try the wanted angle, then a fan around it, and ease toward the roomiest.
    const reach = cam.dist + .012, open = d => { ray.origin.copy(cam.smooth); ray.direction.copy(d); const h = world.bvh.raycastFirst(ray, T.DoubleSide); return h ? Math.min(h.distance, reach) : reach }
    let best = open(tmp), pick = null
    if (best < reach * .8) for (const [yaw, lift] of FAN) {
      const d = fan.copy(tmp).applyAxisAngle(UP, yaw); d.y += lift; d.normalize(); const free = open(d) * (.72 + .28 * d.dot(tmp)); if (free > best * 1.12) { best = free; pick = (cam.pick ??= new V()).copy(d) }
    }
    cam.dodge.lerp(pick ? fan.copy(pick).sub(tmp) : fan.set(0, 0, 0), 1 - Math.exp(-dt * (pick ? 7 : 2.2))); tmp.add(cam.dodge).normalize()
    const free = open(tmp), room = free < reach ? Math.max(.001, Math.min(free * .9, free - .008)) : cam.dist
    cam.arm = room < cam.arm ? Math.min(room * 1.02, damp(cam.arm, room, 30, dt)) : damp(cam.arm, room, 4, dt)
    cam.pos.copy(cam.smooth).addScaledVector(tmp, cam.arm)
    // Whatever happened above, the spider stays in sight. If that would push the lens into its fur, find another side.
    tmp2.subVectors(cam.pos, player.pos); let far = Math.max(1e-4, tmp2.length()); tmp2.divideScalar(far); const sight = (d, max) => { ray.origin.copy(player.pos); ray.direction.copy(d); const h = world.bvh.raycastFirst(ray, T.DoubleSide); return h && h.distance < max + .004 ? Math.max(h.distance * .5, h.distance - .004) : max }
    let clear = sight(tmp2, far)
    if (clear < .042) { let top = clear; const side = cam.side.copy(tmp2); for (const [yaw, lift] of FAN) { const d = fan.copy(side).applyAxisAngle(UP, yaw); d.y += lift; d.normalize(); const free = sight(d, cam.dist), k = Math.min(free, .06) * (.7 + .3 * d.dot(side)); if (k > top * 1.05) { top = k; clear = free; tmp2.copy(d) } } }
    // Ease the angle and the distance separately so the view swings round and never cuts.
    if (!cam.gap) { cam.gap = clear; cam.dir.copy(tmp2) }
    cam.dir.lerp(tmp2, 1 - Math.exp(-dt * 13)); if (cam.dir.lengthSq() < .05) cam.dir.y += .3; cam.dir.normalize(); cam.gap = damp(cam.gap, clear, clear < cam.gap ? 16 : 5, dt)
    cam.pos.copy(player.pos).addScaledVector(cam.dir, Math.max(.005, Math.min(cam.gap, sight(cam.dir, cam.gap))))
    cam.look.copy(cam.smooth).addScaledVector(cam.dir, -.05); cam.look.y += .004
    const k = ease; camera.position.lerpVectors(camera.position, cam.pos, k < 1 ? k * .14 + (k > .97 ? .86 : 0) : 1)
    tmp2.copy(cam.look); if (k < 1) tmp2.lerp(player.pos, 1 - k); camera.lookAt(tmp2)
    right: { const side = tmp2.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)).dot(player.vel); cam.roll = damp(cam.roll, fly ? -side * .13 : 0, 4, dt); camera.rotateZ(cam.roll) }
    if (game.shake > .001) { const s = game.shake * game.shake * .02; camera.rotateX(Math.sin(clock * 91) * s); camera.rotateY(Math.sin(clock * 77 + 2) * s); camera.rotateZ(Math.sin(clock * 63 + 1) * s * 1.6); game.shake *= Math.exp(-real * 6) }
    cam.fov = damp(cam.fov, (portrait ? 74 : 60) + clamp(speed - .25, 0, 1.4) * 15, 5, dt); cam.focus = Math.max(.02, camera.position.distanceTo(player.pos))
  }
  if (Math.abs(camera.fov - cam.fov) > .01) { camera.fov = cam.fov; camera.updateProjectionMatrix() }
  camera.updateMatrixWorld()
}
function interfaceMarks(near) {
  const ret = $('#reticle'), prey = $('#prey'), playing = game.screen === 'play' && !game.over, best = player.best
  const showR = playing && best && player.mode !== 'swing' && player.mode === 'air'
  if (best) { tmp.copy(best).project(camera); if (tmp.z < 1) ret.style.transform = `translate(${(tmp.x * 50 + 50) * innerWidth / 100}px,${(50 - tmp.y * 50) * innerHeight / 100}px)` }
  ret.style.setProperty('--s', showR ? 1 : .4); ret.style.setProperty('--o', showR ? 1 : 0)
  if (near && playing) {
    tmp.copy(near.pos).project(camera); let x = tmp.x, y = tmp.y; const behind = tmp.z > 1; if (behind) { x = -x; y = -Math.abs(y) - 1 }
    const off = behind || Math.abs(x) > .93 || Math.abs(y) > .86; let r = 0
    if (off) { const k = Math.max(Math.abs(x) / .92, Math.abs(y) / .8, 1e-3); x /= k; y /= k; r = Math.atan2(-x * innerWidth, -y * innerHeight) * 180 / Math.PI }
    prey.style.transform = `translate(${(x * 50 + 50) * innerWidth / 100}px,${(50 - y * 50) * innerHeight / 100}px)`; prey.style.setProperty('--r', (off ? r : 0) + 'deg'); prey.style.setProperty('--o', 1)
  } else prey.style.setProperty('--o', 0)
}
const spinner = new V(), idleLook = {yaw: 0, wave: 0}
function tick(real) {
  if (game.screen === 'pause') { audio.update({}); return }
  const dt = real * game.slow; clock += dt
  const playing = game.screen === 'play'
  control(dt)
  if (playing) { if (game.over && game.reason === 'swat') player.vel.set(0, 0, 0); else { pounce(dt); player.update(dt, input, cam.yaw) } rules(dt, real) }
  const moving = player.vel.length() > .02 || player.mode !== 'ground'; game.idle = moving ? 0 : game.idle + dt
  // Left alone, it turns around to see who is playing.
  const curious = playing && !game.over && game.idle > 3.2
  if (curious) { tmp.subVectors(camera.position, player.pos); tmp.addScaledVector(player.up, -tmp.dot(player.up)).normalize(); const turn = player.forward.angleTo(tmp); if (turn > .06) { if (turn > 3) tmp.addScaledVector(tmp2.crossVectors(player.up, player.forward), .3); player.forward.lerp(tmp, 1 - Math.exp(-dt * 3.4)).normalize(); player.up && player.update(0, input, cam.yaw) } }
  const intro = game.screen === 'menu' || game.screen === 'loading', wave = intro ? (Math.sin(clock * .7) > .55 ? 1 : 0) : curious && game.idle > 4.6 && game.idle % 6 < 2.6 ? 1 : 0
  spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation)
  player.squashNow = damp(player.squashNow || 0, playing && player.squash ? 1 : 0, 34, real); if (game.screen === 'over') player.squashNow = player.squash ? 1 : 0
  spider.update(dt, {grounded: player.mode === 'ground', velocity: player.vel, surface: player.surface, wave, tuck: player.mode === 'swing' ? .85 : clamp((player.airTime - .25) * 2, 0, .35), squash: player.squashNow, crouch: clamp(player.landing, 0, 1), lookYaw: intro ? Math.sin(clock * .8) * .1 : Math.sin(clock * 1.3) * .05 * (moving ? 0 : 1), lookPitch: intro ? -.06 : 0})
  if (player.mode === 'ground' && moving && playing && clock - wasStep > .055) { wasStep = clock; audio.play('step', clamp(player.vel.length() / .19, 0, 1)) }
  const hunt = flies.update(dt, clock, playing && !game.over ? player.pos : spinner.set(0, -9, 0), player.mode !== 'ground', caught)
  swatter.update(dt, player.pos, player.vel, player.mode === 'ground', swat)
  spider.root.updateMatrixWorld(true); spinner.copy(spider.spinneret).applyMatrix4(spider.body.matrixWorld)
  if (player.anchor) { tmp.copy(player.anchor); silk.live(0, spinner, tmp, {wobble: Math.exp(-player.swingTime * 4) * 2.4, width: .00034}); silk.hide(1) }
  else { silk.hide(0); if (player.mode === 'air' && player.airTime > .02) silk.live(1, player.launch, spinner, {sag: .008 + player.airTime * .012, width: .0002, alpha: .75}); else silk.hide(1) }
  silk.update(dt, clock); crumbs.update(dt)
  frameCamera(dt, real)
  // The close shadow map follows the action.
  tmp.copy(player.pos); if (swatter.phase !== 'away') tmp.lerp(swatter.at, .3)
  close.target.position.copy(tmp); close.position.copy(tmp).addScaledVector(world.sunDir, .5); close.target.updateMatrixWorld(); close.updateMatrixWorld()
  dust.time.value = clock; dust.map.value = sun.shadow.map?.texture; dust.matrix.value.copy(sun.shadow.matrix)
  hairScreen.value.set(...lens.size())
  interfaceMarks(hunt.near); audio.update({fly: hunt.nearest, level: playing ? clamp(game.combo / 5 + (player.mode === 'swing' ? .4 : 0), .15, 1) : 0})
  const speed = clamp((player.vel.length() - .7) * .9, 0, 1)
  lens.render({time: clock, focus: cam.focus, aperture: intro ? 1.25 : lerp(.8, .5, clamp(cam.dist * 8 - .5, 0, 1)), speed: playing ? speed : 0, exposure: EXPOSURE, grey: game.screen === 'play' || game.screen === 'over' ? game.grey : 0})
}
const EXPOSURE = Number(query.get('ev')) || .8
function loop(now) { const ms = now - last; last = now; if (!window.__manual) { tick(Math.min(.05, ms / 1000)); if (ms < 200) lens.adapt(ms) } requestAnimationFrame(loop) }

async function start() {
  lens = createLens($('#world'), scene, camera, sun)
  const total = __BYTES__
  world = await loadWorld(scene, lens.renderer, n => { $('#bar').style.transform = `scaleX(${Math.min(1, n / total)})` })
  sun.color.setRGB(1, .8, .56); sun.intensity = world.level.sunEnergy; sun.castShadow = close.castShadow = true
  sun.position.copy(world.sunDir).multiplyScalar(2.2).add(tmp.set(0, .1, 0)); sun.target.position.set(0, .1, 0)
  sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, {left: -1.3, right: 1.3, top: 1, bottom: -1, near: .3, far: 4.4}); sun.shadow.bias = -.00012; sun.shadow.normalBias = .0012; sun.shadow.radius = 1.4
  close.shadow.mapSize.set(2048, 2048); Object.assign(close.shadow.camera, {left: -.13, right: .13, top: .13, bottom: -.13, near: .02, far: .85}); close.shadow.bias = -.0005; close.shadow.normalBias = .00012; close.shadow.radius = 2
  scene.add(sun, sun.target, close, close.target)
  sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true
  // Photograph the kitchen from the middle of the table for every reflection.
  const probe = new T.WebGLCubeRenderTarget(512, {type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter}), eye = new T.CubeCamera(.01, 12, probe); eye.position.set(.08, .16, -.02); scene.add(eye); eye.update(lens.renderer, scene); scene.remove(eye)
  const pm = new T.PMREMGenerator(lens.renderer); scene.environment = pm.fromCubemap(probe.texture).texture; probe.dispose(); pm.dispose()
  spider = createSpider({density: Number(query.get('fur')) || (coarse ? .45 : 1)}); scene.add(spider.root)
  player = createPlayer(world.bvh, world.anchors, events); player.reset(); silk = createSilk(scene); flies = createFlies(scene, world.bvh, world.anchors); flies.reset(); swatter = createSwatter(scene, world.bvh)
  dust = createDust(); crumbs = createCrumbs()
  spider.root.position.copy(player.pos); spider.root.quaternion.copy(player.orientation); spider.plant(player.surface)
  setScreen('menu'); tick(.016)
  $('#play').disabled = false; swap($('#label'), 'Start hunting')
  if (TEST) Object.assign(window, {audio, game, player, cam, camera, lens, scene, swatter, flies, spider, silk, tick, input, keys, leap, begin, T, world, sun, close})
  if (TEST) window.setClock = v => { clock = v; wasStep = 0 }
  if (TEST) window.shot = (p, l, fov = 60, focus = .1, ev = EXPOSURE, ap = 1) => { window.__manual = 1; camera.position.set(...p); camera.up.set(0, 1, 0); camera.lookAt(...l); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); lens.render({time: 1, focus, aperture: ap, exposure: ev}) }
  requestAnimationFrame(t => { last = t; loop(t) })
}
start().catch(e => { console.error(e); $('#play').disabled = true; swap($('#label'), 'Could not load'); swap($('#story'), 'This game needs WebGL 2 and a working connection. Reload to try again.') })

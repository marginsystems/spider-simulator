import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createLifecycle, disposeScene, releaseRenderer} from '../src/lifecycle.js'
import {createSteady} from '../src/steady.js'
import {createLens} from '../src/lens.js'
import {createMirror, mirror} from '../src/mirror.js'
import {createRoom} from '../src/room.js'
import {createSky} from '../src/sky.js'
import {createWorldDisposer} from '../src/world.js'
import {createAudio} from '../src/audio.js'

function createHarness({hidden = false, startNow = 1000} = {}) {
  const doc = Object.assign(new EventTarget(), {hidden})
  const win = new EventTarget()
  const canvas = new EventTarget()
  const pendingRaf = new Map()
  const pendingTimers = new Map()
  let nextRaf = 1
  let nextTimer = 1
  let clock = startNow
  let rafScheduledCount = 0
  let rafCancelledCount = 0

  const raf = fn => {
    const id = nextRaf++
    rafScheduledCount++
    pendingRaf.set(id, fn)
    return id
  }
  const caf = id => {
    if (pendingRaf.delete(id)) rafCancelledCount++
  }
  const setTimer = (fn, ms) => {
    const id = nextTimer++
    pendingTimers.set(id, {fn, at: clock + ms})
    return id
  }
  const clearTimer = id => {
    pendingTimers.delete(id)
  }
  const now = () => clock
  const setHidden = value => {
    doc.hidden = value
    doc.dispatchEvent(new Event('visibilitychange'))
  }
  const stepFrame = (timestamp = (clock += 16)) => {
    assert.ok(pendingRaf.size <= 1, `expected at most 1 pending RAF, saw ${pendingRaf.size}`)
    const entries = [...pendingRaf.entries()]
    pendingRaf.clear()
    for (const [, fn] of entries) fn(timestamp)
  }
  const advanceTimers = ms => {
    clock += ms
    for (const [id, entry] of [...pendingTimers.entries()]) {
      if (entry.at <= clock) {
        pendingTimers.delete(id)
        entry.fn()
      }
    }
  }
  const pageHide = persisted => {
    const ev = new Event('pagehide')
    Object.defineProperty(ev, 'persisted', {value: persisted})
    win.dispatchEvent(ev)
  }
  const pageShow = persisted => {
    const ev = new Event('pageshow')
    Object.defineProperty(ev, 'persisted', {value: persisted})
    win.dispatchEvent(ev)
  }

  return {
    doc,
    win,
    canvas,
    pendingRaf,
    pendingTimers,
    raf,
    caf,
    setTimer,
    clearTimer,
    now,
    setHidden,
    stepFrame,
    advanceTimers,
    pageHide,
    pageShow,
    setClock(v) { clock = v },
    get clock() { return clock },
    get rafScheduledCount() { return rafScheduledCount },
    get rafCancelledCount() { return rafCancelledCount }
  }
}

test('single stored rafId prevents duplicate RAF chains across hide/show cycles and resets dt on resume', () => {
  const h = createHarness({hidden: false, startNow: 1000})
  const frames = []
  let hides = 0
  let shows = 0
  const lc = createLifecycle({
    onFrame(ms, t) {
      assert.equal(lc.rafId, null, 'rafId is cleared before rescheduling')
      frames.push({ms, t})
    },
    onHide() { hides++ },
    onShow() { shows++ },
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now
  })

  assert.equal(lc.rafId, null)
  assert.equal(lc.scheduleFrame(), true)
  assert.equal(lc.scheduleFrame(), false, 'duplicate scheduleFrame is a no-op')
  assert.equal(h.pendingRaf.size, 1)

  h.stepFrame(1000)
  assert.equal(frames.length, 1)
  assert.equal(frames[0].ms, 0)
  assert.equal(h.pendingRaf.size, 1)

  h.stepFrame(1016)
  assert.equal(frames.length, 2)
  assert.equal(frames[1].ms, 16)

  // Rapid hide/show cycles never leave more than one pending RAF.
  for (let i = 0; i < 6; i++) {
    h.setHidden(true)
    assert.equal(lc.rafId, null)
    assert.equal(h.pendingRaf.size, 0)
    h.setClock(h.clock + 60_000)
    h.setHidden(false)
    assert.notEqual(lc.rafId, null)
    assert.equal(h.pendingRaf.size, 1)
    // Redundant visible visibilitychange must not spawn a second RAF chain.
    h.setHidden(false)
    assert.equal(h.pendingRaf.size, 1)
  }
  assert.equal(hides, 6)
  assert.equal(shows, 12)

  // Next frame after a 60s hidden pause gets a clamped small delta, not 60,000 ms.
  h.stepFrame(h.clock + 12)
  assert.equal(frames.at(-1).ms, 12)

  // Slightly earlier RAF timestamp than performance.now() clamps to 0 (never negative).
  h.setHidden(true)
  h.setClock(500_000)
  h.setHidden(false)
  h.stepFrame(499_995)
  assert.equal(frames.at(-1).ms, 0)

  lc.dispose()
  assert.equal(h.pendingRaf.size, 0)
})

test('hidden initial start defers scheduling until the tab becomes visible', () => {
  const h = createHarness({hidden: true, startNow: 2000})
  const frames = []
  const lc = createLifecycle({
    onFrame(ms, t) { frames.push({ms, t}) },
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now
  })

  assert.equal(lc.scheduleFrame(), false)
  assert.equal(lc.rafId, null)
  assert.equal(h.rafScheduledCount, 0)
  assert.equal(h.pendingRaf.size, 0)

  h.setClock(5000)
  h.setHidden(false)
  assert.equal(h.pendingRaf.size, 1)
  assert.equal(lc.last, 5000)

  h.stepFrame(5016)
  assert.deepEqual(frames, [{ms: 16, t: 5016}])
  lc.dispose()
})

test('webglcontextlost calls preventDefault, pauses RAF, guards timeout, and resumes on restore', async () => {
  const h = createHarness({hidden: false, startNow: 1000})
  let frames = 0
  let restoredCalls = 0
  let stuckWhy = null
  let resolveRestore
  const lc = createLifecycle({
    onFrame() { frames++ },
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now,
    setTimer: h.setTimer,
    clearTimer: h.clearTimer
  })
  lc.watchContext(h.canvas, {
    restore: () => new Promise(r => { resolveRestore = r }),
    onRestored() { restoredCalls++ },
    onStuck(why) { stuckWhy = why },
    timeoutMs: 6000
  })

  lc.scheduleFrame()
  h.stepFrame(1016)
  assert.equal(frames, 1)
  assert.equal(h.pendingRaf.size, 1)

  const lostEvent = new Event('webglcontextlost', {cancelable: true})
  h.canvas.dispatchEvent(lostEvent)
  assert.equal(lostEvent.defaultPrevented, true, 'must call event.preventDefault()')
  assert.equal(lc.lost, true)
  assert.equal(lc.rafId, null)
  assert.equal(h.pendingRaf.size, 0)
  assert.equal(lc.scheduleFrame(), false, 'cannot schedule while lost')

  // Visibility flip while lost must not resume RAF.
  h.setHidden(true)
  h.setHidden(false)
  assert.equal(h.pendingRaf.size, 0)

  // Restore arms a fresh 6000ms timer covering the await, clears it when restore settles, resets last, and resumes RAF.
  h.advanceTimers(3000)
  assert.equal(stuckWhy, null)
  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(h.pendingTimers.size, 1, 'restore keeps a stuck timer armed until async restore settles')
  assert.equal(lc.lost, true, 'remains lost until async restore settles')
  assert.equal(h.pendingRaf.size, 0)

  // Advancing past the original lost deadline (3000 + 4000 > 6000) does not fire stuck because restore got a fresh 6000ms window.
  h.advanceTimers(4000)
  assert.equal(stuckWhy, null)

  h.setClock(9000)
  resolveRestore()
  await Promise.resolve()
  await Promise.resolve()

  assert.equal(h.pendingTimers.size, 0, 'stuck timer cleared once restore settles')
  assert.equal(lc.lost, false)
  assert.equal(restoredCalls, 1)
  assert.equal(lc.last, 9000)
  assert.equal(h.pendingRaf.size, 1)
  h.advanceTimers(10000)
  assert.equal(stuckWhy, null)

  h.stepFrame(9016)
  assert.equal(frames, 2)
  lc.dispose()
})

test('hung async restore fires onStuck after timeoutMs and ignores late resolution', async () => {
  const h = createHarness({hidden: false, startNow: 1000})
  let restoredCalls = 0
  let stuckWhy = null
  let resolveRestore
  const lc = createLifecycle({
    onFrame() {},
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now,
    setTimer: h.setTimer,
    clearTimer: h.clearTimer
  })
  lc.watchContext(h.canvas, {
    restore: () => new Promise(r => { resolveRestore = r }),
    onRestored() { restoredCalls++ },
    onStuck(why) { stuckWhy = why },
    timeoutMs: 6000
  })

  lc.scheduleFrame()
  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(h.pendingTimers.size, 1)

  h.advanceTimers(6000)
  assert.equal(stuckWhy, 'The pictures of the kitchen did not come back.')
  assert.equal(lc.lost, true)
  assert.equal(h.pendingRaf.size, 0)

  // Late resolution after timeout must not resume RAF or fire onRestored.
  resolveRestore()
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(restoredCalls, 0)
  assert.equal(lc.lost, true)
  assert.equal(h.pendingRaf.size, 0)
  lc.dispose()
})

test('webglcontextlost timeout fires onStuck if never restored and superseded restores are ignored', async t => {
  t.mock.method(console, 'error', () => {})
  const h = createHarness({hidden: false, startNow: 1000})
  const calls = []
  const resolvers = []
  const rejecters = []
  const lc = createLifecycle({
    onFrame() {},
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now,
    setTimer: h.setTimer,
    clearTimer: h.clearTimer
  })
  lc.watchContext(h.canvas, {
    restore: () => new Promise((res, rej) => { resolvers.push(res); rejecters.push(rej) }),
    onRestored() { calls.push('restored') },
    onStuck(why) { calls.push('stuck:' + why) },
    timeoutMs: 6000
  })

  lc.scheduleFrame()
  // Lost #1 -> Restored #1 (pending) -> Lost #2 (supersedes #1) -> #1 rejects (ignored!) -> Restored #2 -> resolves.
  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(resolvers.length, 1)

  // Superseded by a second loss while restore #1 is still in flight.
  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  rejecters[0](new Error('superseded failure'))
  await Promise.resolve()
  await Promise.resolve()
  assert.deepEqual(calls, [], 'superseded restore rejection must not trigger stuck or restored')
  assert.equal(lc.lost, true)
  assert.equal(h.pendingRaf.size, 0)

  // Also verify a superseded resolution is ignored: Restored #2 starts, Lost #3 supersedes it, #2 resolves.
  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(resolvers.length, 2)
  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  resolvers[1]()
  await Promise.resolve()
  await Promise.resolve()
  assert.deepEqual(calls, [], 'superseded restore resolution must not resume')
  assert.equal(lc.lost, true)
  assert.equal(h.pendingRaf.size, 0)

  // Restored #3 while hidden: clears lost and runs onRestored, but keeps RAF paused until visible.
  h.setHidden(true)
  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  resolvers[2]()
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(lc.lost, false)
  assert.deepEqual(calls, ['restored'])
  assert.equal(h.pendingRaf.size, 0, 'stays paused while hidden')

  h.setHidden(false)
  assert.equal(h.pendingRaf.size, 1, 'resumes once visible')

  // Unrecovered context loss triggers onStuck after 6000ms.
  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  h.advanceTimers(6000)
  assert.equal(calls.length, 2)
  assert.match(calls[1], /^stuck:/)
  lc.dispose()
})

test('bfcache pagehide(persisted: true) preserves state while non-persisted pagehide tears down idempotently', async () => {
  const h = createHarness({hidden: false, startNow: 1000})
  let disposeCount = 0
  let restoredCalls = 0
  let stuckCalls = 0
  let resolveRestore
  const lc = createLifecycle({
    onFrame() {},
    onDispose() { disposeCount++ },
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now,
    setTimer: h.setTimer,
    clearTimer: h.clearTimer
  })
  lc.watchContext(h.canvas, {
    restore: () => new Promise(r => { resolveRestore = r }),
    onRestored() { restoredCalls++ },
    onStuck() { stuckCalls++ }
  })

  lc.scheduleFrame()
  assert.equal(h.pendingRaf.size, 1)

  // BFCache persisted pagehide must NOT dispose.
  h.pageHide(true)
  assert.equal(lc.disposed, false)
  assert.equal(disposeCount, 0)
  assert.equal(h.pendingRaf.size, 1)

  // Persisted pageshow resumes cleanly if RAF had been paused on hide.
  h.setHidden(true)
  assert.equal(h.pendingRaf.size, 0)
  h.doc.hidden = false
  h.pageShow(true)
  assert.equal(h.pendingRaf.size, 1)

  // Start an in-flight restore and trigger non-persisted pagehide.
  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  h.pageHide(false)

  assert.equal(lc.disposed, true)
  assert.equal(disposeCount, 1)
  assert.equal(h.pendingRaf.size, 0)
  assert.equal(h.pendingTimers.size, 0)

  // Repeated non-persisted pagehide or dispose() is strictly idempotent.
  h.pageHide(false)
  lc.dispose()
  assert.equal(disposeCount, 1)

  // In-flight restore settling after dispose must be ignored.
  resolveRestore()
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(restoredCalls, 0)
  assert.equal(stuckCalls, 0)
  assert.equal(h.pendingRaf.size, 0)

  // Post-dispose visibility or context events do nothing.
  h.setHidden(true)
  h.setHidden(false)
  const postLost = new Event('webglcontextlost', {cancelable: true})
  h.canvas.dispatchEvent(postLost)
  assert.equal(postLost.defaultPrevented, false)
  assert.equal(h.pendingRaf.size, 0)
  assert.equal(h.pendingTimers.size, 0)
})

test('source files do not register unconditional beforeunload teardown', () => {
  for (const rel of ['../src/lifecycle.js', '../src/main.js']) {
    const code = readFileSync(new URL(rel, import.meta.url), 'utf8')
    assert.doesNotMatch(code, /beforeunload/, `${rel} must not use beforeunload (preserves bfcache)`)
  }
})

test('disposeScene deduplicates shared geometries, materials, textures, uniform textures, boneTextures, and shadows', () => {
  const counts = new Map()
  const spy = (obj, label) => {
    const orig = obj.dispose?.bind(obj)
    obj.dispose = () => {
      counts.set(label, (counts.get(label) || 0) + 1)
      orig?.()
    }
    return obj
  }

  const scene = new T.Scene()
  const envTex = spy(new T.Texture(), 'envTex')
  const bgTex = spy(new T.Texture(), 'bgTex')
  const sharedTex = spy(new T.Texture(), 'sharedTex')
  const uniformTex = spy(new T.Texture(), 'uniformTex')
  const boneTex = spy(new T.Texture(), 'boneTex')
  const sharedGeo = spy(new T.BoxGeometry(), 'sharedGeo')
  const sharedMat = spy(new T.MeshStandardMaterial({map: sharedTex, normalMap: sharedTex}), 'sharedMat')
  const shaderMat = spy(new T.ShaderMaterial({uniforms: {a: {value: sharedTex}, b: {value: [uniformTex, sharedTex]}}}), 'shaderMat')
  const depthMat = spy(new T.MeshDepthMaterial(), 'depthMat')
  const light = new T.DirectionalLight()
  spy(light.shadow, 'shadow')

  const m1 = new T.Mesh(sharedGeo, sharedMat)
  m1.customDepthMaterial = depthMat
  const m2 = new T.Mesh(sharedGeo, [sharedMat, shaderMat])
  m2.customDepthMaterial = depthMat
  const m3 = new T.Mesh(sharedGeo, sharedMat)
  m3.skeleton = {boneTexture: boneTex}
  const m4 = new T.Mesh(sharedGeo, shaderMat)
  m4.skeleton = {boneTexture: boneTex}

  scene.environment = envTex
  scene.background = bgTex
  scene.add(m1, m2, m3, m4, light)

  const summary = disposeScene(scene)
  assert.deepEqual(summary, {geometries: 1, materials: 3, textures: 5, shadows: 1})
  assert.equal(scene.environment, null)
  assert.equal(scene.background, null)
  for (const label of ['envTex', 'bgTex', 'sharedTex', 'uniformTex', 'boneTex', 'sharedGeo', 'sharedMat', 'shaderMat', 'depthMat', 'shadow']) {
    assert.equal(counts.get(label), 1, `${label} should be disposed exactly once`)
  }

  // Non-texture Color background is left untouched without throwing.
  const colorScene = new T.Scene()
  colorScene.background = new T.Color(0x112233)
  assert.doesNotThrow(() => disposeScene(colorScene))
  assert.ok(colorScene.background instanceof T.Color)
})

test('releaseRenderer disposes renderer and invokes WEBGL_lose_context safely', () => {
  const order = []
  const renderer = {
    getContext() {
      return {
        isContextLost: () => false,
        getExtension(name) {
          assert.equal(name, 'WEBGL_lose_context')
          return {loseContext() { order.push('loseContext') }}
        }
      }
    },
    dispose() { order.push('dispose') }
  }
  releaseRenderer(renderer)
  assert.deepEqual(order, ['dispose', 'loseContext'])

  // Already-lost context skips loseContext().
  let loseCalled = false
  releaseRenderer({
    getContext: () => ({isContextLost: () => true, getExtension: () => ({loseContext() { loseCalled = true }})}),
    dispose() {}
  })
  assert.equal(loseCalled, false)

  // Throwing dispose/getExtension/loseContext and nullish inputs are swallowed safely.
  assert.doesNotThrow(() => releaseRenderer(null))
  assert.doesNotThrow(() => releaseRenderer({
    getContext() { return {getExtension() { throw new Error('boom') }} },
    dispose() { throw new Error('dispose boom') }
  }))
  let throwingLoseInvoked = false
  assert.doesNotThrow(() => releaseRenderer({
    getContext() {
      return {
        isContextLost: () => false,
        getExtension: () => ({
          loseContext() {
            throwingLoseInvoked = true
            throw new Error('loseContext boom')
          }
        })
      }
    },
    dispose() {}
  }))
  assert.equal(throwingLoseInvoked, true)
})

test('createSteady dispose frees render targets and material idempotently', () => {
  const createdMaterials = []
  const pass = (uniforms, fragmentShader) => {
    const m = new T.ShaderMaterial({uniforms, vertexShader: 'void main(){}', fragmentShader})
    createdMaterials.push(m)
    return m
  }
  const frame = new T.WebGLRenderTarget(4, 4, {depthTexture: new T.DepthTexture(4, 4)})
  const common = {frame: {value: frame.texture}, depth: {value: frame.depthTexture}, pixel: {value: new T.Vector2()}, sharp: {value: new T.Vector2()}, aperture: {value: 1}, time: {value: 0}}
  const camera = new T.PerspectiveCamera()

  let targetDisposes = 0
  const origRtDispose = T.WebGLRenderTarget.prototype.dispose
  T.WebGLRenderTarget.prototype.dispose = function () {
    targetDisposes++
    return origRtDispose.call(this)
  }
  try {
    const steady = createSteady(pass, frame, common, camera, 'float blurOf(float d){return 0.;}', '')
    let matDisposes = 0
    const origMatDispose = createdMaterials[0].dispose.bind(createdMaterials[0])
    createdMaterials[0].dispose = () => { matDisposes++; origMatDispose() }

    steady.dispose()
    steady.dispose()
    assert.equal(targetDisposes, 2, 'disposes now and past render targets once')
    assert.equal(matDisposes, 1, 'disposes steady shader material once')
    assert.doesNotThrow(() => { steady.resize(8, 8); steady.nudge(8, 8); steady.blend(() => {}, null) })
  } finally {
    T.WebGLRenderTarget.prototype.dispose = origRtDispose
    frame.depthTexture.dispose()
    frame.dispose()
  }
})

test('createLens dispose removes resize listener and frees all targets, depthTexture, shaders, and quad geometry idempotently', () => {
  const win = Object.assign(new EventTarget(), {innerWidth: 640, innerHeight: 360, devicePixelRatio: 1, location: {search: ''}})
  let resizeListeners = 0
  const origAdd = win.addEventListener.bind(win)
  const origRemove = win.removeEventListener.bind(win)
  win.addEventListener = (type, fn, opts) => { if (type === 'resize') resizeListeners++; return origAdd(type, fn, opts) }
  win.removeEventListener = (type, fn, opts) => { if (type === 'resize') resizeListeners--; return origRemove(type, fn, opts) }

  let setSizeCalls = 0
  const mockRenderer = {
    shadowMap: {enabled: false, type: 0},
    toneMapping: 0,
    debug: {checkShaderErrors: true},
    info: {autoReset: true, programs: [], reset() {}},
    setSize() { setSizeCalls++ },
    getRenderTarget: () => null,
    setRenderTarget() {},
    render() {},
    compile() {}
  }

  let rtDisposes = 0
  let depthDisposes = 0
  let matDisposes = 0
  let geoDisposes = 0
  const origRt = T.WebGLRenderTarget.prototype.dispose
  const origDepth = T.DepthTexture.prototype.dispose
  const origMat = T.ShaderMaterial.prototype.dispose
  const origGeo = T.BufferGeometry.prototype.dispose
  T.WebGLRenderTarget.prototype.dispose = function () { rtDisposes++; return origRt.call(this) }
  T.DepthTexture.prototype.dispose = function () { depthDisposes++; return origDepth.call(this) }
  T.ShaderMaterial.prototype.dispose = function () { matDisposes++; return origMat.call(this) }
  T.BufferGeometry.prototype.dispose = function () { geoDisposes++; return origGeo.call(this) }

  try {
    const scene = new T.Scene()
    const camera = new T.PerspectiveCamera(58, 1, 0.0035, 14)
    const sun = new T.DirectionalLight()
    const lens = createLens(null, scene, camera, sun, {renderer: mockRenderer, win})
    assert.equal(mockRenderer.debug.checkShaderErrors, false, 'a player never waits for a shader report')
    assert.equal(resizeListeners, 1)
    // Reset counters after initial resize() inside createLens (setSize calls dispose internally).
    rtDisposes = depthDisposes = matDisposes = geoDisposes = 0

    lens.dispose()
    lens.dispose()
    assert.equal(resizeListeners, 0, 'resize listener removed')
    // 1 frame + 5 (beams, beams2, pre, rough, bokeh) + 5 mips + 4 ups + 2 steady (now, past) = 17
    assert.equal(rtDisposes, 17)
    assert.equal(depthDisposes, 1)
    // 1 steady + 8 lens passes (mBeam, mSoft, mPre, mBokeh, mFill, mDown, mUp, mEnd) = 9
    assert.equal(matDisposes, 9)
    assert.equal(geoDisposes, 1)

    // Subsequent resize event and size/render calls are safe no-ops.
    const sizesBefore = setSizeCalls
    win.innerWidth = 1024
    win.dispatchEvent(new Event('resize'))
    lens.size()
    lens.render({time: 0, near: 0.1, far: 1})
    assert.equal(setSizeCalls, sizesBefore)
  } finally {
    T.WebGLRenderTarget.prototype.dispose = origRt
    T.DepthTexture.prototype.dispose = origDepth
    T.ShaderMaterial.prototype.dispose = origMat
    T.BufferGeometry.prototype.dispose = origGeo
  }
})

test('a photo is drawn at its own size, and the next frame has the window\'s size again', t => {
  const sheets = [], canvas = {}, sizes = []
  const win = Object.assign(new EventTarget(), {innerWidth: 640, innerHeight: 360, devicePixelRatio: 1, location: {search: ''}, document: {createElement: () => { const s = {getContext: () => ({drawImage: (from, x, y) => { s.drawn = [from, x, y] }})}; sheets.push(s); return s }}})
  const renderer = {domElement: canvas, shadowMap: {}, debug: {}, info: {programs: [], reset() {}}, setSize(w, h, style) { sizes.push([w, h, style]) }, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compile() {}}
  const camera = new T.PerspectiveCamera(58, 1, .0035, 14), lens = createLens(null, new T.Scene(), camera, new T.DirectionalLight(), {renderer, win}); t.after(lens.dispose)
  let seen
  const sheet = lens.still(1200, 1500, (w, h) => { seen = [w, h, camera.aspect, ...lens.size()] })
  assert.deepEqual(seen, [1200, 1500, .8, 1200, 1500])
  assert.equal(sheet, sheets[0]); assert.deepEqual([sheet.width, sheet.height, ...sheet.drawn], [1200, 1500, canvas, 0, 0])
  assert.deepEqual(lens.size(), [640, 360]); assert.equal(camera.aspect, 640 / 360)
  assert.throws(() => lens.still(1200, 1500, () => { throw Error('lost') }), /lost/)
  assert.deepEqual(lens.size(), [640, 360], 'also after a photo that failed'); assert.deepEqual(sizes.at(-1), [640, 360, false])
})

test('createMirror dispose removes CubeCamera, clears mirror uniform when owned, and disposes cubemap once', () => {
  const scene = new T.Scene()
  const sun = new T.DirectionalLight()
  const head = new T.Object3D()
  const spider = {root: new T.Group(), head, palps: [], legs: []}
  const renderer = {coordinateSystem: T.WebGLCoordinateSystem, shadowMap: {autoUpdate: true}, getRenderTarget: () => null, setRenderTarget() {}, clear() {}, render() {}}

  let cubeDisposes = 0
  const origCube = T.WebGLCubeRenderTarget.prototype.dispose
  T.WebGLCubeRenderTarget.prototype.dispose = function () { cubeDisposes++; return origCube.call(this) }
  try {
    const m = createMirror(renderer, scene, spider, sun)
    assert.equal(scene.children.length, 1)
    assert.ok(mirror.scenery.value)

    m.dispose()
    m.dispose()
    assert.equal(cubeDisposes, 1)
    assert.equal(scene.children.length, 0)
    assert.equal(mirror.scenery.value, null)
    assert.doesNotThrow(() => m.update(true))
  } finally {
    T.WebGLCubeRenderTarget.prototype.dispose = origCube
  }
})

test('createRoom dispose clears scene.environment only when still owned and is idempotent', () => {
  const scene = new T.Scene()
  const sun = new T.DirectionalLight()
  const makeShot = () => {
    const shot = {texture: new T.Texture(), disposes: 0, dispose() { this.disposes++ }}
    return shot
  }
  const shots = []
  const shoot = () => { const s = makeShot(); shots.push(s); return s }

  const roomA = createRoom(null, scene, sun, shoot)
  assert.equal(scene.environment, shots[0].texture)

  // Replacing roomA with roomB: disposing roomA must NOT clear roomB's environment.
  const roomB = createRoom(null, scene, sun, shoot)
  assert.equal(scene.environment, shots[1].texture)
  roomA.dispose()
  roomA.dispose()
  assert.equal(shots[0].disposes, 1)
  assert.equal(scene.environment, shots[1].texture)
  roomA.picture()
  assert.equal(shots.length, 2, 'disposed room ignores picture()')

  // Disposing active roomB clears scene.environment and disposes once.
  roomB.dispose()
  roomB.dispose()
  assert.equal(shots[1].disposes, 1)
  assert.equal(scene.environment, null)
})

test('createSky dispose removes contextrestored listener, disposes cubemap once, and aborts in-flight fill', async () => {
  const domElement = new EventTarget()
  let listeners = 0
  const origAdd = domElement.addEventListener.bind(domElement)
  const origRemove = domElement.removeEventListener.bind(domElement)
  domElement.addEventListener = (t, f, o) => { if (t === 'webglcontextrestored') listeners++; return origAdd(t, f, o) }
  domElement.removeEventListener = (t, f, o) => { if (t === 'webglcontextrestored') listeners--; return origRemove(t, f, o) }

  let cubeDisposes = 0
  let fakeCube = null
  const makeCube = () => {
    fakeCube = {
      texture: new T.Texture(),
      fromEquirectangularTexture() {},
      dispose() { cubeDisposes++ }
    }
    return fakeCube
  }
  const createCanvas = () => ({width: 0, height: 0, getContext: () => ({drawImage() {}})})
  let closed = 0
  const sky = createSky({domElement}, null, {
    decode: async () => ({width: 64, height: 32, close() { closed++ }}),
    createCanvas,
    makeCube
  })
  assert.equal(listeners, 1)
  await Promise.all([sky.fill(), sky.fill()])
  assert.equal(sky.texture, fakeCube.texture)
  assert.equal(closed, 1, 'the two startup paths share one panorama decode')
  domElement.dispatchEvent(new Event('webglcontextrestored'))
  await sky.fill()
  assert.equal(closed, 2, 'restoration must upload the panorama again')

  sky.dispose()
  sky.dispose()
  assert.equal(listeners, 0)
  assert.equal(cubeDisposes, 1)
  assert.equal(sky.texture, null)

  // Dispose mid-unpack closes bitmap without allocating a cubemap.
  let resolveDecode
  let midClosed = 0
  let allocated = 0
  const sky2 = createSky({domElement}, null, {
    decode: () => new Promise(r => { resolveDecode = r }),
    createCanvas,
    makeCube: () => { allocated++; return makeCube() }
  })
  const pending = sky2.fill()
  sky2.dispose()
  resolveDecode({width: 64, height: 32, close() { midClosed++ }})
  await pending
  assert.equal(midClosed, 1)
  assert.equal(allocated, 0)
})

test('createWorldDisposer frees KTX2, Meshopt workers, sky, atlas, pictures, BVH geometry, and probes idempotently', () => {
  const events = []
  const texA = {dispose() { events.push('texA') }}
  const texB = {dispose() { events.push('texB') }}
  const probeA = {dispose() { events.push('probeA') }}
  const probeB = {dispose() { events.push('probeB') }}
  const own = createWorldDisposer({
    atlas: {dispose() { events.push('atlas') }},
    ktx: {dispose() { events.push('ktx') }},
    meshopt: {useWorkers(n) { events.push('meshopt:' + n) }},
    getSky: () => ({dispose() { events.push('sky') }}),
    getBuilt: () => ({bvh: {geometry: {dispose() { events.push('bvh') }}}, pictures: new Map([[texA, 0], [texB, 1]])}),
    getProbes: () => [probeA, probeB],
    onCleanup() { events.push('cleanup') }
  })

  assert.equal(own.disposed, false)
  own.dispose()
  own.dispose()
  own.disposeKtx()
  assert.equal(own.disposed, true)
  assert.deepEqual(events, ['cleanup', 'sky', 'bvh', 'texA', 'texB', 'probeA', 'probeB', 'atlas', 'ktx', 'meshopt:0'])
})

test('createAudio dispose clears timers, removes visibility listener, stops voices, closes AudioContext, and is idempotent', () => {
  const prevDoc = globalThis.document
  const prevWin = globalThis.window
  const prevSetInterval = globalThis.setInterval
  const prevClearInterval = globalThis.clearInterval

  const doc = Object.assign(new EventTarget(), {hidden: false})
  let visListeners = 0
  const origAdd = doc.addEventListener.bind(doc)
  const origRemove = doc.removeEventListener.bind(doc)
  doc.addEventListener = (t, f, o) => { if (t === 'visibilitychange') visListeners++; return origAdd(t, f, o) }
  doc.removeEventListener = (t, f, o) => { if (t === 'visibilitychange') visListeners--; return origRemove(t, f, o) }

  let activeIntervals = 0
  globalThis.setInterval = (...a) => { activeIntervals++; const t = prevSetInterval(...a); t.unref?.(); return t }
  globalThis.clearInterval = id => { if (id !== undefined) activeIntervals--; return prevClearInterval(id) }

  let stoppedOscs = 0
  let closedCtx = 0
  const param = () => ({value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}})
  class MockAudioContext {
    currentTime = 0; sampleRate = 800; state = 'suspended'; destination = {}
    resume() { this.state = 'running' }
    suspend() { this.state = 'suspended' }
    close() { closedCtx++; this.state = 'closed'; return Promise.resolve() }
    createBuffer(c, n) { return {getChannelData: () => new Float32Array(n)} }
  }
  for (const kind of ['Gain', 'DynamicsCompressor', 'Convolver', 'Oscillator', 'BiquadFilter', 'StereoPanner', 'BufferSource']) {
    MockAudioContext.prototype['create' + kind] = function () {
      const n = {
        connect(m) { return m },
        disconnect() {},
        start() {},
        stop() { if (kind === 'Oscillator') stoppedOscs++ }
      }
      for (const k of ['gain', 'frequency', 'Q', 'pan', 'threshold', 'ratio']) n[k] = param()
      return n
    }
  }
  globalThis.document = doc
  globalThis.window = {AudioContext: MockAudioContext}

  try {
    // Disposing an active audio instance cleans up everything once.
    const audio = createAudio()
    assert.equal(audio.toggle(), true)
    assert.equal(visListeners, 1)
    assert.equal(activeIntervals, 1)

    // The sound switch of the site around the game wins, and what the player chose comes back after it.
    audio.hush(true); assert.equal(audio.on, false); assert.equal(audio.toggle(), false); audio.hush(false); assert.equal(audio.on, true)
    assert.equal(audio.toggle(), false); audio.hush(true); audio.hush(false); assert.equal(audio.on, false); assert.equal(audio.toggle(), true)

    audio.dispose()
    audio.dispose()
    assert.equal(audio.on, false)
    assert.equal(visListeners, 0)
    assert.equal(activeIntervals, 0)
    assert.equal(stoppedOscs, 8, '4 voices x 2 oscillators stopped')
    assert.equal(closedCtx, 1)
    assert.equal(audio.toggle(), false, 'cannot re-enable after dispose')
    assert.doesNotThrow(() => { audio.play('go'); audio.update({fly: 0.1, level: 1}) })

    // Disposing before ever booting is a clean no-op and blocks later boot.
    const unbooted = createAudio()
    unbooted.dispose()
    assert.equal(unbooted.toggle(), false)
    assert.equal(closedCtx, 1)
  } finally {
    globalThis.document = prevDoc
    globalThis.window = prevWin
    globalThis.setInterval = prevSetInterval
    globalThis.clearInterval = prevClearInterval
  }
})

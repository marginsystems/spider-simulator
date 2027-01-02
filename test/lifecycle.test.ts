import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createLifecycle, disposeScene, releaseRenderer} from '../src/lifecycle.ts'
import {createSteady} from '../src/steady.ts'
import {createLens} from '../src/lens.ts'
import {createMirror, mirror} from '../src/mirror.ts'
import {createRoom} from '../src/room.ts'
import {createSky} from '../src/sky.ts'
import {createWorldDisposer, withMeshopt} from '../src/world.ts'
import {createAudio} from '../src/audio.ts'
import type {Mirror, Mirrored} from '../src/mirror.ts'
import type {Shot} from '../src/room.ts'

type Frame = {ms: number; t: number}
type Listen = Parameters<EventTarget['addEventListener']>
type Unlisten = Parameters<EventTarget['removeEventListener']>
type Filmer = Parameters<typeof createMirror>[0]
type Ticker = {setInterval: (step: () => void, ms?: number) => ReturnType<typeof setTimeout>}
type Speaker = {window: {AudioContext: new () => object}}
type Settle = () => void
type Timer = ReturnType<typeof setTimeout> | number
type Boned = {skeleton?: {boneTexture: T.Texture}}
type Uniforms = T.ShaderMaterial['uniforms']
type Cube = {texture: T.Texture; fromEquirectangularTexture(): void; dispose(): void}
type Param = {
  value: number
  setValueAtTime(): void
  linearRampToValueAtTime(): void
  exponentialRampToValueAtTime(): void
  setTargetAtTime(): void
}
type Wire = {[knob in 'gain' | 'frequency' | 'Q' | 'pan' | 'threshold' | 'ratio']?: Param} & {
  connect(to: Wire): Wire
  disconnect(): void
  start(): void
  stop(): void
}
type Panorama = {width: number; height: number; close(): void}
type Sheet = {
  width?: number
  height?: number
  drawn?: [from: HTMLCanvasElement, x: number, y: number]
  getContext: () => {drawImage(from: HTMLCanvasElement, x: number, y: number): void}
}

function createHarness({hidden = false, startNow = 1000} = {}) {
  const doc = Object.assign(new EventTarget(), {hidden})
  const win = new EventTarget()
  const canvas = new EventTarget()
  const pendingRaf = new Map<number, FrameRequestCallback>()
  const pendingTimers = new Map<number, {fn: () => void; at: number}>()
  let nextRaf = 1
  let nextTimer = 1
  let clock = startNow
  let rafScheduledCount = 0
  let rafCancelledCount = 0

  const raf = (fn: FrameRequestCallback) => {
    const id = nextRaf++
    rafScheduledCount++
    pendingRaf.set(id, fn)
    return id
  }
  const caf = (id: number) => {
    if (pendingRaf.delete(id)) rafCancelledCount++
  }
  const setTimer = (fn: () => void, ms: number) => {
    const id = nextTimer++
    pendingTimers.set(id, {fn, at: clock + ms})
    return id
  }
  const clearTimer = (id: Timer) => {
    pendingTimers.delete(id as number)
  }
  const now = () => clock
  const setHidden = (value: boolean) => {
    doc.hidden = value
    doc.dispatchEvent(new Event('visibilitychange'))
  }
  const stepFrame = (timestamp = (clock += 16)) => {
    assert.ok(pendingRaf.size <= 1, `expected at most 1 pending RAF, saw ${pendingRaf.size}`)
    const entries = [...pendingRaf.entries()]
    pendingRaf.clear()
    for (const [, fn] of entries) fn(timestamp)
  }
  const advanceTimers = (ms: number) => {
    clock += ms
    for (const [id, entry] of [...pendingTimers.entries()]) {
      if (entry.at <= clock) {
        pendingTimers.delete(id)
        entry.fn()
      }
    }
  }
  const pageHide = (persisted: boolean) => {
    const ev = new Event('pagehide')
    Object.defineProperty(ev, 'persisted', {value: persisted})
    win.dispatchEvent(ev)
  }
  const pageShow = (persisted: boolean) => {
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
    setClock(v: number) {
      clock = v
    },
    get clock() {
      return clock
    },
    get rafScheduledCount() {
      return rafScheduledCount
    },
    get rafCancelledCount() {
      return rafCancelledCount
    },
  }
}

test('single stored rafId prevents duplicate RAF chains across hide/show cycles and resets dt on resume', () => {
  const h = createHarness({hidden: false, startNow: 1000})
  const frames: Frame[] = []
  let hides = 0
  let shows = 0
  const lc = createLifecycle({
    onFrame(ms, t) {
      assert.equal(lc.rafId, null, 'rafId is cleared before rescheduling')
      frames.push({ms, t})
    },
    onHide() {
      hides++
    },
    onShow() {
      shows++
    },
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now,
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

  for (let i = 0; i < 6; i++) {
    h.setHidden(true)
    assert.equal(lc.rafId, null)
    assert.equal(h.pendingRaf.size, 0)
    h.setClock(h.clock + 60_000)
    h.setHidden(false)
    assert.notEqual(lc.rafId, null)
    assert.equal(h.pendingRaf.size, 1)
    h.setHidden(false)
    assert.equal(h.pendingRaf.size, 1)
  }
  assert.equal(hides, 6)
  assert.equal(shows, 12)

  h.stepFrame(h.clock + 12)
  assert.equal(frames.at(-1)!.ms, 12)

  h.setHidden(true)
  h.setClock(500_000)
  h.setHidden(false)
  h.stepFrame(499_995)
  assert.equal(frames.at(-1)!.ms, 0)

  lc.dispose()
  assert.equal(h.pendingRaf.size, 0)
})

test('hidden initial start defers scheduling until the tab becomes visible', () => {
  const h = createHarness({hidden: true, startNow: 2000})
  const frames: Frame[] = []
  const lc = createLifecycle({
    onFrame(ms, t) {
      frames.push({ms, t})
    },
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now,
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
  let stuckWhy: string | null = null
  let resolveRestore: Settle | undefined
  const lc = createLifecycle({
    onFrame() {
      frames++
    },
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now,
    setTimer: h.setTimer,
    clearTimer: h.clearTimer,
  })
  lc.watchContext(h.canvas, {
    restore: () =>
      new Promise<void>(r => {
        resolveRestore = r
      }),
    onRestored() {
      restoredCalls++
    },
    onStuck(why) {
      stuckWhy = why
    },
    timeoutMs: 6000,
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

  h.setHidden(true)
  h.setHidden(false)
  assert.equal(h.pendingRaf.size, 0)

  h.advanceTimers(3000)
  assert.equal(stuckWhy, null)
  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(h.pendingTimers.size, 1, 'restore keeps a stuck timer armed until async restore settles')
  assert.equal(lc.lost, true, 'remains lost until async restore settles')
  assert.equal(h.pendingRaf.size, 0)

  h.advanceTimers(4000)
  assert.equal(stuckWhy, null)

  h.setClock(9000)
  resolveRestore!()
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

test('a slow restore that goes on is never called stuck', async () => {
  const h = createHarness({hidden: false, startNow: 1000})
  const stuck: string[] = []
  let goesOn = () => {},
    done = () => {}
  const lc = createLifecycle({
    onFrame() {},
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now,
    setTimer: h.setTimer,
    clearTimer: h.clearTimer,
  })
  lc.watchContext(h.canvas, {
    restore: (_event, more) =>
      new Promise<void>(r => {
        goesOn = more
        done = r
      }),
    onStuck: why => void stuck.push(why),
    timeoutMs: 6000,
  })
  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  for (let i = 0; i < 4; i++) {
    h.advanceTimers(5000)
    goesOn()
    assert.equal(h.pendingTimers.size, 1)
  }
  assert.deepEqual(stuck, [])
  done()
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(lc.lost, false)
  goesOn()
  h.advanceTimers(10000)
  assert.deepEqual(stuck, [])
  lc.dispose()
})

test('hung async restore fires onStuck after timeoutMs and ignores late resolution', async () => {
  const h = createHarness({hidden: false, startNow: 1000})
  let restoredCalls = 0
  let stuckWhy: string | null = null
  let resolveRestore: Settle | undefined
  const lc = createLifecycle({
    onFrame() {},
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now,
    setTimer: h.setTimer,
    clearTimer: h.clearTimer,
  })
  lc.watchContext(h.canvas, {
    restore: () =>
      new Promise<void>(r => {
        resolveRestore = r
      }),
    onRestored() {
      restoredCalls++
    },
    onStuck(why) {
      stuckWhy = why
    },
    timeoutMs: 6000,
  })

  lc.scheduleFrame()
  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(h.pendingTimers.size, 1)

  h.advanceTimers(6000)
  assert.equal(stuckWhy, 'The pictures of the kitchen did not come back.')
  assert.equal(lc.lost, true)
  assert.equal(h.pendingRaf.size, 0)

  resolveRestore!()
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
  const calls: string[] = []
  const resolvers: Settle[] = []
  const rejecters: ((why: Error) => void)[] = []
  const lc = createLifecycle({
    onFrame() {},
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now,
    setTimer: h.setTimer,
    clearTimer: h.clearTimer,
  })
  lc.watchContext(h.canvas, {
    restore: () =>
      new Promise<void>((res, rej) => {
        resolvers.push(res)
        rejecters.push(rej)
      }),
    onRestored() {
      calls.push('restored')
    },
    onStuck(why) {
      calls.push('stuck:' + why)
    },
    timeoutMs: 6000,
  })

  lc.scheduleFrame()
  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(resolvers.length, 1)

  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  rejecters[0](new Error('superseded failure'))
  await Promise.resolve()
  await Promise.resolve()
  assert.deepEqual(calls, [], 'superseded restore rejection must not trigger stuck or restored')
  assert.equal(lc.lost, true)
  assert.equal(h.pendingRaf.size, 0)

  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(resolvers.length, 2)
  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  resolvers[1]()
  await Promise.resolve()
  await Promise.resolve()
  assert.deepEqual(calls, [], 'superseded restore resolution must not resume')
  assert.equal(lc.lost, true)
  assert.equal(h.pendingRaf.size, 0)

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
  let resolveRestore: Settle | undefined
  const lc = createLifecycle({
    onFrame() {},
    onDispose() {
      disposeCount++
    },
    doc: h.doc,
    win: h.win,
    raf: h.raf,
    caf: h.caf,
    now: h.now,
    setTimer: h.setTimer,
    clearTimer: h.clearTimer,
  })
  lc.watchContext(h.canvas, {
    restore: () =>
      new Promise<void>(r => {
        resolveRestore = r
      }),
    onRestored() {
      restoredCalls++
    },
    onStuck() {
      stuckCalls++
    },
  })

  lc.scheduleFrame()
  assert.equal(h.pendingRaf.size, 1)

  h.pageHide(true)
  assert.equal(lc.disposed, false)
  assert.equal(disposeCount, 0)
  assert.equal(h.pendingRaf.size, 1)

  h.setHidden(true)
  assert.equal(h.pendingRaf.size, 0)
  h.doc.hidden = false
  h.pageShow(true)
  assert.equal(h.pendingRaf.size, 1)

  h.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))
  h.canvas.dispatchEvent(new Event('webglcontextrestored'))
  h.pageHide(false)

  assert.equal(lc.disposed, true)
  assert.equal(disposeCount, 1)
  assert.equal(h.pendingRaf.size, 0)
  assert.equal(h.pendingTimers.size, 0)

  h.pageHide(false)
  lc.dispose()
  assert.equal(disposeCount, 1)

  resolveRestore!()
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(restoredCalls, 0)
  assert.equal(stuckCalls, 0)
  assert.equal(h.pendingRaf.size, 0)

  h.setHidden(true)
  h.setHidden(false)
  const postLost = new Event('webglcontextlost', {cancelable: true})
  h.canvas.dispatchEvent(postLost)
  assert.equal(postLost.defaultPrevented, false)
  assert.equal(h.pendingRaf.size, 0)
  assert.equal(h.pendingTimers.size, 0)
})

test('source files do not register unconditional beforeunload teardown', () => {
  for (const rel of ['../src/lifecycle.ts', '../src/main.ts']) {
    const code = readFileSync(new URL(rel, import.meta.url), 'utf8')
    assert.doesNotMatch(code, /beforeunload/, `${rel} must not use beforeunload (preserves bfcache)`)
  }
})

test('disposeScene deduplicates shared geometries, materials, textures, uniform textures, boneTextures, and shadows', () => {
  const counts = new Map<string, number>()
  const spy = <Thing extends {dispose?(): void}>(obj: Thing, label: string) => {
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
  const shaderMat = spy(
    new T.ShaderMaterial({uniforms: {a: {value: sharedTex}, b: {value: [uniformTex, sharedTex]}}}),
    'shaderMat',
  )
  const depthMat = spy(new T.MeshDepthMaterial(), 'depthMat')
  const light = new T.DirectionalLight()
  spy(light.shadow, 'shadow')

  const m1 = new T.Mesh(sharedGeo, sharedMat)
  m1.customDepthMaterial = depthMat
  const m2 = new T.Mesh(sharedGeo, [sharedMat, shaderMat])
  m2.customDepthMaterial = depthMat
  const m3 = new T.Mesh(sharedGeo, sharedMat)
  ;(m3 as Boned).skeleton = {boneTexture: boneTex}
  const m4 = new T.Mesh(sharedGeo, shaderMat)
  ;(m4 as Boned).skeleton = {boneTexture: boneTex}

  scene.environment = envTex
  scene.background = bgTex
  scene.add(m1, m2, m3, m4, light)

  const summary = disposeScene(scene)
  assert.deepEqual(summary, {geometries: 1, materials: 3, textures: 5, shadows: 1})
  assert.equal(scene.environment, null)
  assert.equal(scene.background, null)
  for (const label of [
    'envTex',
    'bgTex',
    'sharedTex',
    'uniformTex',
    'boneTex',
    'sharedGeo',
    'sharedMat',
    'shaderMat',
    'depthMat',
    'shadow',
  ]) {
    assert.equal(counts.get(label), 1, `${label} should be disposed exactly once`)
  }

  const colorScene = new T.Scene()
  colorScene.background = new T.Color(0x112233)
  assert.doesNotThrow(() => disposeScene(colorScene))
  assert.ok(colorScene.background instanceof T.Color)
})

test('releaseRenderer disposes renderer and invokes WEBGL_lose_context safely', () => {
  const order: string[] = []
  const renderer = {
    getContext() {
      return {
        isContextLost: () => false,
        getExtension(name: string) {
          assert.equal(name, 'WEBGL_lose_context')
          return {
            loseContext() {
              order.push('loseContext')
            },
          }
        },
      }
    },
    dispose() {
      order.push('dispose')
    },
  }
  releaseRenderer(renderer)
  assert.deepEqual(order, ['dispose', 'loseContext'])

  let loseCalled = false
  releaseRenderer({
    getContext: () => ({
      isContextLost: () => true,
      getExtension: () => ({
        loseContext() {
          loseCalled = true
        },
      }),
    }),
    dispose() {},
  })
  assert.equal(loseCalled, false)

  assert.doesNotThrow(() => releaseRenderer(null))
  assert.doesNotThrow(() =>
    releaseRenderer({
      getContext() {
        return {
          getExtension() {
            throw new Error('boom')
          },
        }
      },
      dispose() {
        throw new Error('dispose boom')
      },
    }),
  )
  let throwingLoseInvoked = false
  assert.doesNotThrow(() =>
    releaseRenderer({
      getContext() {
        return {
          isContextLost: () => false,
          getExtension: () => ({
            loseContext() {
              throwingLoseInvoked = true
              throw new Error('loseContext boom')
            },
          }),
        }
      },
      dispose() {},
    }),
  )
  assert.equal(throwingLoseInvoked, true)
})

test('createSteady dispose frees render targets and material idempotently', () => {
  const createdMaterials: T.ShaderMaterial[] = []
  const pass = (uniforms: Uniforms, fragmentShader: string) => {
    const m = new T.ShaderMaterial({uniforms, vertexShader: 'void main(){}', fragmentShader})
    createdMaterials.push(m)
    return m
  }
  const frame = new T.WebGLRenderTarget(4, 4, {depthTexture: new T.DepthTexture(4, 4)})
  const common = {
    frame: {value: frame.texture},
    depth: {value: frame.depthTexture},
    pixel: {value: new T.Vector2()},
    sharp: {value: new T.Vector2()},
    aperture: {value: 1},
    time: {value: 0},
  }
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
    createdMaterials[0].dispose = () => {
      matDisposes++
      origMatDispose()
    }

    steady.dispose()
    steady.dispose()
    assert.equal(targetDisposes, 2, 'disposes now and past render targets once')
    assert.equal(matDisposes, 1, 'disposes steady shader material once')
    assert.doesNotThrow(() => {
      steady.resize(8, 8)
      steady.nudge(8, 8)
      steady.blend(() => {}, null)
    })
  } finally {
    T.WebGLRenderTarget.prototype.dispose = origRtDispose
    frame.depthTexture!.dispose()
    frame.dispose()
  }
})

test('createLens dispose removes resize listener and frees all targets, depthTexture, shaders, and quad geometry idempotently', () => {
  const win = Object.assign(new EventTarget(), {
    innerWidth: 640,
    innerHeight: 360,
    devicePixelRatio: 1,
    location: {search: ''},
  })
  let resizeListeners = 0
  const origAdd = win.addEventListener.bind(win)
  const origRemove = win.removeEventListener.bind(win)
  win.addEventListener = (type: string, fn: Listen[1], opts?: Listen[2]) => {
    if (type === 'resize') resizeListeners++
    return origAdd(type, fn, opts)
  }
  win.removeEventListener = (type: string, fn: Unlisten[1], opts?: Unlisten[2]) => {
    if (type === 'resize') resizeListeners--
    return origRemove(type, fn, opts)
  }

  let setSizeCalls = 0
  const mockRenderer = {
    shadowMap: {enabled: false, type: 0 as const},
    toneMapping: 0,
    debug: {checkShaderErrors: true},
    info: {autoReset: true, programs: [], reset() {}},
    setSize() {
      setSizeCalls++
    },
    getRenderTarget: () => null,
    setRenderTarget() {},
    render() {},
    compile() {},
  }

  let rtDisposes = 0
  let depthDisposes = 0
  let matDisposes = 0
  let geoDisposes = 0
  const origRt = T.WebGLRenderTarget.prototype.dispose
  const origDepth = T.DepthTexture.prototype.dispose
  const origMat = T.ShaderMaterial.prototype.dispose
  const origGeo = T.BufferGeometry.prototype.dispose
  T.WebGLRenderTarget.prototype.dispose = function () {
    rtDisposes++
    return origRt.call(this)
  }
  T.DepthTexture.prototype.dispose = function () {
    depthDisposes++
    return origDepth.call(this)
  }
  T.ShaderMaterial.prototype.dispose = function () {
    matDisposes++
    return origMat.call(this)
  }
  T.BufferGeometry.prototype.dispose = function () {
    geoDisposes++
    return origGeo.call(this)
  }

  try {
    const scene = new T.Scene()
    const camera = new T.PerspectiveCamera(58, 1, 0.0035, 14)
    const sun = new T.DirectionalLight()
    const lens = createLens(null, scene, camera, sun, {renderer: mockRenderer, win})
    assert.equal(mockRenderer.debug.checkShaderErrors, false, 'a player never waits for a shader report')
    assert.equal(resizeListeners, 1)
    rtDisposes = depthDisposes = matDisposes = geoDisposes = 0

    lens.dispose()
    lens.dispose()
    assert.equal(resizeListeners, 0, 'resize listener removed')
    assert.equal(rtDisposes, 15)
    assert.equal(depthDisposes, 1)
    assert.equal(matDisposes, 9)
    assert.equal(geoDisposes, 1)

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

test("a photo is drawn at its own size, and the next frame has the window's size again", t => {
  const sheets: Sheet[] = [],
    canvas = {} as HTMLCanvasElement,
    sizes: [width: number, height: number, style?: boolean][] = []
  const win = Object.assign(new EventTarget(), {
    innerWidth: 640,
    innerHeight: 360,
    devicePixelRatio: 1,
    location: {search: ''},
    document: {
      createElement: () => {
        const s: Sheet = {
          getContext: () => ({
            drawImage: (from, x, y) => {
              s.drawn = [from, x, y]
            },
          }),
        }
        sheets.push(s)
        return s
      },
    },
  })
  const renderer = {
    domElement: canvas,
    shadowMap: {},
    debug: {},
    info: {programs: [], reset() {}},
    setSize(w: number, h: number, style?: boolean) {
      sizes.push([w, h, style])
    },
    getRenderTarget: () => null,
    setRenderTarget() {},
    render() {},
    compile() {},
  }
  const camera = new T.PerspectiveCamera(58, 1, 0.0035, 14),
    lens = createLens(null, new T.Scene(), camera, new T.DirectionalLight(), {renderer, win})
  t.after(lens.dispose)
  let seen: number[] | undefined
  const sheet = lens.still(1200, 1500, (w, h) => {
    seen = [w, h, camera.aspect, ...lens.size()]
  })
  assert.deepEqual(seen, [1200, 1500, 0.8, 1200, 1500])
  assert.equal(sheet, sheets[0])
  assert.deepEqual([sheet.width, sheet.height, ...(sheet as Sheet).drawn!], [1200, 1500, canvas, 0, 0])
  assert.deepEqual(lens.size(), [640, 360])
  assert.equal(camera.aspect, 640 / 360)
  assert.throws(
    () =>
      lens.still(1200, 1500, () => {
        throw Error('lost')
      }),
    /lost/,
  )
  assert.deepEqual(lens.size(), [640, 360], 'also after a photo that failed')
  assert.deepEqual(sizes.at(-1), [640, 360, false])
})

test('createMirror dispose removes CubeCamera, clears mirror uniform when owned, and disposes cubemap once', () => {
  const scene = new T.Scene()
  const sun = new T.DirectionalLight()
  const head = new T.Object3D()
  const spider = {root: new T.Group(), head, palps: [], legs: []}
  const renderer = {
    coordinateSystem: T.WebGLCoordinateSystem,
    shadowMap: {autoUpdate: true},
    getRenderTarget: () => null,
    setRenderTarget() {},
    clear() {},
    render() {},
  }

  let cubeDisposes = 0
  const origCube = T.WebGLCubeRenderTarget.prototype.dispose
  T.WebGLCubeRenderTarget.prototype.dispose = function () {
    cubeDisposes++
    return origCube.call(this)
  }
  try {
    const m = (
      createMirror as (
        renderer: Filmer,
        scene: T.Scene,
        spider: Omit<Mirrored, 'gear'>,
        sun: Pick<T.Light, 'intensity'>,
      ) => Mirror
    )(renderer, scene, spider, sun)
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
    const shot = {
      texture: new T.Texture(),
      disposes: 0,
      dispose() {
        this.disposes++
      },
    }
    return shot
  }
  const shots: (Shot & {disposes: number})[] = []
  const shoot = () => {
    const s = makeShot()
    shots.push(s)
    return {step: () => s, drop() {}}
  }

  const roomA = createRoom(null!, scene, sun, shoot)
  assert.equal(scene.environment, shots[0].texture)

  const roomB = createRoom(null!, scene, sun, shoot)
  assert.equal(scene.environment, shots[1].texture)
  roomA.dispose()
  roomA.dispose()
  assert.equal(shots[0].disposes, 1)
  assert.equal(scene.environment, shots[1].texture)
  roomA.picture()
  assert.equal(shots.length, 2, 'disposed room ignores picture()')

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
  domElement.addEventListener = (t: string, f: Listen[1], o?: Listen[2]) => {
    if (t === 'webglcontextrestored') listeners++
    return origAdd(t, f, o)
  }
  domElement.removeEventListener = (t: string, f: Unlisten[1], o?: Unlisten[2]) => {
    if (t === 'webglcontextrestored') listeners--
    return origRemove(t, f, o)
  }

  let cubeDisposes = 0
  let fakeCube = null as Cube | null
  const makeCube = () => {
    fakeCube = {
      texture: new T.Texture(),
      fromEquirectangularTexture() {},
      dispose() {
        cubeDisposes++
      },
    }
    return fakeCube
  }
  const createCanvas = () => ({width: 0, height: 0, getContext: () => ({drawImage() {}})})
  let closed = 0
  const sky = createSky({domElement}, null, {
    decode: async () => ({
      width: 64,
      height: 32,
      close() {
        closed++
      },
    }),
    createCanvas,
    makeCube,
  })
  assert.equal(listeners, 1)
  await Promise.all([sky.fill(), sky.fill()])
  assert.equal(sky.texture, fakeCube!.texture)
  assert.equal(closed, 1, 'the two startup paths share one panorama decode')
  domElement.dispatchEvent(new Event('webglcontextrestored'))
  await sky.fill()
  assert.equal(closed, 2, 'restoration must upload the panorama again')

  sky.dispose()
  sky.dispose()
  assert.equal(listeners, 0)
  assert.equal(cubeDisposes, 1)
  assert.equal(sky.texture, null)

  let resolveDecode: ((picture: Panorama) => void) | undefined
  let midClosed = 0
  let allocated = 0
  const sky2 = createSky({domElement}, null, {
    decode: () =>
      new Promise(r => {
        resolveDecode = r
      }),
    createCanvas,
    makeCube: () => {
      allocated++
      return makeCube()
    },
  })
  const pending = sky2.fill()
  sky2.dispose()
  resolveDecode!({
    width: 64,
    height: 32,
    close() {
      midClosed++
    },
  })
  await pending
  assert.equal(midClosed, 1)
  assert.equal(allocated, 0)
})

test('createLens render aliases half-res targets with zero read-write feedback loops', t => {
  const win = Object.assign(new EventTarget(), {
    innerWidth: 640,
    innerHeight: 360,
    devicePixelRatio: 1,
    location: {search: ''},
  })
  let current: T.WebGLRenderTarget | null = null
  let passes = 0
  const renderer = {
    shadowMap: {},
    debug: {},
    info: {programs: [], reset() {}},
    setSize() {},
    getRenderTarget: () => current,
    setRenderTarget(target: T.WebGLRenderTarget | null) {
      current = target
    },
    render(obj: T.Object3D) {
      if (!current) return
      const mesh = (obj as T.Scene).children?.[0] as T.Mesh<T.BufferGeometry, T.ShaderMaterial> | undefined
      if (!mesh?.material?.uniforms) return
      passes++
      for (const [key, u] of Object.entries(mesh.material.uniforms))
        assert.notEqual(u.value, current.texture, `feedback loop on uniform ${key}`)
    },
    compile() {},
  }
  const sun = new T.DirectionalLight()
  sun.shadow.map = new T.WebGLRenderTarget(8, 8)
  t.after(() => sun.shadow.map?.dispose())
  const lens = createLens(null, new T.Scene(), new T.PerspectiveCamera(58, 1, 0.0035, 14), sun, {renderer, win})
  t.after(lens.dispose)
  lens.render({time: 1, near: 0.05, far: 0.2})
  assert.ok(passes >= 14)
})

test('createSky direct path skips canvas allocation, requests flipY decode, disposes panorama and closes bitmap', async () => {
  const domElement = new EventTarget()
  const flips: (boolean | undefined)[] = []
  let drawn: T.Texture | null = null
  let panoramaDisposed = 0
  let closed = 0
  let canvasCalls = 0
  const sky = createSky({domElement}, new Blob(), {
    direct: true,
    decode: async (_file, flip) => {
      flips.push(flip)
      return {
        width: 4096,
        height: 2048,
        close() {
          closed++
        },
      } as ImageBitmap
    },
    createCanvas: () => {
      canvasCalls++
      return {width: 0, height: 0, getContext: () => ({drawImage() {}})}
    },
    makeCube: () => ({
      texture: new T.Texture(),
      fromEquirectangularTexture(_renderer, panorama) {
        drawn = panorama
        panorama.addEventListener('dispose', () => panoramaDisposed++)
      },
      dispose() {},
    }),
  })
  await sky.fill()
  assert.deepEqual(flips, [true])
  assert.equal(canvasCalls, 0)
  assert.equal(closed, 1)
  assert.equal(panoramaDisposed, 1)
  assert.equal(drawn!.flipY, false)
  assert.equal(drawn!.mapping, T.EquirectangularReflectionMapping)
  assert.equal(drawn!.colorSpace, T.SRGBColorSpace)
  assert.equal(drawn!.image, null)
  sky.dispose()
})

test('withMeshopt starts workers once for overlapping parses and releases them when all finish', async () => {
  const calls: number[] = []
  const meshopt = {useWorkers: (n: number) => void calls.push(n)}
  let releaseA!: () => void, releaseB!: () => void
  const a = withMeshopt(() => new Promise<string>(r => (releaseA = () => r('a'))), 2, meshopt)
  const b = withMeshopt(
    () =>
      new Promise<void>((_r, reject) => {
        releaseB = () => reject(new Error('boom'))
      }),
    2,
    meshopt,
  )
  assert.deepEqual(calls, [2])
  releaseA()
  assert.equal(await a, 'a')
  assert.deepEqual(calls, [2])
  releaseB()
  await assert.rejects(b, /boom/)
  assert.deepEqual(calls, [2, 0])
})

test('createWorldDisposer frees KTX2, Meshopt workers, sky, atlas, pictures, BVH geometry, and probes idempotently', () => {
  const events: string[] = []
  const texA = {
    dispose() {
      events.push('texA')
    },
  }
  const texB = {
    dispose() {
      events.push('texB')
    },
  }
  const probeA = {
    dispose() {
      events.push('probeA')
    },
  }
  const probeB = {
    dispose() {
      events.push('probeB')
    },
  }
  const own = createWorldDisposer({
    atlas: {
      dispose() {
        events.push('atlas')
      },
    },
    ktx: {
      dispose() {
        events.push('ktx')
      },
    },
    meshopt: {
      useWorkers(n: number) {
        events.push('meshopt:' + n)
      },
    },
    getSky: () => ({
      dispose() {
        events.push('sky')
      },
    }),
    getBuilt: () => ({
      bvh: {
        geometry: {
          dispose() {
            events.push('bvh')
          },
        },
      },
      pictures: new Map([
        [texA, 0],
        [texB, 1],
      ]),
    }),
    getProbes: () => [probeA, probeB],
    onCleanup() {
      events.push('cleanup')
    },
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
  doc.addEventListener = (t: string, f: Listen[1], o?: Listen[2]) => {
    if (t === 'visibilitychange') visListeners++
    return origAdd(t, f, o)
  }
  doc.removeEventListener = (t: string, f: Unlisten[1], o?: Unlisten[2]) => {
    if (t === 'visibilitychange') visListeners--
    return origRemove(t, f, o)
  }

  let activeIntervals = 0
  ;(globalThis as Ticker).setInterval = (...a) => {
    activeIntervals++
    const t = prevSetInterval(...a)
    t.unref?.()
    return t
  }
  globalThis.clearInterval = id => {
    if (id !== undefined) activeIntervals--
    return prevClearInterval(id)
  }

  let stoppedOscs = 0
  let closedCtx = 0
  const param = (): Param => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
  })
  class MockAudioContext {
    currentTime = 0
    sampleRate = 800
    state = 'suspended'
    destination = {}
    resume() {
      this.state = 'running'
    }
    suspend() {
      this.state = 'suspended'
    }
    close() {
      closedCtx++
      this.state = 'closed'
      return Promise.resolve()
    }
    createBuffer(c: number, n: number): {getChannelData(channel: number): Float32Array} {
      return {getChannelData: () => new Float32Array(n)}
    }
  }
  for (const kind of [
    'Gain',
    'DynamicsCompressor',
    'Convolver',
    'Oscillator',
    'BiquadFilter',
    'StereoPanner',
    'BufferSource',
  ]) {
    ;(MockAudioContext.prototype as MockAudioContext & Record<string, () => Wire>)['create' + kind] = function () {
      const n: Wire = {
        connect(m) {
          return m
        },
        disconnect() {},
        start() {},
        stop() {
          if (kind === 'Oscillator') stoppedOscs++
        },
      }
      for (const k of ['gain', 'frequency', 'Q', 'pan', 'threshold', 'ratio'] as const) n[k] = param()
      return n
    }
  }
  globalThis.document = doc as Document
  ;(globalThis as Speaker).window = {AudioContext: MockAudioContext}

  try {
    const audio = createAudio()
    assert.equal(audio.toggle(), true)
    assert.equal(visListeners, 1)
    assert.equal(activeIntervals, 1)

    audio.hush(true)
    assert.equal(audio.on, false)
    assert.equal(audio.toggle(), false)
    audio.hush(false)
    assert.equal(audio.on, true)
    assert.equal(audio.toggle(), false)
    audio.hush(true)
    audio.hush(false)
    assert.equal(audio.on, false)
    assert.equal(audio.toggle(), true)

    audio.dispose()
    audio.dispose()
    assert.equal(audio.on, false)
    assert.equal(visListeners, 0)
    assert.equal(activeIntervals, 0)
    assert.equal(stoppedOscs, 8, '4 voices x 2 oscillators stopped')
    assert.equal(closedCtx, 1)
    assert.equal(audio.toggle(), false, 'cannot re-enable after dispose')
    assert.doesNotThrow(() => {
      audio.play('go')
      audio.update({fly: 0.1, level: 1})
    })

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

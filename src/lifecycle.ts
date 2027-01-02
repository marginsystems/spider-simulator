import type * as T from 'three'

type Pictured = Partial<Pick<T.Texture, 'isTexture' | 'dispose'>>
type Setting = Pictured | string | number | boolean | null | undefined
type Dressed = T.Material & {uniforms?: Record<string, T.IUniform<Setting | Setting[]>>}
type Furnished = T.Object3D & {
  geometry?: T.BufferGeometry
  material?: T.Material | T.Material[]
  skeleton?: T.Skeleton
  shadow?: T.LightShadow
}

interface Card {
  isContextLost?(): boolean
  getExtension?(name: 'WEBGL_lose_context'): {loseContext?(): void} | null
}
interface Drawing {
  getContext?(): Card | null
  dispose?(): void
}

type Timer = ReturnType<typeof setTimeout> | number
type Frames = Partial<Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'>>
type PageEvent = Event & {persisted?: boolean}
interface LifecycleOptions {
  onFrame?: (ms: number, t: number) => void
  onHide?: () => void
  onShow?: () => void
  onDispose?: () => void
  doc?: (EventTarget & {hidden: boolean}) | null
  win?: (EventTarget & Frames) | null
  raf?: (fn: FrameRequestCallback) => number
  caf?: (id: number) => void
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => Timer
  clearTimer?: (id: Timer) => void
}
interface ContextWatch {
  restore?: (event: Event, goesOn: () => void) => Promise<false | void> | void
  onRestored?: (event: Event) => void
  onLost?: (event: Event) => void
  onStuck?: (why: string) => void
  timeoutMs?: number
}

function isTextureLike(v: Setting | Setting[]): v is T.Texture {
  return Boolean(
    v && typeof v === 'object' && (v as Pictured).isTexture && typeof (v as Pictured).dispose === 'function',
  )
}

export function disposeScene(scene: Pick<T.Scene, 'environment' | 'background' | 'traverse'> | null | undefined) {
  if (!scene) return {geometries: 0, materials: 0, textures: 0, shadows: 0}
  const geometries = new Set<T.BufferGeometry>()
  const materials = new Set<T.Material>()
  const textures = new Set<Pictured>()
  const shadows = new Set<T.LightShadow>()

  const disposeTexture = (tex: Pictured | null | undefined) => {
    if (!tex || textures.has(tex) || typeof tex.dispose !== 'function') return
    textures.add(tex)
    tex.dispose()
  }

  const disposeMaterial = (mat: Dressed | null | undefined) => {
    if (!mat || materials.has(mat)) return
    materials.add(mat)
    for (const [key, value] of Object.entries(mat) as [string, Setting][]) {
      if (key === 'userData' || key === 'uniforms') continue
      if (
        isTextureLike(value) ||
        ((key === 'map' || key.endsWith('Map')) &&
          value &&
          typeof value === 'object' &&
          typeof value.dispose === 'function')
      ) {
        disposeTexture(value)
      }
    }
    if (mat.uniforms && typeof mat.uniforms === 'object') {
      for (const uniform of Object.values(mat.uniforms)) {
        const value = uniform?.value
        if (isTextureLike(value)) disposeTexture(value)
        else if (Array.isArray(value)) {
          for (const item of value) if (isTextureLike(item)) disposeTexture(item)
        }
      }
    }
    mat.dispose?.()
  }

  if (scene.environment && typeof scene.environment.dispose === 'function') {
    disposeTexture(scene.environment)
    scene.environment = null
  }
  if (scene.background && typeof (scene.background as T.Texture).dispose === 'function') {
    disposeTexture(scene.background as T.Texture)
    scene.background = null
  }

  scene.traverse?.((obj: Furnished) => {
    if (obj.geometry && !geometries.has(obj.geometry)) {
      geometries.add(obj.geometry)
      obj.geometry.dispose?.()
    }
    if (Array.isArray(obj.material)) {
      for (const mat of obj.material) disposeMaterial(mat)
    } else if (obj.material) {
      disposeMaterial(obj.material)
    }
    if (obj.customDepthMaterial) disposeMaterial(obj.customDepthMaterial)
    if (obj.customDistanceMaterial) disposeMaterial(obj.customDistanceMaterial)
    if (obj.skeleton?.boneTexture) disposeTexture(obj.skeleton.boneTexture)
    if (obj.shadow && !shadows.has(obj.shadow)) {
      shadows.add(obj.shadow)
      obj.shadow.dispose?.()
    }
  })

  return {
    geometries: geometries.size,
    materials: materials.size,
    textures: textures.size,
    shadows: shadows.size,
  }
}

export function releaseRenderer(renderer: Drawing | null | undefined) {
  if (!renderer) return
  let gl: Card | null = null
  try {
    gl = renderer.getContext?.() ?? null
  } catch {}
  try {
    renderer.dispose?.()
  } catch {}
  try {
    if (!gl?.isContextLost?.()) gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.()
  } catch {}
}

export function createLifecycle({
  onFrame,
  onHide,
  onShow,
  onDispose,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
  raf = fn => (win?.requestAnimationFrame ?? globalThis.requestAnimationFrame)(fn),
  caf = id => (win?.cancelAnimationFrame ?? globalThis.cancelAnimationFrame)(id),
  now = () => performance.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = id => clearTimeout(id),
}: LifecycleOptions = {}) {
  let rafId: number | null = null
  let lost = false
  let disposed = false
  let last: number | null = null
  const cleanups: (() => void)[] = []

  const isHidden = () => Boolean(doc?.hidden)

  function cancelFrame() {
    if (rafId === null) return
    const id = rafId
    rafId = null
    caf(id)
  }

  function loop(t: number) {
    rafId = null
    if (disposed || lost || isHidden()) return
    const ms = last === null ? 0 : Math.max(0, t - last)
    last = t
    try {
      onFrame?.(ms, t)
    } finally {
      if (!disposed && !lost && !isHidden()) scheduleFrame()
    }
  }

  function scheduleFrame() {
    if (rafId !== null || disposed || lost || isHidden()) return false
    rafId = raf(loop)
    return true
  }

  function resetLast(t = now()) {
    last = t
  }

  function onVisibilityChange() {
    if (disposed) return
    if (isHidden()) {
      cancelFrame()
      onHide?.()
    } else {
      onShow?.()
      if (!disposed && !lost) {
        resetLast()
        scheduleFrame()
      }
    }
  }

  function onPageShow(e: PageEvent) {
    if (disposed || !e?.persisted) return
    if (!lost && !isHidden()) {
      resetLast()
      scheduleFrame()
    }
  }

  function onPageHide(e: PageEvent) {
    if (e?.persisted) return
    dispose()
  }

  function watchContext(
    canvas: EventTarget | null,
    {restore, onRestored, onLost, onStuck, timeoutMs = 6000}: ContextWatch = {},
  ) {
    if (!canvas) return () => {}
    let given: Timer | null = null
    let turn = 0

    const clearGiven = () => {
      if (given === null) return
      clearTimer(given)
      given = null
    }

    const handleLost = (event: Event) => {
      if (disposed) return
      event?.preventDefault?.()
      lost = true
      turn++
      cancelFrame()
      clearGiven()
      onLost?.(event)
      given = setTimer(() => {
        given = null
        if (lost && !disposed) onStuck?.('The graphics card stopped and did not come back.')
      }, timeoutMs)
    }

    const handleRestored = async (event: Event) => {
      if (disposed) return
      clearGiven()
      const mine = ++turn
      const wait = () => {
        if (mine !== turn || disposed) return
        clearGiven()
        given = setTimer(() => {
          given = null
          if (mine === turn && lost && !disposed) {
            turn++
            onStuck?.('The pictures of the kitchen did not come back.')
          }
        }, timeoutMs)
      }
      wait()
      try {
        await restore?.(event, wait)
      } catch (e) {
        console.error(e)
        if (mine === turn && !disposed) {
          clearGiven()
          onStuck?.('The pictures of the kitchen did not come back.')
        }
        return
      }
      if (mine !== turn || disposed) return
      clearGiven()
      lost = false
      resetLast()
      if (!isHidden()) scheduleFrame()
      onRestored?.(event)
    }

    canvas.addEventListener('webglcontextlost', handleLost)
    canvas.addEventListener('webglcontextrestored', handleRestored)

    const unwatch = () => {
      turn++
      clearGiven()
      canvas.removeEventListener('webglcontextlost', handleLost)
      canvas.removeEventListener('webglcontextrestored', handleRestored)
    }
    cleanups.push(unwatch)
    return unwatch
  }

  function dispose() {
    if (disposed) return
    disposed = true
    cancelFrame()
    doc?.removeEventListener?.('visibilitychange', onVisibilityChange)
    win?.removeEventListener?.('pageshow', onPageShow)
    win?.removeEventListener?.('pagehide', onPageHide)
    while (cleanups.length) {
      const fn = cleanups.pop()
      try {
        fn!()
      } catch {}
    }
    onDispose?.()
  }

  doc?.addEventListener?.('visibilitychange', onVisibilityChange)
  win?.addEventListener?.('pageshow', onPageShow)
  win?.addEventListener?.('pagehide', onPageHide)

  return {
    get rafId() {
      return rafId
    },
    get lost() {
      return lost
    },
    get hidden() {
      return isHidden()
    },
    get disposed() {
      return disposed
    },
    get last() {
      return last
    },
    scheduleFrame,
    cancelFrame,
    resetLast,
    watchContext,
    dispose,
  }
}

export type Lifecycle = ReturnType<typeof createLifecycle>

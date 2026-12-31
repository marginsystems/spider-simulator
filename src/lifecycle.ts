// @ts-nocheck
function isTextureLike(v) {
  return Boolean(v && typeof v === 'object' && v.isTexture && typeof v.dispose === 'function')
}

export function disposeScene(scene) {
  if (!scene) return {geometries: 0, materials: 0, textures: 0, shadows: 0}
  const geometries = new Set()
  const materials = new Set()
  const textures = new Set()
  const shadows = new Set()

  const disposeTexture = tex => {
    if (!tex || textures.has(tex) || typeof tex.dispose !== 'function') return
    textures.add(tex)
    tex.dispose()
  }

  const disposeMaterial = mat => {
    if (!mat || materials.has(mat)) return
    materials.add(mat)
    for (const [key, value] of Object.entries(mat)) {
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
  if (scene.background && typeof scene.background.dispose === 'function') {
    disposeTexture(scene.background)
    scene.background = null
  }

  scene.traverse?.(obj => {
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

export function releaseRenderer(renderer) {
  if (!renderer) return
  let gl = null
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
} = {}) {
  let rafId = null
  let lost = false
  let disposed = false
  let last = null
  const cleanups = []

  const isHidden = () => Boolean(doc?.hidden)

  function cancelFrame() {
    if (rafId === null) return
    const id = rafId
    rafId = null
    caf(id)
  }

  function loop(t) {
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

  function onPageShow(e) {
    if (disposed || !e?.persisted) return
    if (!lost && !isHidden()) {
      resetLast()
      scheduleFrame()
    }
  }

  function onPageHide(e) {
    if (e?.persisted) return
    dispose()
  }

  function watchContext(canvas, {restore, onRestored, onLost, onStuck, timeoutMs = 6000} = {}) {
    if (!canvas) return () => {}
    let given = null
    let turn = 0

    const clearGiven = () => {
      if (given === null) return
      clearTimer(given)
      given = null
    }

    const handleLost = event => {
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

    const handleRestored = async event => {
      if (disposed) return
      clearGiven()
      const mine = ++turn
      given = setTimer(() => {
        given = null
        if (mine === turn && lost && !disposed) {
          turn++
          onStuck?.('The pictures of the kitchen did not come back.')
        }
      }, timeoutMs)
      try {
        await restore?.(event)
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
        fn()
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

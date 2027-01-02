import * as T from 'three'

type Caster = T.Mesh<T.BufferGeometry, T.Material>
export interface ShadeRenderer {
  shadowMap: Pick<T.WebGLShadowMap, 'enabled' | 'autoUpdate' | 'needsUpdate' | 'render'>
  getRenderTarget(): T.WebGLRenderTarget | null
  setRenderTarget(target: T.WebGLRenderTarget | null): void
  copyFramebufferToTexture(texture: T.Texture): void
  domElement?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>
}

export const DRIFT = 0.2
const AGAIN = 300

const shown = (o: T.Object3D | null): boolean => !o || (o.visible && shown(o.parent))
const casts = (o: T.Object3D): o is Caster => (o as Caster).isMesh === true && o.castShadow

export function castersIn(roots: T.Object3D[]) {
  const all: Caster[] = []
  for (const root of roots)
    root.traverse(o => {
      if (casts(o) && !Array.isArray(o.material)) all.push(o)
    })
  return all
}

export function createStillShade(
  renderer: ShadeRenderer,
  scene: T.Scene,
  camera: T.Camera,
  sun: T.DirectionalLight,
  roots: T.Object3D[],
  toggled: T.Object3D[] = roots,
) {
  const {shadow} = sun,
    maps = renderer.shadowMap,
    draw = maps.render,
    casters = castersIn(roots),
    fixed = new Set<T.Object3D>(casters),
    held: T.Object3D[] = [],
    kept = {value: null as T.Texture | null},
    anchor = new T.Vector3(),
    towards = new T.Vector3(),
    now = new T.Vector3(),
    last = new T.Vector3(),
    only: T.Light[] = [sun],
    others: T.Light[] = []
  let store: T.FramebufferTexture | null = null,
    on = false,
    stale = true,
    age = 0,
    state = 0

  const sheet = new T.BufferGeometry()
  sheet.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const copy = new T.ShaderMaterial({
    uniforms: {kept},
    side: T.DoubleSide,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `#include <packing>
uniform sampler2D kept;
void main(){
  vec4 d=texelFetch(kept,ivec2(gl_FragCoord.xy),0);
  gl_FragColor=d;
  gl_FragDepth=unpackRGBAToDepth(d);
}`,
  })
  const back = new T.Mesh(sheet, copy)
  back.castShadow = true
  back.frustumCulled = false
  back.customDepthMaterial = copy

  const seen = () => toggled.reduce((n, root, i) => n + (shown(root) ? 1 << i : 0), 0)
  const release = () => {
    for (const o of held) o.castShadow = true
    held.length = 0
  }
  const hold = (o: T.Object3D) => {
    o.castShadow = false
    held.push(o)
  }

  function refresh(eye: T.Camera, live: T.WebGLRenderTarget) {
    store ??= new T.FramebufferTexture(live.width, live.height)
    store.minFilter = store.magFilter = T.NearestFilter
    scene.traverseVisible(o => {
      if (casts(o) && !fixed.has(o)) hold(o)
    })
    const before = renderer.getRenderTarget()
    try {
      shadow.needsUpdate = true
      maps.needsUpdate = true
      draw.call(maps, only, scene, eye)
      renderer.setRenderTarget(live)
      renderer.copyFramebufferToTexture(store)
    } finally {
      renderer.setRenderTarget(before)
      release()
    }
    kept.value = store
    anchor.copy(sun.target.position)
    towards.copy(now)
    state = seen()
    stale = false
    age = 0
  }

  function render(lights: T.Light[], world: T.Scene, eye: T.Camera) {
    if (
      !on ||
      world !== scene ||
      eye !== camera ||
      !maps.enabled ||
      !(maps.autoUpdate || maps.needsUpdate) ||
      !shadow.needsUpdate ||
      !shadow.map ||
      !lights.includes(sun)
    )
      return draw.call(maps, lights, world, eye)
    now.subVectors(sun.position, sun.target.position).normalize()
    if (
      stale ||
      ++age > AGAIN ||
      !anchor.equals(sun.target.position) ||
      now.distanceTo(towards) > 1e-6 ||
      state !== seen()
    )
      refresh(eye, shadow.map)
    casters.forEach(hold)
    scene.children.unshift(back)
    try {
      shadow.needsUpdate = true
      maps.needsUpdate = true
      draw.call(maps, only, scene, eye)
    } finally {
      scene.children.shift()
      release()
    }
    others.length = 0
    for (const l of lights) if (l !== sun) others.push(l)
    if (others.length) {
      maps.needsUpdate = true
      draw.call(maps, others, world, eye)
    }
  }
  maps.render = render
  const lost = () => {
    stale = true
  }
  renderer.domElement?.addEventListener('webglcontextrestored', lost)

  function free() {
    store?.dispose()
    store = null
    kept.value = null
    stale = true
  }

  return {
    settle(target: T.Vector3, light: T.Vector3, steady: boolean) {
      on = steady && light.distanceTo(last) < 1e-6
      last.copy(light)
      if (!on) stale = true
      else if (!stale && target.distanceTo(anchor) < DRIFT) target.copy(anchor)
      return target
    },
    rest() {
      on = false
      free()
    },
    dispose() {
      on = false
      free()
      if (maps.render === render) maps.render = draw
      renderer.domElement?.removeEventListener('webglcontextrestored', lost)
      sheet.dispose()
      copy.dispose()
    },
  }
}

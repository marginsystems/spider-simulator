import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSight, walled, pools, sheets, pane, narrowTo, cull, waterView} from './optics.ts'
import {skyCube} from './street/index.ts'
import {footprint} from './leaks.ts'
import {wet} from './street/road.ts'
import {ORIGIN} from './world.ts'

const surfaces = Object.keys(sheets).map(name => Object.assign(new T.Object3D(), {name}))
function look(x: number, y: number, z: number, yaw: number, pitch = 0.25) {
  const camera = new T.PerspectiveCamera(60, 16 / 9, 0.0035, 14)
  camera.position.set(x, y, z).add(ORIGIN)
  camera.rotation.set(-pitch, yaw, 0, 'YXZ')
  camera.updateMatrixWorld()
  const sight = createSight()
  return {...sight.find(camera, surfaces, true), seen: {...sight.seen}}
}

test('the boxes hold every wet place', () => {
  const holds = (list: number[][], x: number, z: number) =>
    list.some(([l, r, b, f]) => x >= l && x <= r && z >= b && z <= f)
  for (let x = -0.4; x < 0.4; x += 0.004)
    for (let z = 0.5; z < 2.2; z += 0.004) {
      const pool = footprint(x, 0, z)
      if (pool) assert.ok(holds(sheets[pool], x, z), `${pool} at ${x}, ${z}`)
    }
  for (let x = -1.8; x < 1.8; x += 0.02)
    for (let z = -7; z < 0; z += 0.02) if (wet(x, z)) assert.ok(holds(pools, x, z), `puddle at ${x}, ${z}`)
})

test('water in plain sight is mirrored', () => {
  assert.ok(look(0, 0.03, 0.1, 0).wet)
  assert.ok(look(0.3, 0.08, -0.5, -0.8, 0.4).wet)
  assert.ok(look(0.6, 0.05, -0.72, 0, 1.3).wet)
  assert.ok(look(0, 0.03, 1.5, 0).nearby)
  assert.ok(look(0, 0.03, 2.25, 0).nearby)
  assert.ok(look(0, 0.03, 0.2, Math.PI).nearby)
  assert.ok(look(0, 0.03, 1.9, 0).wet)
})

test('water behind a wall or out of the picture is not mirrored', () => {
  assert.deepEqual([look(0.14, 0.03, -1.72, 0).wet, look(0.14, 0.03, -1.72, 0).nearby], [false, false])
  assert.equal(look(0, 0.1, -0.1, 0, 1.3).wet, false, 'looking down at dry road')
  assert.equal(look(1.1, 0.03, 0.2, Math.PI + 0.5).nearby, false, 'behind the house wall')
  assert.equal(look(0.6, 0.03, 1.9, 0.3).wet, false, 'behind the cupboard')
  assert.equal(walled({x: 0, y: 0.6, z: -1.9}, pools[4]), false)
  assert.equal(walled({x: 0, y: 0.03, z: 0.2}, sheets.channel[0]), false)
})

test('the mirrored part of the picture holds the water that is seen', () => {
  const {seen, wet: some} = look(0.6, 0.03, -0.2, 0, 0.1)
  assert.ok(some)
  assert.ok(seen.left < seen.right && seen.bottom < seen.top)
  const horizon = Math.tan(0.1) / Math.tan(Math.PI / 6)
  assert.ok(seen.top < horizon, 'nothing above the horizon: ' + seen.top)
  assert.ok(seen.bottom > -1, 'nothing at the feet of the lens: ' + seen.bottom)
  const under = look(0.63, 0.03, -0.72, 0).seen
  assert.ok(under.left <= -1 && under.right >= 1 && under.bottom <= -1, JSON.stringify(under))
  assert.ok(under.top < Math.tan(0.25) / Math.tan(Math.PI / 6), 'nothing above the horizon: ' + under.top)
})

test('a box around the lens is cut off in front of it', () => {
  const camera = new T.PerspectiveCamera(60, 16 / 9, 0.0035, 14)
  camera.position.set(0, 0.03, 0).add(ORIGIN)
  camera.updateMatrixWorld()
  const matrix = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const seen = pane([0.02, 0.05, -1, 1], matrix, {left: 1, right: -1, bottom: 1, top: -1})
  assert.ok(seen.left > 0 && seen.top < 0 && seen.bottom < -1, JSON.stringify(seen))
  for (let z = -0.01; z > -1; z -= 0.01)
    for (const x of [0.02, 0.05]) {
      const p = new T.Vector3(x, 0, z).add(ORIGIN).project(camera)
      assert.ok(p.x >= seen.left - 1e-6 && p.x <= seen.right + 1e-6 && p.y >= seen.bottom - 1e-6 && p.y <= seen.top)
    }
})

test('only what lies in the mirrored part is drawn into it', () => {
  const camera = new T.PerspectiveCamera(60, 1, 0.01, 10)
  camera.updateMatrixWorld()
  const root = new T.Group(),
    at = (x: number, y: number) => {
      const m = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.1))
      m.position.set(x, y, -2)
      root.add(m)
      return m
    }
  const low = at(0, -0.8),
    high = at(0, 0.8),
    free = at(0.2, 0.8)
  free.frustumCulled = false
  root.updateMatrixWorld()
  const cut = narrowTo({left: -0.5, right: 0.5, bottom: -1, top: -0.4}, new T.Matrix4())
  const frustum = new T.Frustum().setFromProjectionMatrix(
    cut.multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse),
  )
  assert.deepEqual(cull(root, frustum, []), [high])
  assert.ok(low.visible && !high.visible && free.visible)
})

test('waterView starts at 1x1, grows on fit, and shrinks back to 1x1 when leaving water', () => {
  const gl = {
    RENDERBUFFER: 1 as const,
    RGBA16F: 2 as const,
    DEPTH_COMPONENT24: 3 as const,
    SAMPLES: 4 as const,
    getInternalformatParameter: () => new Int32Array([4, 2]),
  }
  const renderer = {
    shadowMap: {autoUpdate: true} as T.WebGLShadowMap,
    getContext: () => gl,
    getRenderTarget: () => null,
    setRenderTarget() {},
    render() {},
  }
  const water = waterView({renderer, size: () => [640, 360]}, new T.Scene(), new T.PerspectiveCamera(), true)
  assert.deepEqual([water.reflection.width, water.reflection.height], [1, 1])
  water.fit()
  assert.deepEqual([water.reflection.width, water.reflection.height], [640, 360])
  water.reflection.scissorTest = true
  water.shrink()
  assert.deepEqual([water.reflection.width, water.reflection.height], [1, 1])
  assert.equal(water.reflection.scissorTest, false)
  water.dispose()
})

test('skyCube bakes a depthless cubemap from image height and immediately frees the 2D panorama', () => {
  let closed = 0,
    disposed = 0,
    baked: T.Texture | null = null
  const orig = T.WebGLCubeRenderTarget.prototype.fromEquirectangularTexture
  T.WebGLCubeRenderTarget.prototype.fromEquirectangularTexture = function (_r, texture) {
    baked = texture
    return this
  }
  try {
    const panorama = new T.Texture()
    panorama.image = {
      width: 2048,
      height: 1024,
      close() {
        closed++
      },
    }
    panorama.addEventListener('dispose', () => disposed++)
    const cube = skyCube({} as T.WebGLRenderer, panorama)
    assert.equal(cube.width, 1024)
    assert.equal(cube.height, 1024)
    assert.equal(cube.depthBuffer, false)
    assert.equal(baked, panorama)
    assert.equal(disposed, 1)
    assert.equal(closed, 1)
    assert.equal(panorama.image, null)
    cube.dispose()
  } finally {
    T.WebGLCubeRenderTarget.prototype.fromEquirectangularTexture = orig
  }
})

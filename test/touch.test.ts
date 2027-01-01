import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createInput} from '../src/input.ts'
import type {Input, InputActions, InputParts} from '../src/input.ts'
import {createCamera} from '../src/camera.ts'
import {createOrbit} from '../src/orbit.ts'
import {createPlayer} from '../src/player.ts'
import {edge, hanging, sighted} from '../src/hunt.ts'
import {REMIX} from '../src/remix.config.ts'
import type {TestContext} from 'node:test'

type Globals = Partial<Pick<typeof globalThis, 'document' | 'addEventListener' | 'innerWidth' | 'innerHeight'>>
type LooseParts = Omit<InputParts, 'on'> & {on: Partial<InputActions>}

const flat = new MeshBVH(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2))
function controls(t: TestContext, scale = 1) {
  const win = new EventTarget(),
    doc = new EventTarget() as Document,
    buttons = new Map<string, HTMLElement>()
  ;(doc as {querySelector(selector: string): Element | null | undefined}).querySelector = selector => {
    if (!buttons.has(selector))
      buttons.set(selector, Object.assign(new EventTarget() as HTMLElement, {setPointerCapture() {}}))
    return buttons.get(selector)
  }
  doc.body = {classList: {remove() {}}} as HTMLElement
  const pad = doc.querySelector('#stick') as HTMLElement,
    nub = ((pad as {firstElementChild: Element | null}).firstElementChild = {style: {}} as HTMLElement)
  pad.getBoundingClientRect = () =>
    ({
      left: 100 - 56 * scale,
      top: 100 - 56 * scale,
      width: 112 * scale,
      height: 112 * scale,
    }) as DOMRect
  globalThis.document = doc
  ;(globalThis as Globals).addEventListener = win.addEventListener.bind(win) as typeof addEventListener
  const orbit = createOrbit(),
    cam = createCamera(new T.PerspectiveCamera(), orbit)
  const player = createPlayer(flat, {}),
    actions: string[] = []
  player.reset()
  const hands = (createInput as (parts: LooseParts) => Input)({
    screen: () => 'play',
    orbit,
    coarse: true,
    free: true,
    on: {
      look: cam.turn,
      point() {},
      pause() {},
      eyes() {},
      weave() {},
      leap(down) {
        actions.push(down ? 'press' : 'release')
        if (down) player.press()
        else player.release()
      },
      cancelLeap() {
        actions.push('cancel')
        player.calm()
      },
    },
  })
  t.after(() => {
    hands.dispose()
    delete (globalThis as Globals).document
    delete (globalThis as Globals).addEventListener
  })
  const finger =
    (selector: string) =>
    (type: string, id: number, x = 0, y = 0) =>
      doc.querySelector(selector)!.dispatchEvent(
        Object.assign(new Event(type), {
          pointerType: 'touch',
          pointerId: id,
          clientX: 100 + x * scale,
          clientY: 100 + y * scale,
        }),
      )
  const key = (type: string, code: string) => win.dispatchEvent(Object.assign(new Event(type), {code}))
  return {
    hands,
    cam,
    player,
    actions,
    win,
    key,
    nub,
    stick: finger('#stick'),
    pounce: finger('#leap'),
    way: () => hands.way(new T.Vector2()),
  }
}

test('the cursor jump during mouse capture leaves the camera alone on Play and Resume', t => {
  const {cam, win} = controls(t)
  globalThis.innerWidth = 844
  globalThis.innerHeight = 390
  t.after(() => {
    delete (globalThis as Globals).innerWidth
    delete (globalThis as Globals).innerHeight
  })
  const move = (movementX: number, movementY: number) =>
    win.dispatchEvent(
      Object.assign(new Event('pointermove'), {
        pointerType: 'mouse',
        clientX: 69,
        clientY: 219,
        movementX,
        movementY,
      }),
    )
  for (let i = 1; i <= 2; i++) {
    ;(document as {pointerLockElement: Element | null}).pointerLockElement = document.querySelector('#world')
    move(-69, -219)
    document.dispatchEvent(new Event('pointerlockchange'))
    move(0, 0)
    assert.equal(cam.free, 0)
    assert.equal(cam.pitch, 0.24)
    move(1, 0)
    assert.equal(cam.yaw, -0.0023 * i)
    assert.ok(cam.free > 0)
    ;(document as {pointerLockElement: Element | null}).pointerLockElement = null
    document.dispatchEvent(new Event('pointerlockchange'))
    cam.free = 0
  }
})

for (const scale of [1, 0.8])
  test('the stick has a quiet inner throw and still reaches full speed at scale ' + scale, t => {
    const {stick, way, nub} = controls(t, scale)
    stick('pointerdown', 1, 2, -2)
    assert.equal(way().length(), 0)
    stick('pointermove', 1, 12, -16)
    assert.ok(way().length() > 0.2 && way().length() * REMIX.spider.walk < 0.06)
    assert.ok(way().normalize().distanceTo(new T.Vector2(0.6, 0.8)) < 1e-8)
    stick('pointermove', 1, 0, -22)
    assert.ok(Math.abs(way().y - REMIX.spider.stalk) < 1e-8)
    stick('pointerdown', 2, -50)
    stick('lostpointercapture', 2)
    assert.ok(way().y > 0, 'another finger cannot take over the stick')
    stick('pointermove', 1, 0, -38)
    assert.ok(way().y > 0.9999)
    stick('pointermove', 1, -100, 100)
    assert.ok(Math.abs(way().length() - 1) < 1e-8)
    stick('pointercancel', 1)
    assert.equal(way().length(), 0)
    assert.equal(nub.style.transform, '')
  })

test('dragging Pounce acquires a fly without lifting the other thumb, and releases once', t => {
  const {cam, player, actions, stick, pounce, way} = controls(t)
  const fly = (x: number, z: number) => ({alive: true, trip: 1, pos: player.pos.clone().add(new T.Vector3(x, 0, z))})
  const behind = fly(0, 0.04),
    ahead = fly(0.05, -0.05)
  const target = () => sighted([behind, ahead], player, cam.yaw, flat)
  stick('pointerdown', 1, 0, -18)
  pounce('pointerdown', 2)
  pounce('pointermove', 2, 3, 4)
  assert.equal(cam.yaw, 0)
  assert.equal(target(), null)
  pounce('pointerdown', 3)
  pounce('pointerup', 3)
  pounce('pointermove', 2, 35)
  pounce('pointermove', 2, 135)
  assert.ok(Math.abs(cam.yaw + 0.78) < 1e-8)
  assert.equal(target(), ahead)
  player.plan(way(), cam.heading(), target()!.pos)
  assert.ok(player.charging && player.prey)
  pounce('pointerup', 2, 135)
  pounce('lostpointercapture', 2)
  assert.ok(player.fire && !player.held)
  assert.deepEqual(actions, ['press', 'release'])
  assert.ok(way().y > 0)
  stick('pointerup', 1)
  assert.equal(way().length(), 0)
})

test('cancel, lost capture, pause and blur abandon the press and ignore late events', t => {
  const {hands, cam, player, actions, win, stick, pounce, way} = controls(t)
  for (const stop of ['pointercancel', 'lostpointercapture', 'pause', 'blur']) {
    stick('pointerdown', 1, 0, -38)
    pounce('pointerdown', 2)
    if (stop === 'pause') hands.clear()
    else if (stop === 'blur') win.dispatchEvent(new Event('blur'))
    else {
      pounce(stop, 2)
      assert.equal(way().y, 1)
      stick(stop, 1)
    }
    pounce('pointermove', 2, 60)
    pounce('pointerup', 2, 60)
    stick('pointermove', 1, 0, -38)
    assert.deepEqual(actions.splice(0), ['press', 'cancel'])
    assert.ok(!player.charging && !player.held && !player.fire)
    assert.equal(cam.yaw, 0)
    assert.equal(way().length(), 0)
  }
})

test('keyboard and touch share one crouch until the last release', t => {
  const {key, actions, pounce, way} = controls(t)
  key('keydown', 'KeyW')
  key('keydown', 'ShiftLeft')
  assert.equal(way().y, REMIX.spider.stalk)
  key('keydown', 'Space')
  pounce('pointerdown', 1)
  key('keyup', 'Space')
  assert.deepEqual(actions, ['press'])
  pounce('pointerup', 1)
  assert.deepEqual(actions, ['press', 'release'])
})
test('under the table the arrow leads over the nearest edge, and does not jump at a corner', () => {
  const at = (x: number, y: number, z: number) => new T.Vector3(x, y, z),
    out = new T.Vector3(),
    down = {up: at(0, -1, 0), mode: 'ground'}
  assert.ok(hanging({...down, pos: at(0.3, -0.04, 0.2)}))
  assert.ok(!hanging({...down, up: at(0, 1, 0), pos: at(0.3, 0.005, 0.2)}))
  assert.ok(!hanging({...down, pos: at(0.3, -0.6, 0.2)}), 'on the way down the towel')
  assert.ok(!hanging({...down, mode: 'air', pos: at(0.3, -0.04, 0.2)}))
  assert.equal(edge(at(0.3, -0.04, 0.2), null, out), 'z')
  assert.deepEqual(out.toArray(), [0.3, -0.015, 0.48])
  assert.equal(edge(at(-0.8, -0.04, -0.1), null, out), 'x')
  assert.deepEqual(out.toArray(), [-0.86, -0.015, -0.1])
  for (const was of ['x', 'z'] as const) assert.equal(edge(at(0.66, -0.04, 0.27), was, out), was)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {createArcade} from '../src/arcade.ts'
import {createWire, read} from '../src/net/wire.ts'
import type {ArcadeWindow, PurchaseRequest, SaveRequest, SupporterBadge} from '../src/arcade.ts'
import type {ClientMessage, Line, ServerMessage, Welcome} from '../src/net/wire.ts'

interface Sent {
  owa: string
  action: PurchaseRequest['action'] | SaveRequest['action']
  id?: string
  sku?: string
  reason?: SaveRequest['reason']
}
interface Answer extends Partial<Sent> {
  ok?: boolean
  owned?: boolean
  eligible?: boolean
}
type Claimed = boolean | number | string | null
interface Visitor {
  id: string
  supporter?: Claimed
  profile?: {supporter: boolean}
}
interface RelayLine {
  t: 'welcome' | 'join' | 'event' | 'cosmetics'
  id?: string
  players?: Visitor[]
  player?: Visitor
  supporter?: Claimed
  from?: string
  e?: {t: string; supporter: boolean}
}
type Joined = Extract<ServerMessage, {t: 'join'}>
interface Copy {
  textContent: string
}
interface Panel extends EventTarget {
  hidden: boolean
  querySelector(): Copy
}
interface Button extends EventTarget {
  hidden: boolean
  disabled: boolean
  'aria-pressed'?: boolean
  setAttribute(name: 'aria-pressed', value: boolean): void
}
interface Parent {
  postMessage(data: Sent): void
}
interface Frame extends EventTarget {
  document: {querySelector(selector: string): Panel | Button | undefined; hidden?: boolean}
  location: {origin: string}
  parent: Parent
  crypto: Crypto
}

function page(badge?: SupporterBadge) {
  const panel = new EventTarget() as Panel,
    buy = new EventTarget() as Button,
    wear = new EventTarget() as Button,
    prompt = new EventTarget() as Panel,
    save = new EventTarget() as Button,
    skip = new EventTarget() as Button
  const out: Sent[] = [],
    copy = {} as Copy,
    win = new EventTarget() as Frame
  panel.hidden = prompt.hidden = true
  wear.setAttribute = (name, value) => {
    wear[name] = value
  }
  panel.querySelector = () => copy
  win.document = {
    querySelector: selector =>
      (
        ({
          '#support': panel,
          '#tryBadge': wear,
          '#getBadge': buy,
          '#guestSave': prompt,
          '#saveSpider': save,
          '#skipSave': skip,
        }) as Record<string, Panel | Button>
      )[selector],
  }
  win.location = {origin: 'https://play.openwebarcade.com'}
  win.parent = {postMessage: data => out.push(data)}
  win.crypto = crypto
  const api = createArcade(win as ArcadeWindow, badge)
  const reply = (data: Answer, origin = 'https://openwebarcade.com', source: Partial<Parent> = win.parent) =>
    win.dispatchEvent(Object.assign(new Event('message'), {data, source, origin}))
  return {api, reply, win, out, panel, prompt, wear, buy, copy, save, skip}
}

test('only a matching arcade reply exposes checkout and ownership stays with the arcade', t => {
  const {api, reply, out, panel, buy, copy} = page()
  t.after(api.dispose)
  api.status()
  const ask = out.at(-1)!,
    answer = {...ask, ok: true, owned: false}
  assert.equal(ask.action, 'status')
  assert.equal(ask.sku, 'supporter')
  reply(answer, 'https://invalid.example')
  reply(answer, 'https://openwebarcade.com', {})
  reply({...answer, id: 'other'})
  reply({...answer, sku: 'other'})
  assert.equal(panel.hidden, true)
  reply(answer)
  assert.equal(panel.hidden || buy.hidden || buy.disabled, false)
  buy.dispatchEvent(new Event('click'))
  assert.equal(out.at(-1)!.action, 'checkout')
  assert.equal(buy.disabled, true)
  const pending = out.at(-1)!
  api.status()
  assert.equal(out.at(-1), pending)
  reply({...pending, ok: false})
  assert.match(copy.textContent, /Try again/)
  api.status()
  reply({...out.at(-1), ok: true, owned: true}, 'https://spider-simulator.openwebarcade.com')
  assert.equal(buy.hidden, true)
  assert.match(copy.textContent, /active/)
  api.status()
  reply({...out.at(-1), ok: false})
  assert.equal(panel.hidden, true)
})

test('a photo can wait for the first answer about the badge', async t => {
  const seen: boolean[] = [],
    {api, reply, out} = page({onOwnership: on => seen.push(on)}),
    late = Symbol(),
    soon = () => new Promise(r => setTimeout(r, 5, late))
  t.after(api.dispose)
  assert.equal(await Promise.race([api.told, soon()]), late)
  api.status()
  assert.equal(await Promise.race([api.told, soon()]), late)
  reply({...out.at(-1), ok: true, owned: true})
  await api.told
  assert.deepEqual(seen, [true])
})

test('a preview shows the badge here only, and never counts as owning it', t => {
  const seen: string[] = [],
    {api, reply, out, wear, buy, copy, panel} = page({
      onOwnership: on => seen.push('owned ' + on),
      onPreview: on => seen.push('preview ' + on),
    })
  t.after(api.dispose)
  const press = (b: Button) => b.dispatchEvent(new Event('click'))
  const answer = (extra?: Answer) => reply({...out.at(-1), ok: true, owned: false, ...extra})
  api.status()
  answer()
  const asked = out.length
  press(wear)
  assert.deepEqual(seen.splice(0), ['owned false', 'preview true'])
  assert.equal(wear['aria-pressed'], true)
  assert.match(copy.textContent, /^Only you can see this preview/)
  press(wear)
  assert.deepEqual(seen.splice(0), ['preview false'])
  assert.match(copy.textContent, /^Show this badge/)
  assert.equal(out.length, asked, 'nothing about a preview leaves the game')

  press(wear)
  api.status()
  assert.deepEqual(seen.splice(0), ['preview true', 'preview false'])
  answer()
  press(wear)
  press(buy)
  answer({ok: false})
  assert.match(copy.textContent, /Try again/)
  assert.equal(wear['aria-pressed'], true)
  press(buy)
  seen.length = 0
  answer({owned: true})
  assert.deepEqual(seen.splice(0), ['owned true', 'preview false'], 'the real badge takes over without a gap')
  assert.equal(wear.hidden && buy.hidden, true)
  assert.match(copy.textContent, /^Badge active/)

  answer()
  assert.deepEqual(seen, [])
  api.status()
  answer()
  api.status()
  press(wear)
  answer({ok: false})
  assert.equal(seen.at(-1), 'preview false', 'no offer, no preview')
  assert.equal(panel.hidden, true)
})

const death = {screen: 'play', over: 0.1, reason: 'swat'} as const
test('guests see the save prompt once, between lives, with no change to the game', () => {
  const {api, reply, win, out, prompt} = page()
  assert.equal(out[0].action, 'status')
  api.update({screen: 'menu'})
  reply({owa: 'save-spider', eligible: false})
  api.update(death)
  assert.equal(prompt.hidden, true)
  reply({owa: 'save-spider', eligible: true})
  for (const state of [{screen: 'play'}, {screen: 'pause'}, {...death, reason: 'time'}] as const) {
    api.update(state)
    assert.equal(prompt.hidden, true)
  }
  win.document.hidden = true
  api.update(death)
  assert.equal(prompt.hidden, true)
  win.document.hidden = false
  api.update(Object.freeze(death))
  api.update(death)
  assert.equal(prompt.hidden, false)
  assert.deepEqual(out[1], {owa: 'save-spider', action: 'shown', reason: 'death'})
  api.update({screen: 'over'})
  assert.equal(prompt.hidden, false)
  api.update({screen: 'spider'})
  assert.equal(prompt.hidden, false)
  api.update({screen: 'play', over: 0})
  assert.equal(prompt.hidden, true)
  api.update(death)
  api.update({screen: 'menu'})
  assert.equal(prompt.hidden, true)
  assert.equal(out.length, 2)
  api.dispose()
})

test('save and dismiss are explicit and only available while the guest prompt is visible', () => {
  for (const action of ['save', 'skip', 'shortcut']) {
    const {api, reply, out, win, save, skip, prompt} = page()
    reply({owa: 'save-spider', eligible: true})
    const press = () => win.dispatchEvent(Object.assign(new Event('keydown'), {code: 'KeyG'}))
    press()
    api.update({screen: 'play'})
    api.update(action === 'shortcut' ? {...death, reason: 'fight'} : {screen: 'menu'})
    assert.equal(out[1].reason, action === 'shortcut' ? 'death' : 'exit')
    if (action === 'shortcut') press()
    else (action === 'save' ? save : skip).dispatchEvent(new Event('click'))
    assert.equal(prompt.hidden, true)
    press()
    assert.equal(out.filter(m => m.action === 'signup').length, action === 'skip' ? 0 : 1)
    api.dispose()
  }
})

test('only relay fields can put a supporter badge over a name', () => {
  const parse = (m: RelayLine) => read(JSON.stringify(m))
  const players = [
    {id: 'a', supporter: true},
    {id: 'b', profile: {supporter: true}},
    {id: 'c', supporter: 'true'},
  ]
  assert.deepEqual(
    (parse({t: 'welcome', id: '1', players}) as Welcome).players.map(p => p.supporter),
    [true, false, false],
  )
  assert.equal((parse({t: 'join', player: players[0]}) as Joined).player.supporter, true)
  assert.equal(parse({t: 'event', from: '1', e: {t: 'cosmetics', supporter: true}})!.t, 'event')
  for (const supporter of [1, 'true', null]) assert.equal(parse({t: 'cosmetics', id: 'a', supporter}), null)
  for (const supporter of [true, false])
    assert.deepEqual(parse({t: 'cosmetics', id: 'a', supporter}), {t: 'cosmetics', id: 10, supporter})
})

test('only supporters on capable relays renew with a fresh signed ticket', async t => {
  t.mock.timers.enable({apis: ['setTimeout']})
  for (const state of [{supporter: true}, {cosmetics: true}, {supporter: true, cosmetics: true}]) {
    let count = 0
    const sent: ClientMessage[] = [],
      socket: Line = {readyState: 1, send: text => sent.push(JSON.parse(text) as ClientMessage), close() {}}
    const wire = createWire({
      world: 'x',
      session: async () => ({server: 'wss://local', ticket: 'pass' + ++count}),
      open: () => socket,
      on: {status() {}, message() {}},
    })
    await wire.connect()
    socket.onmessage!({data: JSON.stringify({t: 'welcome', id: '1', ...state})})
    t.mock.timers.tick(180000)
    await Promise.resolve()
    await Promise.resolve()
    assert.deepEqual(sent, state.supporter && state.cosmetics ? [{t: 'cosmetics', ticket: 'pass2'}] : [])
    wire.close()
    t.mock.timers.tick(180000)
    assert.equal(count, sent.length + 1)
  }
})

test('a changed profile status requests a signed ticket without advertising a client claim', async () => {
  const sent: ClientMessage[] = [],
    socket: Line = {readyState: 1, send: text => sent.push(JSON.parse(text) as ClientMessage), close() {}}
  let n = 0
  const wire = createWire({
    world: 'x',
    session: async () => ({server: 'wss://local', ticket: 'pass' + ++n}),
    open: () => socket,
    on: {status() {}, message() {}},
  })
  await wire.connect()
  socket.onmessage!({data: JSON.stringify({t: 'welcome', id: '1', cosmetics: true})})
  for (const value of [true, true, false]) {
    wire.refreshSupporter(value)
    await Promise.resolve()
    await Promise.resolve()
  }
  wire.close()
  assert.deepEqual(sent, [
    {t: 'cosmetics', ticket: 'pass2'},
    {t: 'cosmetics', ticket: 'pass3'},
  ])
})

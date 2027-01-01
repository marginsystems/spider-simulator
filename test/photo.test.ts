import test from 'node:test'
import assert from 'node:assert/strict'
import {createKeeper, wording} from '../src/photo.ts'
import type {Answer, Download, KeeperWindow, Request} from '../src/photo.ts'

interface PageOptions {
  touch?: boolean
  agent?: string
  canShare?: boolean
  share?: () => Promise<void>
}
type Page = EventTarget & {-readonly [Key in keyof KeeperWindow]: KeeperWindow[Key]}

test('the print carries a name people chose, and never the number of an account', () => {
  assert.deepEqual(wording({name: 'Pip', title: 'Pouncer', coat: 'Moonveil', level: 7, stars: 2, supporter: true}), {
    name: 'Pip',
    title: 'Pouncer',
    line: 'Moonveil  ·  Level 7 ★2',
    supporter: true,
  })
  assert.deepEqual(wording({name: 'p-e17707d7851e', coat: 'Original coat', level: 1}), {
    name: 'My spider',
    title: '',
    line: 'Original coat  ·  Level 1',
    supporter: false,
  })
  assert.equal(wording({name: '', coat: 'Original coat', level: 1}).name, 'My spider')
  assert.equal(wording({name: 'Guest-7C88', coat: 'Original coat', level: 1}).name, 'My spider')
  assert.equal(wording({name: 'Guest-star', coat: 'Original coat', level: 1}).name, 'Guest-star')
  assert.equal(wording({name: 'p-nut', coat: 'Original coat', level: 1}).name, 'p-nut')
})

function page({touch = false, agent = 'Chrome', canShare = true, share = async () => {}}: PageOptions = {}) {
  const win = new EventTarget() as Page,
    out: Request[] = [],
    saved: [href: string, name: string][] = []
  win.location = {origin: 'https://play.openwebarcade.com'}
  win.parent = {postMessage: (data: Request) => out.push(data)}
  win.crypto = crypto
  win.File = File
  win.matchMedia = () => ({matches: touch})
  win.navigator = {userAgent: agent, canShare: () => canShare, share}
  win.URL = {createObjectURL: (f: Blob) => 'blob:' + f.type, revokeObjectURL() {}}
  win.document = {
    createElement: () =>
      ({
        click(this: Download) {
          saved.push([this.href, this.download])
        },
      }) as Download,
  }
  const reply = (data: Answer, origin = 'https://openwebarcade.com', source: object = win.parent) =>
    win.dispatchEvent(Object.assign(new Event('message'), {data, source, origin}))
  return {win, out, saved, reply}
}
const jpeg = new Blob([new Uint8Array([255, 216, 255, 1])], {type: 'image/jpeg'}),
  soon = () => new Promise(r => setTimeout(r, 5))

test('on the arcade the page around the game saves it, and only that page may answer', async t => {
  const {win, out, saved, reply} = page(),
    keeper = createKeeper(win, true)
  t.after(keeper.dispose)
  assert.deepEqual(keeper.ways, {save: false, share: false})
  const looked = keeper.look(),
    ask = out.at(-1)!
  assert.deepEqual([ask.owa, ask.action], ['picture', 'status'])
  reply({...ask, save: true, share: true}, 'https://invalid.example')
  reply({...ask, save: true, share: true}, 'https://openwebarcade.com', {})
  reply({...ask, id: 'other', save: true, share: true})
  reply({...ask, save: true, share: false}, 'https://spider-simulator.openwebarcade.com')
  assert.deepEqual(await looked, {save: true, share: false})
  for (const result of ['done', 'cancelled', 'failed'] as const) {
    const kept = keeper.keep('save', jpeg)
    await soon()
    const sent = out.at(-1)!
    assert.equal(sent.action, 'save')
    assert.deepEqual([...new Uint8Array(sent.data!)], [255, 216, 255, 1])
    reply({owa: 'picture', id: sent.id, result})
    assert.equal(await kept, result)
  }
  assert.deepEqual(saved, [], 'the frame itself may not download')
})

test('a page that never answers offers no buttons, and nothing is left waiting', async () => {
  const {win} = page(),
    keeper = createKeeper(win, true),
    looked = keeper.look()
  keeper.dispose()
  assert.deepEqual(await looked, {save: false, share: false})
})

test('anywhere else the game does it itself: a download on a computer, the share sheet on an iPhone, both on Android', async () => {
  const computer = page(),
    a = createKeeper(computer.win, false)
  assert.deepEqual(await a.look(), {save: true, share: false})
  assert.equal(await a.keep('save', jpeg), 'done')
  assert.deepEqual(computer.saved, [['blob:image/jpeg', 'my-spider.jpg']])
  assert.deepEqual(computer.out, [])
  assert.deepEqual(await createKeeper(page({touch: true}).win, false).look(), {save: true, share: true})
  assert.deepEqual(await createKeeper(page({touch: true, agent: 'iPhone'}).win, false).look(), {
    save: false,
    share: true,
  })
  assert.deepEqual(
    await createKeeper(page({touch: true, agent: 'iPhone', canShare: false}).win, false).look(),
    {save: true, share: false},
    'without a share sheet a download is better than nothing',
  )
  const away = Object.assign(Error('no'), {name: 'AbortError'})
  for (const [error, result] of [
    [null, 'done'],
    [away, 'cancelled'],
    [Error('no'), 'failed'],
  ]) {
    assert.equal(
      await createKeeper(
        page({
          touch: true,
          share: async () => {
            if (error) throw error
          },
        }).win,
        false,
      ).keep('share', jpeg),
      result,
    )
  }
})

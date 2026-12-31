// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'

let changes = 0,
  calm = false
class Element {
  constructor() {
    this.kids = []
    this.style = {}
    this.names = ''
    this.unseen = false
    this.said = {}
    this.played = []
  }
  get children() {
    return this.kids
  }
  get className() {
    return this.names
  }
  set className(v) {
    changes++
    this.names = v
  }
  get hidden() {
    return this.unseen
  }
  set hidden(v) {
    changes++
    this.unseen = v
  }
  get textContent() {
    return this.text
  }
  set textContent(v) {
    changes++
    this.text = String(v)
  }
  get classList() {
    const has = n => this.names.split(' ').includes(n)
    return {
      contains: has,
      toggle: (n, on) => {
        changes++
        if (on !== has(n))
          this.names = (on ? [...this.names.split(' '), n] : this.names.split(' ').filter(k => k !== n))
            .join(' ')
            .trim()
      },
    }
  }
  append(...e) {
    changes++
    for (const k of e) {
      k.parent = this
      this.kids.push(k)
    }
  }
  prepend(e) {
    changes++
    e.parent = this
    this.kids.unshift(e)
  }
  replaceChildren(...e) {
    this.kids = []
    this.append(...e)
  }
  remove() {
    changes++
    this.parent.kids = this.parent.kids.filter(k => k !== this)
  }
  setAttribute(k, v) {
    changes++
    this.said[k] = v
  }
  animate(frames, how) {
    const a = {
      frames,
      how,
      cancel() {
        a.cancelled = true
      },
    }
    this.played.push(a)
    return a
  }
}
const page = Object.fromEntries(
  ['#nerve', '#hpBar', '#hpValue', '#kd', '#winStreak', '#streakCount', '#struck'].map(id => [id, new Element()]),
)
globalThis.document = {querySelector: s => page[s], createElement: () => new Element()}
globalThis.matchMedia = () => ({matches: calm})
const {createNerve, struckFrom, dressTag} = await import('../src/hud.ts')
const quiet = act => {
    const was = changes
    act()
    assert.equal(changes, was, 'the page was changed for nothing')
  },
  full = box => box.children.filter(e => !e.className.includes('lost')).length

test('health, room stats and shield change independently and only when needed', () => {
  const nerve = createNerve(),
    el = page['#nerve'],
    bar = page['#hpBar']
  const me = {left: 3, most: 3, safe: true, wins: 1, deaths: 0, streak: 1, shield: false}
  nerve(me)
  assert.deepEqual(
    [el.hidden, bar.children.length, full(bar), el.classList.contains('safe'), page['#hpValue'].textContent],
    [false, 3, 3, true, '3/3'],
  )
  assert.ok(bar.children.every(e => !e.className))
  assert.ok(page['#winStreak'].hidden)
  quiet(() => nerve({...me}))
  me.left = 2
  me.safe = false
  nerve(me)
  assert.deepEqual([full(bar), el.classList.contains('safe'), bar.children[2].className], [2, false, 'lost now'])
  assert.match(el.said['aria-label'], /2 of 3 HP/)
  me.wins++
  me.streak++
  nerve(me)
  assert.deepEqual(
    [page['#kd'].textContent, page['#winStreak'].hidden, page['#streakCount'].textContent],
    ['2/0', false, '2'],
  )
  me.shield = true
  nerve(me)
  assert.ok(el.classList.contains('armed'))
  quiet(() => nerve(me))
  me.left = 3
  nerve(me)
  assert.deepEqual([full(bar), bar.children[2].className, bar.children[0].className], [3, 'back', ''])
  me.left = -1
  me.streak = 0
  me.deaths++
  nerve(me)
  assert.deepEqual(
    [full(bar), page['#hpValue'].textContent, page['#kd'].textContent, page['#winStreak'].hidden],
    [0, '0/3', '2/1', true],
  )
  me.most = 0
  nerve(me)
  assert.deepEqual([el.hidden, el.classList.contains('peace'), el.said['aria-label']], [false, true, 'Shield ready.'])
  me.shield = false
  nerve(me)
  assert.ok(el.hidden, 'combat stats in peaceful mode')
  quiet(() => nerve(null))
  nerve({...me, most: 3, left: 3})
  nerve(null)
  assert.ok(el.hidden, 'combat stats in the timed hunt')
})
test('the glow is on the side the blow came from', () => {
  const el = page['#struck'],
    where = a => {
      struckFrom(a)
      return el.style.background
        .match(/at (\S+)% (\S+)%/)
        .slice(1)
        .map(Number)
    }
  assert.deepEqual(where(0), [50, 0])
  assert.deepEqual(where(Math.PI / 2), [100, 50])
  assert.deepEqual(where(-Math.PI / 2), [0, 50])
  assert.deepEqual(where(Math.PI), [50, 100])
  assert.equal(el.played.filter(a => !a.cancelled).length, 1, 'glows pile up')
  assert.ok(el.played.at(-1).how.duration <= 600)
  calm = true
  struckFrom(1)
  calm = false
  assert.ok(
    el.played.at(-1).frames.every(f => f.opacity < 0.5),
    'a flash for someone who asked for calm',
  )
})
test('a tag wears pips when hurt, a crown in the lead, and is not touched otherwise', () => {
  const tag = new Element(),
    kinds = () => tag.children.map(e => e.className)
  tag.className = 'tag recorded'
  tag.append(new Element())
  const put = (left, safe, leader) => dressTag(tag, {left, most: 3, safe, leader})
  quiet(() => put(3, false, false))
  put(2, false, true)
  assert.deepEqual(kinds(), ['crown', '', 'pips'])
  assert.equal(full(tag.children[2]), 2)
  quiet(() => {
    for (let i = 0; i < 60; i++) put(2, false, true)
  })
  put(1, true, true)
  assert.equal(full(tag.children[2]), 1)
  assert.equal(tag.className, 'tag recorded safe')
  put(3, false, false)
  assert.deepEqual(kinds(), [''])
  assert.equal(tag.className, 'tag recorded')
  quiet(() => dressTag(tag, {left: 0, most: 0}))
  put(0, false, false)
  assert.equal(full(tag.children[1]), 0)
})

// The pips beside the score and over the others say how many hits are left, and the page is left alone while nothing changes.
import test from 'node:test'
import assert from 'node:assert/strict'

// Just enough of a page. It counts every change that is made to it.
let changes = 0, calm = false
class Element {
  constructor() { this.kids = []; this.style = {}; this.names = ''; this.unseen = false; this.said = {}; this.played = [] }
  get children() { return this.kids }
  get className() { return this.names } set className(v) { changes++; this.names = v }
  get hidden() { return this.unseen } set hidden(v) { changes++; this.unseen = v }
  get classList() { const has = n => this.names.split(' ').includes(n); return {contains: has, toggle: (n, on) => { changes++; if (on !== has(n)) this.names = (on ? [...this.names.split(' '), n] : this.names.split(' ').filter(k => k !== n)).join(' ').trim() }} }
  append(...e) { changes++; for (const k of e) { k.parent = this; this.kids.push(k) } } prepend(e) { changes++; e.parent = this; this.kids.unshift(e) }
  replaceChildren(...e) { this.kids = []; this.append(...e) } remove() { changes++; this.parent.kids = this.parent.kids.filter(k => k !== this) }
  setAttribute(k, v) { changes++; this.said[k] = v }
  animate(frames, how) { const a = {frames, how, cancel() { a.cancelled = true }}; this.played.push(a); return a }
}
const page = {'#nerve': new Element(), '#struck': new Element()}
globalThis.document = {querySelector: s => page[s], createElement: () => new Element()}; globalThis.matchMedia = () => ({matches: calm})
const {createNerve, struckFrom, dressTag} = await import('../src/hud.js')
const quiet = act => { const was = changes; act(); assert.equal(changes, was, 'the page was changed for nothing') }, full = box => box.children.filter(e => !e.className.includes('lost')).length

test('the pips follow the hits, and only a change is shown moving', () => {
  const nerve = createNerve(), el = page['#nerve']; nerve(3, 3, true); assert.deepEqual([el.hidden, el.children.length, full(el), el.classList.contains('hurt'), el.classList.contains('safe')], [false, 3, 3, false, true]); quiet(() => nerve(3, 3, true))
  assert.ok(el.children.every(e => !e.className), 'they move although nothing happened')
  nerve(2, 3, false); assert.deepEqual([full(el), el.classList.contains('hurt'), el.classList.contains('safe'), el.children[2].className, el.said['aria-label']], [2, true, false, 'lost now', '2 of 3 hits left']); quiet(() => nerve(2, 3, false))
  nerve(3, 3, false); assert.deepEqual([full(el), el.classList.contains('hurt'), el.children[2].className, el.children[0].className], [3, false, 'back', ''])
  nerve(-1, 3, false); assert.equal(full(el), 0); nerve(0, 0, false); assert.ok(el.hidden, 'pips in the timed hunt'); quiet(() => nerve(0, 0, false))
})
test('the glow is on the side the blow came from', () => {
  const el = page['#struck'], where = a => { struckFrom(a); return el.style.background.match(/at (\S+)% (\S+)%/).slice(1).map(Number) }
  assert.deepEqual(where(0), [50, 0]); assert.deepEqual(where(Math.PI / 2), [100, 50]); assert.deepEqual(where(-Math.PI / 2), [0, 50]); assert.deepEqual(where(Math.PI), [50, 100])
  assert.equal(el.played.filter(a => !a.cancelled).length, 1, 'glows pile up'); assert.ok(el.played.at(-1).how.duration <= 600); calm = true; struckFrom(1); calm = false; assert.ok(el.played.at(-1).frames.every(f => f.opacity < .5), 'a flash for someone who asked for calm')
})
test('a tag wears pips when hurt, a crown in the lead, and is not touched otherwise', () => {
  const tag = new Element(), kinds = () => tag.children.map(e => e.className); tag.className = 'tag recorded'; tag.append(new Element())
  const put = (left, safe, leader) => dressTag(tag, {left, most: 3, safe, leader}); quiet(() => put(3, false, false))
  put(2, false, true); assert.deepEqual(kinds(), ['crown', '', 'pips']); assert.equal(full(tag.children[2]), 2); quiet(() => { for (let i = 0; i < 60; i++) put(2, false, true) })
  put(1, true, true); assert.equal(full(tag.children[2]), 1); assert.equal(tag.className, 'tag recorded safe'); put(3, false, false); assert.deepEqual(kinds(), ['']); assert.equal(tag.className, 'tag recorded')
  quiet(() => dressTag(tag, {left: 0, most: 0})); put(0, false, false); assert.equal(full(tag.children[1]), 0)
})

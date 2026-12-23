// The other spiders share one coat: the hairs are the same, the colour is each one's own.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createRival} from '../src/net/rivals.js'

const coats = s => { const all = []; s.spider.root.traverse(o => { if (o.geometry?.isInstancedBufferGeometry) all.push(o.geometry) }); return all }
const tints = s => coats(s).map(g => [...g.attributes.tint.array.slice(0, 30)]), rival = more => createRival({scene: new T.Group(), bvh: null, ...more})

test('the hairs are grown once, and everyone has a colour of their own', () => {
  const a = rival({id: 1, colour: 1}), [one, two] = [coats(a), coats(rival({id: 2, colour: 2}))]; assert.equal(one.length, two.length); assert.ok(one.length > 20)
  one.forEach((g, i) => { for (const k in g.attributes) assert.equal(g.attributes[k] === two[i].attributes[k], k !== 'tint', k); assert.equal(g.instanceCount, two[i].instanceCount) })
})
test('a new colour is painted on the natural one, and nobody else changes', () => {
  const a = rival({id: 3, colour: 1}), b = rival({id: 4, colour: 1}), was = tints(a); assert.deepEqual(tints(b), was, 'the same colour looks the same, whoever came first')
  b.paint(5); assert.deepEqual(tints(a), was); assert.notDeepEqual(tints(b), was); b.paint(1); assert.deepEqual(tints(b), was)
})
test('one that is drawn from afar does not thin out the coat of the next', () => {
  const a = rival({id: 5}), full = coats(a).map(g => g.instanceCount); coats(a).forEach(g => { g.instanceCount = 1 }); assert.deepEqual(coats(rival({id: 6})).map(g => g.instanceCount), full)
})
test('phones have a thinner coat, shared among themselves', () => {
  const a = coats(rival({id: 7})), [b, c] = [coats(rival({id: 8, thrift: true})), coats(rival({id: 9, thrift: true}))], sum = l => l.reduce((n, g) => n + g.instanceCount, 0)
  assert.ok(sum(b) < sum(a) * .7); assert.equal(b[0].attributes.root, c[0].attributes.root); assert.notEqual(a[0].attributes.root, b[0].attributes.root)
})

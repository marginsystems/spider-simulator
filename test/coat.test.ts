import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createRival} from '../src/net/rivals.ts'
import {createSpider} from '../src/spider.ts'
import {COATS, createWardrobe} from '../src/coats.ts'
import type {FurGeometry} from '../src/hair.ts'
import type {Spider} from '../src/spider.ts'

type Dressed = {hairs?: FurGeometry[]; spider: Pick<Spider, 'root'>}

const coats = (s: Dressed) => {
  if (s.hairs) return s.hairs
  const all: FurGeometry[] = []
  s.spider.root.traverse((o: T.Object3D & {geometry?: FurGeometry}) => {
    if (o.geometry?.isInstancedBufferGeometry) all.push(o.geometry)
  })
  return all
}
const tints = (s: Dressed) => coats(s).map(g => [...g.attributes.tint.array.slice(0, 30)]),
  rival = (more: {id: number; colour?: number; thrift?: boolean}) =>
    createRival({scene: new T.Group(), bvh: null, ...more})

test('the hairs are grown once, and everyone has a colour of their own', () => {
  const a = rival({id: 1, colour: 1}),
    [one, two] = [coats(a), coats(rival({id: 2, colour: 2}))]
  assert.equal(one.length, two.length)
  assert.ok(one.length > 20)
  one.forEach((g, i) => {
    for (const k in g.attributes) assert.equal(g.attributes[k] === two[i].attributes[k], k !== 'tint', k)
    assert.equal(g.instanceCount, two[i].instanceCount)
  })
})
test('a new colour is painted on the natural one, and nobody else changes', () => {
  const a = rival({id: 3, colour: 1}),
    b = rival({id: 4, colour: 1}),
    was = tints(a)
  assert.deepEqual(tints(b), was, 'the same colour looks the same, whoever came first')
  b.paint(5)
  assert.deepEqual(tints(a), was)
  assert.notDeepEqual(tints(b), was)
  b.paint(1)
  assert.deepEqual(tints(b), was)
})
test('one that is drawn from afar does not thin out the coat of the next', () => {
  const a = rival({id: 5}),
    full = coats(a).map(g => g.instanceCount)
  coats(a).forEach(g => {
    g.instanceCount = 1
  })
  assert.deepEqual(
    coats(rival({id: 6})).map(g => g.instanceCount),
    full,
  )
})
test('phones have a thinner coat, shared among themselves', () => {
  const a = coats(rival({id: 7})),
    [b, c] = [coats(rival({id: 8, thrift: true})), coats(rival({id: 9, thrift: true}))],
    sum = (l: FurGeometry[]) => l.reduce((n, g) => n + g.instanceCount, 0)
  assert.ok(sum(b) < sum(a) * 0.7)
  assert.equal(b[0].attributes.root, c[0].attributes.root)
  assert.notEqual(a[0].attributes.root, b[0].attributes.root)
})
test('every coat dyes every hair but those of the jaws, and no two look alike', () => {
  const a = rival({id: 10}),
    means = COATS.map((_, i) => {
      a.paint(i + 1)
      const sum: Record<string, number[]> = {}
      for (const g of coats(a)) {
        const {part} = g.userData,
          t = g.attributes.tint.array,
          k = part!.is + (part!.row ?? '') + (part!.bone ?? '')
        assert.ok(
          t.every(v => v >= 0 && v < 1.6),
          COATS[i].id + ' ' + k,
        )
        sum[k] = [0, 1, 2].map(c => {
          let n = 0
          for (let j = c; j < t.length; j += 3) n += t[j]
          return (n * 3) / t.length
        })
      }
      return sum
    })
  for (let i = 0; i < COATS.length; i++)
    for (let j = 0; j < i; j++) {
      const far = ['head', 'tail'].reduce((n, k) => n + Math.hypot(...means[i][k].map((v, c) => v - means[j][k][c])), 0)
      assert.ok(far > 0.06, COATS[i].id + ' and ' + COATS[j].id + ' differ by ' + far.toFixed(3))
    }
  assert.equal(new Set(COATS.map(c => c.ring)).size, COATS.length)
})
test('the notebook spider changes its coat without a jump, and gets its own back', () => {
  const s = createSpider({density: 0.05}),
    w = createWardrobe(s),
    all = coats({spider: s}),
    read = () => all.map(g => g.attributes.tint.array.slice()),
    own = read(),
    skin = s.hide.color.getHex()
  let last = own,
    most = 0
  w.wear(2)
  for (let i = 0; i < 60; i++) {
    w.update(1 / 60)
    const now = read()
    now.forEach((t, k) =>
      t.forEach((v, n) => {
        most = Math.max(most, Math.abs(v - last[k][n]))
      }),
    )
    last = now
  }
  assert.ok(most < 0.16, 'a hair jumps by ' + most)
  assert.ok(last.some((t, k) => t.some((v, n) => Math.abs(v - own[k][n]) > 0.3)))
  assert.notEqual(s.hide.color.getHex(), skin)
  w.wear(7)
  for (let i = 0; i < 10; i++) w.update(1 / 60)
  w.wear(0)
  for (let i = 0; i < 60; i++) w.update(1 / 60)
  assert.deepEqual(read(), own)
  assert.equal(s.hide.color.getHex(), skin)
})

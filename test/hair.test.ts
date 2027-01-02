import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSpider, RIDE} from '../src/spider.ts'
import {alike} from '../src/hair.ts'
import type {FurGeometry} from '../src/hair.ts'

type Coat = T.Mesh<FurGeometry>
const coats = (root: T.Object3D) => {
  const all: Coat[] = []
  root.traverse(o => {
    if ((o as Partial<Coat>).geometry?.isInstancedBufferGeometry) all.push(o as Coat)
  })
  return all
}

test('every hair lies inside the ball that decides whether its coat is drawn', () => {
  const shelf: T.BufferGeometry[] = [],
    make = () => alike(shelf, () => createSpider({density: 0.05})),
    first = make(),
    second = make(),
    p = new T.Vector3(),
    flat = (at: T.Vector3, out: T.Vector3) => out.copy(at).setY(0)
  first.root.position.y = RIDE * 0.001
  first.plant(flat)
  for (const squash of [0, 1]) {
    for (let i = 0; i < 30; i++)
      first.update(1 / 30, {grounded: true, velocity: new T.Vector3(), surface: flat, squash})
    for (const spider of [first, second]) {
      const all = coats(spider.root)
      assert.ok(all.length > 30)
      for (const {geometry, frustumCulled} of all) {
        assert.ok(frustumCulled)
        const {root, shape} = geometry.attributes,
          ball = geometry.boundingSphere!
        for (let i = 0; i < root.count; i++)
          assert.ok(p.fromBufferAttribute(root, i).distanceTo(ball.center) + shape.getX(i) < ball.radius)
      }
    }
  }
})

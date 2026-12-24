// REMIX.md is written for people and agents who have never seen this code, so everything it names has to be there.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, readFileSync} from 'node:fs'
import {REMIX} from '../src/remix.config.js'
import {COUNT} from '../src/net/table.js'

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), guide = read('REMIX.md'), there = f => existsSync(new URL('../' + f, import.meta.url))
const MADE = ['src/cat.js'] // by whoever follows the example
const values = Object.entries(REMIX).flatMap(([k, v]) => typeof v === 'object' ? Object.keys(v).map(n => k + '.' + n) : k)

test('every file the guide names exists', () => {
  const named = [...new Set([...guide.matchAll(/`((?:src|public|test|tools)\/[\w./-]*|index\.html|LICENSE)`/g)].map(m => m[1]))]
  assert.ok(named.length > 25, 'only ' + named.length); assert.deepEqual(named.filter(f => !there(f) && !MADE.includes(f)), [])
})
test('every value the guide names is in the config, and none is left out', () => {
  const named = [...guide.matchAll(/`((?:texts|round|spider|flies|swatter|light|sound)\.(?!js)\w+|openKitchen)/g)].map(m => m[1])
  assert.deepEqual([...new Set(named)].sort(), [...values].sort()); assert.ok(values.length >= 15 && values.length <= 60, values.length + ' values')
})
test('the lines the guide changes are still in the code, or the ones it puts there', () => {
  const steps = [...guide.matchAll(/```diff\n([^]*?)\n```/g)].map(m => m[1].split('\n')), code = ['flies', 'swatter', 'world'].map(n => read(`src/${n}.js`).split('\n')); assert.equal(steps.length, code.length)
  steps.forEach((lines, i) => { const all = sign => lines.filter(l => sign.includes(l[0])).every(l => code[i].includes(l.slice(1))); assert.ok(all('- ') || all('+ '), 'no longer there:\n' + lines.join('\n')) })
  assert.ok(read('src/audio.js').includes('snap: k => {'))
})
test('with the shared kitchen on there are as many flies as it counts on', () => { if (REMIX.openKitchen) assert.equal(REMIX.flies.count, COUNT) })

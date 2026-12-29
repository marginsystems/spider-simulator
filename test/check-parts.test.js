import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const names = text => text.split(',').map(name => name.trim())

test('GitHub runs every part of the game check before it packages the build', async () => {
  const [check, build] = await Promise.all(['../tools/check.mjs', '../.github/workflows/build.yml'].map(file => readFile(new URL(file, import.meta.url), 'utf8')))
  assert.deepEqual(names(build.match(/part: \[(.+)\]/)[1]), names(check.match(/const parts = \{(.+?)\}/)[1]))
  assert.match(build, /\n  build:\n    needs: \[test, rooms, check\]/)
})

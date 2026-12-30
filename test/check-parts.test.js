import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const names = text => text.split(',').map(name => name.trim())

test('GitHub runs every part of the game check, and "tests" waits for every job', async () => {
  const [check, build] = await Promise.all(['../tools/check.mjs', '../.github/workflows/build.yml'].map(file => readFile(new URL(file, import.meta.url), 'utf8')))
  assert.deepEqual(names(build.match(/part: \[(.+)\]/)[1]), names(check.match(/const parts = \{(.+?)\}/)[1]))
  // main asks for "tests" alone, so a job it does not wait for could fail unseen. A release is made after that.
  const jobs = [...build.slice(build.indexOf('\njobs:')).matchAll(/^  (\w+):$/gm)].map(m => m[1]).filter(name => !['tests', 'release'].includes(name))
  const [, needs, wanted] = build.match(/\n  tests:\n    if: always\(\).*\n    needs: \[(.+)\][^]+?= "([a-z ]+)"/)
  assert.deepEqual(names(needs), jobs)
  assert.equal(wanted, jobs.map(() => 'success').join(' '))
})

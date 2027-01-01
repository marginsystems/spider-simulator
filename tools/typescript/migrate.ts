import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {convert, isScript, newName, renameWithin} from './convert.ts'

const NOCHECK = '// @ts-nocheck\n'

const git = (...args: string[]): string => execFileSync('git', args, {encoding: 'utf8', maxBuffer: 1 << 28})
const files = git('ls-files').split('\n').filter(Boolean)
const rename = renameWithin(files)
const todo = files.filter(file => isScript(file) || file.endsWith('.css'))

for (const file of todo) {
  const text = await convert(file, readFileSync(file, 'utf8'), rename)
  const to = newName(file)
  if (to !== file) git('mv', file, to)
  writeFileSync(to, isScript(file) ? NOCHECK + text : text)
}
console.log(`${todo.length} files converted`)

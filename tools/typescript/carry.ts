import {execFileSync, spawnSync} from 'node:child_process'
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'
import {convert, isScript, newName, renameWithin} from './convert.ts'

const FIRST_LINE = '// @ts-nocheck\n'

const git = (...args: string[]): Buffer => execFileSync('git', args, {maxBuffer: 1 << 28})
const lines = (...args: string[]): string[] =>
  git(...args)
    .toString()
    .split('\n')
    .filter(Boolean)
const show = (commit: string, file: string): Buffer | null => {
  const found = spawnSync('git', ['show', `${commit}:${file}`], {maxBuffer: 1 << 28})
  return found.status === 0 ? found.stdout : null
}

const [branch, base] = process.argv.slice(2)
if (!branch || !base)
  throw new Error('Usage: node tools/typescript/carry.ts <branch> <last JavaScript commit it contains>')

const rename = renameWithin([base, branch].flatMap(commit => lines('ls-tree', '-r', '--name-only', commit)))
const folder = mkdtempSync(join(tmpdir(), 'carry-'))
const clashes: string[] = []

async function text(commit: string, file: string): Promise<string | null> {
  const bytes = show(commit, file)
  return bytes && convert(file, bytes.toString('utf8'), rename)
}

function merge(target: string, before: string, after: string): string {
  const [ours, old, theirs] = ['ours', 'old', 'theirs'].map(name => join(folder, name))
  writeFileSync(ours, readFileSync(target, 'utf8').replace(FIRST_LINE, ''))
  writeFileSync(old, before)
  writeFileSync(theirs, after)
  const result = spawnSync('git', ['merge-file', '-p', '-L', 'main', '-L', 'before', '-L', branch, ours, old, theirs])
  if (result.status !== 0) clashes.push(target)
  const head = readFileSync(target, 'utf8').startsWith(FIRST_LINE) ? FIRST_LINE : ''
  return head + result.stdout.toString('utf8')
}

for (const file of lines('diff', '--name-only', '--no-renames', base, branch)) {
  const target = newName(file)
  const mergeable = isScript(file) || /\.(?:css|md|html|yml|json|py|sh|txt)$/.test(file)
  const after = show(branch, file)
  if (!after) {
    if (existsSync(target)) rmSync(target)
    continue
  }
  mkdirSync(dirname(target), {recursive: true})
  if (!mergeable) {
    writeFileSync(target, after)
    continue
  }
  const [was, is] = await Promise.all([text(base, file), text(branch, file)])
  if (existsSync(target)) writeFileSync(target, merge(target, was ?? '', is ?? ''))
  else writeFileSync(target, (isScript(file) ? FIRST_LINE : '') + (is ?? ''))
}
rmSync(folder, {recursive: true})
console.log(clashes.length ? `Conflicts to resolve by hand:\n${clashes.join('\n')}` : 'Carried over without a conflict')

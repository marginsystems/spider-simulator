import {readdirSync, readFileSync} from 'node:fs'
import {join, relative} from 'node:path'

const HASH = /-[\w-]{8}(?=\.(?:js|css|woff2?)\b)/g
const TEXT = /\.(?:js|css|html)$/

function load(folder: string): Map<string, Buffer> {
  const files = readdirSync(folder, {recursive: true, withFileTypes: true}).filter(entry => entry.isFile())
  return new Map(
    files.map(entry => {
      const path = join(entry.parentPath, entry.name)
      const bytes = readFileSync(path)
      const content = TEXT.test(path) ? Buffer.from(bytes.toString('utf8').replace(HASH, '-HASH')) : bytes
      return [relative(folder, path).replace(HASH, '-HASH'), content]
    }),
  )
}

const [before, after] = process.argv.slice(2)
if (!before || !after) throw new Error('Usage: node tools/typescript/compare.ts <dist before> <dist after>')
const old = load(before)
const now = load(after)
const apart = [...new Set([...old.keys(), ...now.keys()])].filter(name => {
  const a = old.get(name)
  const b = now.get(name)
  return !a || !b || !a.equals(b)
})
for (const name of apart) console.error('differs', name, old.get(name)?.length, now.get(name)?.length)
console.log(`${old.size} files before, ${now.size} after, ${apart.length ? `${apart.length} differ` : 'all identical'}`)
if (apart.length) process.exitCode = 1

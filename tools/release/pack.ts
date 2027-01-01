import {copyFileSync, cpSync, readFileSync, writeFileSync} from 'node:fs'
import {basename, join} from 'node:path'
import {transformWithEsbuild} from 'vite'

const from = 'tools/release'
const to = process.argv[2] ?? 'dist'

for (const name of ['play', 'relay']) {
  const file = join(from, name + '.ts')
  const {code} = await transformWithEsbuild(readFileSync(file, 'utf8'), file, {target: 'node18', sourcemap: false})
  writeFileSync(join(to, name + '.mjs'), code.replace(/(["'])\.\/relay\.ts\1/, '$1./relay.mjs$1'))
}
for (const file of [join(from, 'Play.command'), join(from, 'HOW-TO-PLAY.txt'), 'LICENSE'])
  copyFileSync(file, join(to, basename(file)))
cpSync('node_modules/ws', join(to, 'node_modules/ws'), {recursive: true})

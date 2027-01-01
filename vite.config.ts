import {kitchen} from './tools/release/relay.ts'
import {cpSync} from 'node:fs'
import {resolve} from 'node:path'
import type {Plugin} from 'vite'
const extra: Plugin = {
  name: 'breakfast-world',
  configureServer({httpServer, middlewares}) {
    if (httpServer) kitchen(httpServer)
    middlewares.use((req, res, next) => {
      if (/^\/(street|path|sound)\//.test(req.url!)) req.url = '/adventure/static' + req.url
      next()
    })
  },
  configurePreviewServer({httpServer}) {
    if (httpServer) kitchen(httpServer)
  },
  writeBundle({dir}) {
    cpSync(resolve('adventure/static'), dir!, {recursive: true})
  },
}
import {statSync, existsSync, readFileSync, readdirSync} from 'node:fs'
import {defineConfig} from 'vite'
import {LOOKS, PARTS, files as needs, more} from './src/phone.ts'
import {cutUp} from './tools/pieces.ts'
import {REMIX} from './src/remix.config.ts'
import {portalPage, portalOf} from './tools/portal.ts'
import {stripTypes} from './tools/typescript/strip.ts'
const files = [...new Set(Object.values(LOOKS).flatMap(l => [...needs(l), ...more(l)]))]
const {title, story, start} = REMIX.texts,
  words = {name: title.join(' '), titleA: title[0], titleB: title[1], story, start, seconds: REMIX.round.seconds}
const fill: Plugin = {
  name: 'words',
  transformIndexHtml: {
    order: 'pre',
    handler: html =>
      html.replace(/{{(\w+)}}/g, (_, k: keyof typeof words) =>
        String(words[k]).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
      ),
  },
}
const portal = portalOf(process.env.PORTAL)
const wayDown = String(
  ['path', 'street']
    .flatMap(d => readdirSync('adventure/static/' + d, {recursive: true, withFileTypes: true}))
    .filter(
      f => f.isFile() && /\.(avif|webp|glb)$/.test(f.name) && f.name !== 'roach.glb' && !/towel/.test(f.parentPath),
    )
    .reduce((sum, f) => sum + statSync(f.parentPath + '/' + f.name).size, 0),
)
export default defineConfig({
  worker: {plugins: () => [stripTypes()]},
  plugins: [stripTypes(), extra, fill, portalPage(portal), cutUp(files.filter(f => PARTS.test(f)))],
  define: {
    __WAY_DOWN__: wayDown,
    __PORTAL__: JSON.stringify(portal),
    __Y8_APP__: JSON.stringify(process.env.Y8_APP_ID || ''),
    __Y8_GAME__: JSON.stringify(process.env.Y8_GAME_ID || ''),
    __VERSION__: JSON.stringify((JSON.parse(readFileSync('package.json', 'utf8')) as {version: string}).version),
    __SIZES__: Object.fromEntries(
      files.map(f => ['public/data/' + f, f]).map(([path, f]) => [f, existsSync(path) ? statSync(path).size : 0]),
    ),
  },
  build: {outDir: portal ? 'dist-' + portal : 'dist', target: 'es2022', chunkSizeWarningLimit: 1200},
})

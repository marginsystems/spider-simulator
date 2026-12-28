import {statSync, existsSync, readFileSync} from 'node:fs'
import {defineConfig} from 'vite'
import {LOOKS, PARTS, files as needs, more} from './src/phone.js'
import {cutUp} from './tools/pieces.mjs'
import {REMIX} from './src/remix.config.js'
const files = [...new Set(Object.values(LOOKS).flatMap(l => [...needs(l), ...more(l)]))]
// The words in index.html that belong to src/remix.config.js.
const {title, story, start} = REMIX.texts, words = {name: title.join(' '), titleA: title[0], titleB: title[1], story, start, seconds: REMIX.round.seconds}
const fill = {name: 'words', transformIndexHtml: {order: 'pre', handler: html => html.replace(/{{(\w+)}}/g, (_, k) => String(words[k]).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'))}}
export default defineConfig({
  plugins: [fill, cutUp(files.filter(f => PARTS.test(f)))],
  define: {__VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json')).version), __SIZES__: Object.fromEntries(files.map(f => ['public/data/' + f, f]).map(([path, f]) => [f, existsSync(path) ? statSync(path).size : 0]))},
  build: {target: 'es2022', chunkSizeWarningLimit: 1200}
})

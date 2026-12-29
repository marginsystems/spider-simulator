import {kitchen} from './tools/release/relay.mjs'
import {cpSync} from 'node:fs'
import {resolve} from 'node:path'
const extra = {
  name:'breakfast-world',
  configureServer({httpServer,middlewares}){
    if(httpServer) kitchen(httpServer)
    middlewares.use((req,res,next)=>{
      if (/^\/(street|path|sound)\//.test(req.url)) req.url='/adventure/static'+req.url
      next()
    })
  },
  configurePreviewServer({httpServer}){ if(httpServer) kitchen(httpServer) },
  writeBundle({dir}){ cpSync(resolve('adventure/static'),dir,{recursive:true}) }
}
import {statSync, existsSync, readFileSync} from 'node:fs'
import {defineConfig} from 'vite'
import {LOOKS, PARTS, files as needs, more} from './src/phone.js'
import {cutUp} from './tools/pieces.mjs'
import {REMIX} from './src/remix.config.js'
import {portalPage, portalOf} from './tools/portal.mjs'
const files = [...new Set(Object.values(LOOKS).flatMap(l => [...needs(l), ...more(l)]))]
// The words in index.html that belong to src/remix.config.js.
const {title, story, start} = REMIX.texts, words = {name: title.join(' '), titleA: title[0], titleB: title[1], story, start, seconds: REMIX.round.seconds}
const fill = {name: 'words', transformIndexHtml: {order: 'pre', handler: html => html.replace(/{{(\w+)}}/g, (_, k) => String(words[k]).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'))}}
const portal = portalOf(process.env.PORTAL)
export default defineConfig({
  plugins: [extra, fill, portalPage(portal), cutUp(files.filter(f => PARTS.test(f)))],
  define: {__PORTAL__: JSON.stringify(portal), __Y8_APP__: JSON.stringify(process.env.Y8_APP_ID || ''), __Y8_GAME__: JSON.stringify(process.env.Y8_GAME_ID || ''), __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json')).version), __SIZES__: Object.fromEntries(files.map(f => ['public/data/' + f, f]).map(([path, f]) => [f, existsSync(path) ? statSync(path).size : 0]))},
  build: {outDir: portal ? 'dist-' + portal : 'dist', target: 'es2022', chunkSizeWarningLimit: 1200}
})

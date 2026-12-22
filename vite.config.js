import {statSync, existsSync} from 'node:fs'
import {defineConfig} from 'vite'
import {LOOKS, files as needs} from './src/phone.js'
import {cutUp} from './tools/pieces.mjs'
const files = [...new Set(Object.values(LOOKS).flatMap(needs))]
export default defineConfig({
  plugins: [cutUp(files.filter(f => f.endsWith('.glb')))],
  define: {__SIZES__: Object.fromEntries(files.map(f => ['public/data/' + f, f]).map(([path, f]) => [f, existsSync(path) ? statSync(path).size : 0]))},
  build: {target: 'es2022', chunkSizeWarningLimit: 1200}
})

import {statSync, existsSync} from 'node:fs'
import {defineConfig} from 'vite'
import {LOOKS, files as needs} from './src/phone.js'
const files = [...new Set(Object.values(LOOKS).flatMap(needs))]
export default defineConfig({
  define: {__SIZES__: Object.fromEntries(files.map(f => ['public/data/' + f, f]).map(([path, f]) => [f, existsSync(path) ? statSync(path).size : 0]))},
  build: {target: 'es2022', chunkSizeWarningLimit: 1200}
})

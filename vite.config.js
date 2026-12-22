import {statSync, existsSync} from 'node:fs'
import {defineConfig} from 'vite'
const files = ['world.glb', 'light.webp', 'sky.webp', 'probes.bin']
export default defineConfig({
  define: {__SIZES__: Object.fromEntries(files.map(f => ['public/data/' + f, f]).map(([path, f]) => [f, existsSync(path) ? statSync(path).size : 0]))},
  build: {target: 'es2022', chunkSizeWarningLimit: 1200}
})

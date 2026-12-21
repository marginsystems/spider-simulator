import {statSync, existsSync} from 'node:fs'
import {defineConfig} from 'vite'
const files = ['world.glb', 'light.webp', 'sky.webp', 'probes.bin', 'level.json'].map(f => 'public/data/' + f)
export default defineConfig({
  define: {__BYTES__: files.reduce((n, f) => n + (existsSync(f) ? statSync(f).size : 0), 0)},
  build: {target: 'es2022', chunkSizeWarningLimit: 1200}
})

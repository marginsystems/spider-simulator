import {kitchen} from './relay.ts'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import type {AddressInfo} from 'node:net'
const root = path.dirname(fileURLToPath(import.meta.url))
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
}
const server = http.createServer((req, res) => {
  let name: string
  try {
    name = decodeURIComponent(new URL(req.url!, 'http://localhost').pathname)
  } catch {
    res.writeHead(400).end()
    return
  }
  const file = path.join(root, name.endsWith('/') ? name + 'index.html' : name)
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end('Not found')
    return
  }
  res.writeHead(200, {
    'content-type': types[path.extname(file)] ?? 'application/octet-stream',
    'content-length': fs.statSync(file).size,
  })
  fs.createReadStream(file).pipe(res)
})
kitchen(server)
server.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code === 'EADDRINUSE') server.listen(0, '127.0.0.1')
  else throw e
})
server.on('listening', () => {
  const url = `http://localhost:${(server.address() as AddressInfo).port}/`
  console.log(`Spider Simulator is running at ${url}\nPress Ctrl+C to stop.`)
  if (process.argv.includes('--no-open')) return
  const [cmd, args]: [string, string[]] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]]
  spawn(cmd, args, {stdio: 'ignore', detached: true})
    .on('error', () => {})
    .unref()
})
server.listen(5188, '127.0.0.1')

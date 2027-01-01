import {closeSync, existsSync, openSync, readFileSync, readSync, rmSync, statSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {PIECE, piece, pieces} from '../src/fetch.ts'
import type {Plugin} from 'vite'

export function cut(folder: string, files: string[]) {
  for (const f of files) {
    const path = join(folder, f)
    if (!existsSync(path)) continue
    const all = readFileSync(path)
    for (let i = 0; i < pieces(all.length); i++) writeFileSync(piece(path, i), all.subarray(i * PIECE, (i + 1) * PIECE))
    rmSync(path)
  }
}
export function part(folder: string, files: string[], asked: string) {
  for (const f of files) {
    const path = join(folder, f),
      size = existsSync(path) ? statSync(path).size : 0,
      i = Array.from({length: pieces(size)}, (_, i) => piece(f, i)).indexOf(asked)
    if (i < 0) continue
    const all = Buffer.alloc(Math.min(PIECE, size - i * PIECE)),
      file = (openSync as (path: string) => number)(path)
    try {
      readSync(file, all, 0, all.length, i * PIECE)
    } finally {
      closeSync(file)
    }
    return all
  }
}
export function cutUp(files: string[]): Plugin {
  let out: string | false
  return {
    name: 'pieces',
    configResolved(c) {
      out = c.command === 'build' && c.build.outDir
    },
    closeBundle() {
      if (out) cut(join(out, 'data'), files)
    },
    configureServer(server) {
      server.middlewares.use((q, r, next) => {
        const all = part('public/data', files, q.url!.split('?')[0].replace(/^\/data\//, ''))
        if (all) r.setHeader('content-type', 'model/gltf-binary').end(all)
        else next()
      })
    },
  }
}

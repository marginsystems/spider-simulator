import {stripTypeScriptTypes} from 'node:module'
import type {Plugin} from 'vite'

type Node = {type: string; start: number; raw?: string}

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && 'type' in value

function shortNumbers(node: unknown, found: number[] = []): number[] {
  if (Array.isArray(node)) for (const item of node) shortNumbers(item, found)
  else if (isNode(node)) {
    if (node.type === 'Literal' && node.raw?.startsWith('0.')) found.push(node.start)
    for (const value of Object.values(node)) if (typeof value === 'object') shortNumbers(value, found)
  }
  return found
}

export function stripTypes(): Plugin {
  let build = false
  return {
    name: 'strip-types',
    enforce: 'pre',
    config: () => ({esbuild: {exclude: /\.ts$/}}),
    configResolved(config) {
      build = config.command === 'build'
    },
    transform(source, id) {
      if (!/\.ts(\?|$)/.test(id) || id.includes('/node_modules/')) return null
      const code = stripTypeScriptTypes(source, {mode: 'strip'})
      if (!build) return {code, map: null}
      const zeros = shortNumbers(this.parse(code)).sort((a, b) => b - a)
      return {code: zeros.reduce((out, at) => out.slice(0, at) + out.slice(at + 1), code), map: null}
    },
  }
}

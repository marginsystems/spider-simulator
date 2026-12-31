import path from 'node:path/posix'
import * as prettier from 'prettier'
import ts from 'typescript'

type Edit = {from: number; to: number; text: string}
export type Rename = (file: string) => string | undefined

const SCRIPT = /\.(?:m|c)?jsx?$/
const VENDORED = /^public\/|^adventure\/static\//
const NOTICE = /@license|@preserve|copyright|^\W*adapted from/i
const PATHLIKE = /^[@\w./-]+\.(?:m|c)?jsx?$/

export const isScript = (file: string): boolean => SCRIPT.test(file) && !VENDORED.test(file)
export const newName = (file: string): string => (isScript(file) ? file.replace(SCRIPT, '.ts') : file)

export function renameWithin(files: Iterable<string>): Rename {
  const known = new Set(files)
  return file => (known.has(file) && isScript(file) ? newName(file) : undefined)
}

function apply(text: string, edits: Edit[]): string {
  const sorted = [...edits].sort((a, b) => b.from - a.from)
  return sorted.reduce((out, {from, to, text: put}) => out.slice(0, from) + put + out.slice(to), text)
}

function withoutLine(text: string, from: number, to: number, put: string): Edit {
  const start = text.lastIndexOf('\n', from - 1) + 1
  const next = text.indexOf('\n', to)
  const end = next < 0 ? text.length : next + 1
  if (!text.slice(start, from).trim() && !text.slice(to, end).trim()) return {from: start, to: end, text: ''}
  return {from, to, text: put}
}

function tokens(source: ts.SourceFile): ts.Node[] {
  const found: ts.Node[] = []
  const visit = (node: ts.Node): void => {
    const kids = node.getChildren(source)
    if (kids.length) kids.forEach(visit)
    else found.push(node)
  }
  visit(source)
  return found
}

function comments(source: ts.SourceFile): Edit[] {
  const {text} = source
  return tokens(source).flatMap(token => {
    const from = token.getFullStart()
    const trivia = text.slice(from, token.getStart(source))
    return [...trivia.matchAll(/\/\/[^\n]*|\/\*[^]*?\*\//g)]
      .filter(([comment]) => !NOTICE.test(comment))
      .map(match => {
        const at = from + match.index
        const comment = match[0]
        const put = comment.startsWith('//') ? '' : comment.includes('\n') ? '\n' : ' '
        return withoutLine(text, at, at + comment.length, put)
      })
  })
}

function target(file: string, value: string, rename: Rename): string | undefined {
  if (!PATHLIKE.test(value)) return undefined
  const relative = value.startsWith('.')
  const places = relative
    ? [path.join(path.dirname(file), value), path.join('tools', value)]
    : [value.replace(/^\//, ''), path.join(path.dirname(file), value)]
  return places.some(place => rename(place)) ? value.replace(SCRIPT, '.ts') : undefined
}

function paths(source: ts.SourceFile, file: string, rename: Rename): Edit[] {
  return tokens(source).flatMap(token => {
    if (!ts.isStringLiteralLike(token)) return []
    const put = target(file, token.text, rename)
    return put ? [{from: token.getStart(source) + 1, to: token.getEnd() - 1, text: put}] : []
  })
}

function parse(file: string, text: string): ts.SourceFile {
  return ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, isScript(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS)
}

export async function convert(file: string, text: string, rename: Rename): Promise<string> {
  let out = text
  if (isScript(file)) {
    const source = parse(file, text)
    out = apply(text, [...comments(source), ...paths(source, file, rename)])
  } else if (file.endsWith('.css')) {
    const notes = [...text.matchAll(/\/\*[^]*?\*\//g)].filter(([comment]) => !NOTICE.test(comment))
    out = apply(
      text,
      notes.map(({index, 0: comment}) => withoutLine(text, index, index + comment.length, '')),
    ).replace(/[ \t]+$/gm, '')
  }
  const filepath = newName(file)
  const options = await prettier.resolveConfig(filepath)
  const {ignored, inferredParser} = await prettier.getFileInfo(filepath, {ignorePath: '.prettierignore'})
  return ignored || !inferredParser ? out : prettier.format(out, {...options, filepath})
}

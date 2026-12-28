// Builds the game for another site that takes a zip: `npm run build:portal itch`. See src/portal.js for what is different.
// The folder is dist-<name>, the zip lies next to it. Sites that allow no links get a build that names no outside address.
import {execFileSync} from 'node:child_process'
import {readFileSync, readdirSync, rmSync, statSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

const CRAZYGAMES = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'
export const PORTALS = {
  itch: {from: 'itch.io'}, gamejolt: {from: 'gamejolt.com'}, gamepix: {},
  crazygames: {head: CRAZYGAMES, own: [CRAZYGAMES]}, y8: {own: ['https://cdn.y8.com/minimal-sdk/2-0/y8.min.js'], needs: 'Y8_APP_ID'}
}
export function portalOf(name = '') {
  if (name && !Object.hasOwn(PORTALS, name)) throw new Error(`No portal called ${name}. There are ${Object.keys(PORTALS).join(', ')}.`)
  return name
}
// Names in code that nobody ever fetches: the SVG and XHTML namespaces, and a paper cited in a shader of three.js.
const INERT = ['http://www.w3.org/', 'https://jcgt.org/published/']
export const outside = (text, own = []) => [...new Set(text.match(/https?:\/\/[^\s"'`<>\\)]+/g) || [])].filter(a => ![...INERT, ...own].some(k => a.startsWith(k)))

const MARK = '<svg viewBox="0 0 64 64" width="18" height="18" aria-hidden="true"><path d="M17 19 7 32l10 13h6.5l-10-13 10-13zM47 19l10 13-10 13h-6.5l10-13-10-13z" fill="#d92b26" fill-opacity=".55"/><path d="M25 18v28l18-14z" fill="#d92b26"/></svg>'
// The line in the corner leads to the kitchen with real players, or it is not there.
export function corner(html, name) {
  const {from} = PORTALS[name], line = from
    ? `<a id="maker" href="https://openwebarcade.com/games/spider-simulator?utm_source=${from}&amp;utm_medium=game" target="_blank" rel="noopener">${MARK}<span>Hunt real players on <b>Open Web Arcade</b></span></a>`
    : '<span id="maker" style="display:none"></span>'
  const out = html.replace(/<a id="maker"[^]*?<\/a>/, () => line); if (out === html) throw new Error('No line of the maker in the page')
  return out
}
export const portalPage = name => ({name: 'portal', transformIndexHtml: {order: 'pre', handler: html => !name ? html : {html: corner(html, name), tags: PORTALS[name].head ? [{tag: 'script', attrs: {src: PORTALS[name].head}, injectTo: 'head-prepend'}] : []}}})

const walk = dir => readdirSync(dir, {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const name = portalOf(process.argv[2]); if (!name) throw new Error('Which one? ' + Object.keys(PORTALS).join(', '))
  const {from, own, needs} = PORTALS[name], dir = 'dist-' + name, zip = `spider-simulator-${name}.zip`
  if (needs && !process.env[needs]) throw new Error(`Set ${needs} first: ${name} refuses a game without it.`)
  execFileSync('npx', ['vite', 'build', '--base=./'], {stdio: 'inherit', env: {...process.env, PORTAL: name}})
  const all = walk(dir), size = all.reduce((sum, f) => sum + statSync(f).size, 0)
  if (!from) for (const f of all) if (/\.(html|js|css|json)$/.test(f)) { const found = outside(readFileSync(f, 'utf8'), own); if (found.length) throw new Error(`${f} names ${found.join(', ')}`) }
  rmSync(zip, {force: true}); execFileSync('zip', ['-q', '-r', '-X', '-D', join('..', zip), '.'], {cwd: dir, stdio: 'inherit'})
  console.log(`${zip}: ${all.length} files, ${(size / 1e6).toFixed(1)} MB, zipped ${(statSync(zip).size / 1e6).toFixed(1)} MB`)
}

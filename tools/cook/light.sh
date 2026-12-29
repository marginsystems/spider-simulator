#!/bin/bash
# The bounce light where the cook stands: the kitchen is built from its originals by blender/world.py, in a folder of its own, and
# baked by the method of blender/bake.py, only for another grid. Remote machines only. Writes public/data/cook/probes.bin.
set -eo pipefail
R=$PWD; K=/tmp/kitchen; mkdir -p $K/assets-src
cat > /tmp/originals.mjs <<'J'
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
const jobs = []; for (const kind of ['models', 'tex']) for (const n of readdirSync('assets-src/' + kind)) for (const f of JSON.parse(readFileSync(`assets-src/${kind}/${n}/scan.json`)).files) jobs.push([f.url, `/tmp/kitchen/assets-src/${kind}/${n}/${f.path}`, f.sha256])
const sky = JSON.parse(readFileSync('assets-src/sky/sky.json')); jobs.push([sky.url, '/tmp/kitchen/assets-src/sky/' + sky.file, sky.sha256])
await Promise.all(Array.from({length: 12}, async () => { for (let j; (j = jobs.pop());) { const [url, at, sha] = j; const same = b => createHash('sha256').update(b).digest('hex') === sha; if (existsSync(at) && same(readFileSync(at))) continue; const b = Buffer.from(await (await fetch(url)).arrayBuffer()); if (!same(b)) throw new Error('Not the same file as before: ' + url); mkdirSync(dirname(at), {recursive: true}); writeFileSync(at, b) } }))
J
node /tmp/originals.mjs; du -sh $K; cd $K; blender -b --factory-startup --python-exit-code 1 -P $R/tools/cook/light.py -- $R 2>&1 | { grep -E '^##|Error|Traceback|line ' || true; } 

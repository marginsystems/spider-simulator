// Receives frames from tools/film.js and encodes them. node tools/film-server.mjs out.mp4
import http from 'node:http'
import fs from 'node:fs'
import {spawn} from 'node:child_process'
const out = process.argv[2] || 'spider.mp4'
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '60', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], {stdio: ['pipe', 'inherit', 'inherit']})
let n = 0
const server = http.createServer((q, r) => {
  r.setHeader('Access-Control-Allow-Origin', /^http:\/\/localhost:\d+$/.test(q.headers.origin) ? q.headers.origin : 'null'); r.setHeader('Access-Control-Allow-Headers', '*')
  if (q.method === 'OPTIONS') return r.end()
  if (q.url === '/end') { r.end('ok'); ff.stdin.end(); ff.on('close', () => { console.log('wrote', out, n, 'frames'); server.close(); process.exit(0) }); return }
  if (q.url === '/wav') { const wav = []; q.on('data', c => wav.push(c)); q.on('end', () => { fs.writeFileSync(out.replace(/\.[^./]+$/, '') + '.wav', Buffer.concat(wav)); r.end('ok') }); return }
  const parts = []; q.on('data', c => parts.push(c)); q.on('end', () => { n++; ff.stdin.write(Buffer.from(Buffer.concat(parts).toString('latin1'), 'base64'), () => r.end('ok')) })
}).listen(5210, '127.0.0.1')

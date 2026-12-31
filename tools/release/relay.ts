// @ts-nocheck
import {WebSocketServer} from 'ws'
export function kitchen(server) {
  let next = 1
  const room = new Map()
  const clients = new WebSocketServer({noServer: true, maxPayload: 4096})
  const broadcast = (data, except) => {
    const msg = JSON.stringify(data)
    for (const [client] of room) if (client !== except && client.readyState === 1) client.send(msg)
  }
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/kitchen') return
    if (req.headers.origin !== 'http://' + req.headers.host || !/^(localhost|127\.0\.0\.1):\d+$/.test(req.headers.host))
      return socket.destroy()
    clients.handleUpgrade(req, socket, head, ws => {
      let me
      ws.on('error', () => ws.terminate())
      ws.on('message', raw => {
        let m
        try {
          m = JSON.parse(String(raw))
        } catch {
          return ws.close(1003)
        }
        if (!me) {
          if (m?.t !== 'hello' || m.world !== 'kitchen-s' || m.v !== 1) return ws.close(1008)
          if (room.size >= 24) return ws.close(4503)
          const id = (next++).toString(36)
          me = {id, name: 'Spider ' + id, state: []}
          ws.send(JSON.stringify({t: 'welcome', id, room: 'spider-simulator/kitchen-s', players: [...room.values()]}))
          broadcast({t: 'join', player: me})
          room.set(ws, me)
        } else if (m?.t === 'state' && Array.isArray(m.s) && m.s.length === 16 && m.s.every(Number.isFinite))
          me.state = m.s
        else if (m?.t === 'event' && m.e && typeof m.e === 'object') broadcast({t: 'event', from: me.id, e: m.e}, ws)
      })
      ws.on('close', () => {
        if (room.delete(ws)) broadcast({t: 'leave', id: me.id})
      })
    })
  })
  const timer = setInterval(() => {
    if (room.size) broadcast({t: 'snap', time: Date.now(), players: [...room.values()].map(p => [p.id, ...p.state])})
  }, 50)
  server.once('close', () => {
    clearInterval(timer)
    for (const ws of clients.clients) ws.terminate()
    clients.close()
  })
}

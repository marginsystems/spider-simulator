// @ts-nocheck
export function arcade(recordings) {
  window.saved = []
  const friends = new Map()
  let table = null
  const from = Date.now() - performance.now()
  window.OWA = {
    realtime: {session: async () => ({server: 'wss://table.test', ticket: 'test'})},
    ghosts: {
      list: async ({board}) =>
        board.endsWith('-few')
          ? recordings.map((data, i) => ({
              rank: i + 1,
              name: ['Mara', 'Guest-17D1', 'Ines'][i % 3],
              ms: 1000 + i,
              verified: false,
              data,
            }))
          : [],
      save: (...a) => {
        window.saved.push(a)
        return true
      },
    },
  }
  window.WebSocket = class {
    constructor() {
      this.readyState = 0
      table = this
      setTimeout(() => {
        this.readyState = 1
        this.onopen()
      }, 30)
    }
    tell(m) {
      this.onmessage?.({data: JSON.stringify(m)})
    }
    send(text) {
      if (JSON.parse(text).t !== 'hello') return
      setTimeout(() => {
        this.tell({t: 'welcome', id: '1', room: 'tea', players: [...friends].map(([id, f]) => ({id, ...f}))})
        this.beat = setInterval(
          () =>
            this.tell({
              t: 'snap',
              time: from + performance.now(),
              players: [...friends].map(([id, f]) => [id, ...f.state]),
            }),
          50,
        )
      }, 30)
    }
    close() {
      this.readyState = 3
      clearInterval(this.beat)
    }
  }
  window.friend = (state, id = '2', name = 'Friend') => {
    if (!state) {
      if (friends.delete(id)) table.tell({t: 'leave', id})
      return
    }
    const known = friends.has(id)
    friends.set(id, {name, state})
    if (!known) table.tell({t: 'join', player: {id, name, state}})
  }
  const send = window.WebSocket.prototype.send
  window.WebSocket.prototype.send = function (text) {
    const m = JSON.parse(text)
    if (m.t === 'state') window.shared = m.s
    else send.call(this, text)
  }
}

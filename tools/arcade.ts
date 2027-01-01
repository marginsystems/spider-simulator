import type {Guest, GuestMessage, RoomMessage} from './release/relay.ts'

export type SavedRound = [time: number, data: string, options: {board: string}]
type SmallSocket = {readyState: number; send(text: string): void; close(): void}
type SocketMaker = new (address: string) => SmallSocket

export function arcade(recordings: string[]) {
  window.saved = []
  const friends = new Map<string, Omit<Guest, 'id'>>()
  let table: {tell(message: RoomMessage): void} | null = null
  const from = Date.now() - performance.now()
  window.OWA = {
    realtime: {session: async () => ({server: 'wss://table.test', ticket: 'test'})},
    ghosts: {
      list: async ({board}: {board: string}) =>
        board.endsWith('-few')
          ? recordings.map((data, i) => ({
              rank: i + 1,
              name: ['Mara', 'Guest-17D1', 'Ines'][i % 3],
              ms: 1000 + i,
              verified: false,
              data,
            }))
          : [],
      save: (...a: SavedRound) => {
        window.saved.push(a)
        return true
      },
    },
  }
  ;(window as {WebSocket: SocketMaker}).WebSocket = class {
    declare readyState: number
    declare beat: ReturnType<typeof setInterval>
    declare onopen: () => void
    declare onmessage?: (event: {data: string}) => void
    constructor() {
      this.readyState = 0
      table = {tell: message => this.tell(message)}
      setTimeout(() => {
        this.readyState = 1
        this.onopen()
      }, 30)
    }
    tell(m: RoomMessage) {
      this.onmessage?.({data: JSON.stringify(m)})
    }
    send(text: string) {
      if ((JSON.parse(text) as GuestMessage)!.t !== 'hello') return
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
      if (friends.delete(id)) table!.tell({t: 'leave', id})
      return
    }
    const known = friends.has(id)
    friends.set(id, {name, state})
    if (!known) table!.tell({t: 'join', player: {id, name, state}})
  }
  const send = window.WebSocket.prototype.send
  window.WebSocket.prototype.send = function (text: string) {
    const m = JSON.parse(text) as GuestMessage
    if (m!.t === 'state') window.shared = m!.s
    else send.call(this, text)
  }
}

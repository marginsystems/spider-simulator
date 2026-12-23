// A stand-in for Open Web Arcade, for looking at a shared table without it: page.addInitScript(arcade, recordings).
// The table is empty until window.friend(state) makes somebody sit down there; friend(null) makes them leave. What the
// game saves is in window.saved.
export function arcade(recordings) {
  window.saved = []; let table = null; const from = Date.now() - performance.now()
  window.OWA = {
    realtime: {session: async () => ({server: 'wss://table.test', ticket: 'test'})},
    ghosts: {list: async ({board}) => board.endsWith('-few') ? recordings.map((data, i) => ({rank: i + 1, name: ['Mara', 'Guest-17D1', 'Ines'][i % 3], ms: 1000 + i, verified: false, data})) : [], save: (...a) => { window.saved.push(a); return true }}
  }
  window.WebSocket = class {
    constructor() { this.readyState = 0; table = this; setTimeout(() => { this.readyState = 1; this.onopen() }, 30) }
    tell(m) { this.onmessage?.({data: JSON.stringify(m)}) }
    send(text) { if (JSON.parse(text).t !== 'hello') return; setTimeout(() => { this.tell({t: 'welcome', id: '1', room: 'tea', players: []}); this.beat = setInterval(() => this.tell({t: 'snap', time: from + performance.now(), players: this.friend ? [['2', ...this.friend]] : []}), 50) }, 30) }
    close() { this.readyState = 3; clearInterval(this.beat) }
  }
  window.friend = state => { if (state && !table.friend) table.tell({t: 'join', player: {id: '2', name: 'Friend', state}}); if (!state) table.tell({t: 'leave', id: '2'}); table.friend = state }
}

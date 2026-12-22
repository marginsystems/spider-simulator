// Downloads that survive a bad connection. When nothing arrives for a while the request is dropped and
// asked for again, from where it stopped if the server can do that, from the start if it cannot.
const STALL = 20000, TRIES = 5, REST = 1000 // ms; tries in a row that bring nothing; ms, doubled each time
const pause = ms => new Promise(r => setTimeout(r, ms))

// onBytes(n): n new bytes. Bytes that come a second time are not counted twice.
// onWait(true) when it has to ask again, onWait(false) when bytes come in again. `whole` is the size, if known.
export async function get(url, {onBytes = () => {}, onWait = () => {}, whole = 0, stall = STALL, rest = REST} = {}) {
  let parts = [], size = 0, counted = 0, idle = 0, resume = true, odd = 0
  for (;;) {
    const before = counted, from = resume ? size : 0, stop = new AbortController(); let timer
    const watch = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(new Error('Nothing came in from ' + url)), stall) }
    try {
      watch()
      const r = await fetch(url, {signal: stop.signal, ...(from && {headers: {Range: `bytes=${from}-`}})})
      if (!r.ok) throw Object.assign(new Error(`${r.status} for ${url}`), {final: !from && r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429})
      if (!from || r.status !== 206) { parts = []; size = 0 }
      const reader = r.body.getReader()
      for (;;) {
        watch(); const {done, value} = await reader.read(); if (done) break
        parts.push(value); size += value.length
        if (size > counted) { if (counted === before) onWait(false); onBytes(size - counted); counted = size }
      }
      // Not the size it was packed at: cut short on the way, or pieces that do not fit. The same size twice is how the server has it.
      if (whole && size !== whole && size !== odd) { odd = from ? 0 : size; parts = []; size = 0; throw new Error('Not the right size: ' + url) }
      const all = new Uint8Array(size); let o = 0; for (const p of parts) { all.set(p, o); o += p.length }
      return all.buffer
    } catch (e) {
      idle = counted > before ? 0 : idle + 1; if (e.final || idle >= TRIES) throw e
      resume = !from || counted > before // a server that will not go on from the middle is asked for all of it
      console.info('Asking again:', e.message); onWait(true); await pause(rest * 2 ** idle)
    } finally { clearTimeout(timer) }
  }
}

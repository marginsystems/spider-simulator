// How sharp the picture can be. It gives up sharpness only when that makes the game run better, and it
// takes it back when things are calm: some screens are held at 30 frames a second by the phone, and one
// slow moment says nothing about the next.
export const LEAST = .5
const STEP = .1, SLOW = 21, SETTLE = 12, LOOK = 45, CALM = 600, REST = 3600 // ms; frames
const LONG = 33, HITCH = 200 // ms: a frame longer than LONG counts for several, so a slow computer finds its size in seconds and not in a minute. One of HITCH is a pause, three in a row are not
export function createPace() {
  let quality = 1, slow = 0, calm = 0, wait = 0, sum = 0, seen = 0, rest = 0, patience = CALM, usual = 16.7, from = 0, base = 0, rising = false, hitches = 0, probe = null, doubt = 240
  const set = q => { quality = Math.round(Math.min(1, Math.max(LEAST, q)) * 10) / 10; wait = SETTLE + LOOK; sum = seen = 0; slow = calm = 0 }
  // Takes the length of one frame, gives back how sharp to draw, .5 to 1.
  return ms => {
    if (ms < HITCH) hitches = 0; else if (++hitches < 3) return quality
    const n = Math.min(6, Math.max(1, ms / LONG))
    if (wait > 0) { // just changed: the first frames do not count, then it looks whether it helped
      if (wait <= LOOK) { sum += ms; seen++ }
      wait = Math.max(0, wait - n); if (wait || !seen) return quality
      const now = sum / seen; usual = now
      if (probe) { // the smallest picture and still slow: was it worth it?
        const {low, back} = probe; probe = null
        if (now > low * (1 + .3 * ((quality / back) ** 2 - 1))) { doubt *= 4; set(back) } // yes, the graphics card is the slow part
        else if (quality < 1) { const mid = quality; set(1); probe = {low: now, back: mid} }
        else { base = 0; rest = REST } // no, it is the processor, and a small picture does nothing for that
      }
      else if (rising) { rising = false; if (now > SLOW) { patience = Math.min(REST * 4, patience * 2); base = 0; set(quality - STEP) } }
      else if (base && now < base * (1 - .35 * (1 - (quality / from) ** 2))) { base = now; from = quality } // it helped, and a big step has to help more than a small one
      else if (base && from - quality > STEP * 2.5) { quality = from; base = 0; rest = REST } // half the picture gone and no faster: it is something else
      return quality
    }
    usual += (ms - usual) * Math.min(.25, .05 * n); slow = ms > SLOW ? slow + n : Math.max(0, slow - 1); calm = slow ? 0 : calm + 1; if (rest) rest--
    // The time a picture takes goes by its area at most, so this never goes further down than it has to.
    if (slow > 45 && !rest && quality > LEAST) { if (!base) { base = usual; from = quality } set(Math.min(quality - STEP, quality * Math.sqrt(SLOW / usual))) }
    else if (slow > doubt && quality === LEAST) { const low = usual; set(quality + 2 * STEP); probe = {low, back: LEAST} }
    else if (calm > patience && quality < 1) { base = 0; rising = true; set(quality + STEP) }
    else if (calm > 120) base = 0
    return quality
  }
}
// A browser with graphics acceleration switched off, or without a driver for the card, draws every point with the processor: a few pictures a second
// at best, and nothing the game leaves out makes up for it. Only the player can change that, so they are told.
export function software(gl) {
  try { const info = gl.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) } catch { return false }
}

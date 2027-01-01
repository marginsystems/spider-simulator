export interface Card {
  readonly RENDERER: number
  getExtension(name: 'WEBGL_debug_renderer_info'): {readonly UNMASKED_RENDERER_WEBGL: number} | null
  getParameter(id: number): string
}
interface Probe {
  low: number
  back: number
}
export const LEAST = 0.5
const STEP = 0.1,
  SLOW = 21,
  SETTLE = 12,
  LOOK = 45,
  CALM = 600,
  REST = 3600
const LONG = 33,
  HITCH = 200
export function createPace() {
  let quality = 1,
    slow = 0,
    calm = 0,
    wait = 0,
    sum = 0,
    seen = 0,
    rest = 0,
    patience = CALM,
    usual = 16.7,
    from = 0,
    base = 0,
    rising = false,
    hitches = 0,
    probe: Probe | null = null,
    doubt = 240
  const set = (q: number) => {
    quality = Math.round(Math.min(1, Math.max(LEAST, q)) * 10) / 10
    wait = SETTLE + LOOK
    sum = seen = 0
    slow = calm = 0
  }
  return (ms: number) => {
    if (ms < HITCH) hitches = 0
    else if (++hitches < 3) return quality
    const n = Math.min(6, Math.max(1, ms / LONG))
    if (wait > 0) {
      if (wait <= LOOK) {
        sum += ms
        seen++
      }
      wait = Math.max(0, wait - n)
      if (wait || !seen) return quality
      const now = sum / seen
      usual = now
      if (probe) {
        const {low, back} = probe
        probe = null
        if (now > low * (1 + 0.3 * ((quality / back) ** 2 - 1))) {
          doubt *= 4
          set(back)
        } else if (quality < 1) {
          const mid = quality
          set(1)
          probe = {low: now, back: mid}
        } else {
          base = 0
          rest = REST
        }
      } else if (rising) {
        rising = false
        if (now > SLOW) {
          patience = Math.min(REST * 4, patience * 2)
          base = 0
          set(quality - STEP)
        }
      } else if (base && now < base * (1 - 0.35 * (1 - (quality / from) ** 2))) {
        base = now
        from = quality
      } else if (base && from - quality > STEP * 2.5) {
        quality = from
        base = 0
        rest = REST
      }
      return quality
    }
    usual += (ms - usual) * Math.min(0.25, 0.05 * n)
    slow = ms > SLOW ? slow + n : Math.max(0, slow - 1)
    calm = slow ? 0 : calm + 1
    if (rest) rest--
    if (slow > 45 && !rest && quality > LEAST) {
      if (!base) {
        base = usual
        from = quality
      }
      set(Math.min(quality - STEP, quality * Math.sqrt(SLOW / usual)))
    } else if (slow > doubt && quality === LEAST) {
      const low = usual
      set(quality + 2 * STEP)
      probe = {low, back: LEAST}
    } else if (calm > patience && quality < 1) {
      base = 0
      rising = true
      set(quality + STEP)
    } else if (calm > 120) base = 0
    return quality
  }
}
export function software(gl: Card) {
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(
      String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
    )
  } catch {
    return false
  }
}

export type Pace = ReturnType<typeof createPace>

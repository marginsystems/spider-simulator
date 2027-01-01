interface Watched {
  rest: (ms: number) => Promise<void>
  playing: () => boolean
  gone?: () => boolean
}
const LONG = 36,
  WARM = 25
export function createBreaks({rest, playing, gone = () => false}: Watched) {
  let usual = 0,
    seen = 0
  const strained = () => seen >= WARM && usual > LONG
  return {
    frame(ms: number) {
      if (!playing()) return
      seen++
      usual += (Math.min(250, ms) - usual) * (seen < WARM ? 1 / seen : 0.04)
    },
    get strained() {
      return strained()
    },
    async before(most: number, hurried = () => false) {
      let waited = 0
      while (!gone() && !hurried() && playing() && waited < most && (seen < WARM || strained())) {
        await rest(200)
        waited += 200
      }
    },
  }
}

export type Breaks = ReturnType<typeof createBreaks>

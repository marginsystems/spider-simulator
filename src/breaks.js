// What still loads behind the hunt: sharper pictures, whoever holds the swatter, the way down. Most computers do that on the side. One that
// hardly keeps up with the hunt itself would stutter for its whole first minute, the one in which people decide whether they stay. It gets
// all of it too, in the breaks: at the menu, in a pause, after a swat. What never found a break comes `most` ms into the hunt after all.
const LONG = 36, WARM = 25 // ms for a frame; frames before anything is said about a computer
export function createBreaks({rest, playing, gone = () => false}) {
  let usual = 0, seen = 0
  const strained = () => seen >= WARM && usual > LONG
  return {
    // Every frame of the hunt. A single hitch says little, so none counts for more than a quarter of a second.
    frame(ms) { if (!playing()) return; seen++; usual += (Math.min(250, ms) - usual) * (seen < WARM ? 1 / seen : .04) },
    get strained() { return strained() },
    // Nothing has been measured in the first second of a hunt, so whatever wants to begin then waits for it. `hurried`: somebody needs it now.
    async before(most, hurried = () => false) { let waited = 0; while (!gone() && !hurried() && playing() && waited < most && (seen < WARM || strained())) { await rest(200); waited += 200 } }
  }
}

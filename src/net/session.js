// One visit to a kitchen, across any number of lives. Nothing here is saved
// or accepted from a peer. Only the usual fight acknowledgement grants a win.
import {MOST} from './fight.js'

export function createSession(nerve) {
  let wins = 0, deaths = 0, streak = 0, shield = false, alive = false
  return {
    start() { alive = true; shield = false },
    win() {
      // The reply can arrive while this spider is already lying under the swatter.
      wins++
      if (!alive || !nerve.left) return
      streak++
      // Keep the truce with the loser and any brief immunity after being hit.
      nerve.left = MOST
    },
    feed() {
      // A fly restores health without restarting protection or the Mend timer.
      if (!alive || nerve.left <= 0 || nerve.left >= MOST) return false
      nerve.left++
      return true
    },
    equip() { if (alive) shield = true },
    absorb() {
      if (!shield) return false
      shield = false
      return true
    },
    died() {
      if (!alive) return
      alive = shield = false
      streak = 0; deaths++
    },
    get shield() { return shield },
    read(most, safe) { return {left: alive ? nerve.left : 0, most, safe: alive && safe, wins, deaths, streak, shield} }
  }
}

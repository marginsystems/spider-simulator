import {MOST} from './fight.ts'
import type {Nerve} from './fight.ts'

export function createSession(nerve: Pick<Nerve, 'left'>) {
  let wins = 0,
    deaths = 0,
    streak = 0,
    shield = false,
    alive = false
  return {
    start() {
      alive = true
      shield = false
    },
    win() {
      wins++
      if (!alive || !nerve.left) return
      streak++
      nerve.left = MOST
    },
    feed() {
      if (!alive || nerve.left <= 0 || nerve.left >= MOST) return false
      nerve.left++
      return true
    },
    equip() {
      if (alive) shield = true
    },
    absorb() {
      if (!shield) return false
      shield = false
      return true
    },
    died() {
      if (!alive) return
      alive = shield = false
      streak = 0
      deaths++
    },
    get shield() {
      return shield
    },
    read(most: number, safe: boolean) {
      return {left: alive ? nerve.left : 0, most, safe: alive && safe, wins, deaths, streak, shield}
    },
  }
}

export type Session = ReturnType<typeof createSession>

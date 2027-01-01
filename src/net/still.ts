// @ts-nocheck
import {OPEN, createClock} from './wire.ts'
export function createStill({on, clock = createClock(), now = () => performance.now()}) {
  return {
    clock,
    online: true,
    connect() {
      on.status('connecting')
      clock.hear(Date.now(), now())
      on.status('online', OPEN)
      on.message({t: 'welcome', id: 1, room: OPEN, players: []}, now())
    },
    write: () => true,
    state: () => true,
    event: () => true,
    refreshSupporter() {},
    leave() {},
    close() {},
  }
}

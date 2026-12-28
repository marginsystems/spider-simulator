// A kitchen with no server behind it, for the builds in portal.js. Somebody alone in the shared kitchen needs only two
// things from the server: the clock, and to hear that nobody else is there. Then this page hosts the table and bots come in.
import {OPEN, createClock} from './wire.js'
export function createStill({on, clock = createClock(), now = () => performance.now()}) {
  return {clock, online: true,
    connect() {
      on.status('connecting'); clock.hear(Date.now(), now()); on.status('online', OPEN)
      on.message({t: 'welcome', id: 1, room: OPEN, players: []}, now())
    },
    write: () => true, state: () => true, event: () => true, refreshSupporter() {}, leave() {}, close() {}}
}

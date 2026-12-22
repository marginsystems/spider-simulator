// The line under the title while the kitchen loads, and the buttons that spring up where it was.
import {MathUtils} from 'three'
import {$, swap} from './hud.js'

export function createWait() {
  let shown = 0, number = -1, words = ''
  const button = () => { $('#go').classList.add('ready'); $('#play').disabled = false }
  return {
    failed: false,
    late: false, // the connection has gone quiet
    bytes: 0, built: 0, // how much has come down, then how much of it the graphics card has ready. Both end at 1
    get all() { return .82 * this.bytes + .18 * this.built },
    // The line runs after the real number and never goes back.
    step(real) {
      shown = Math.max(shown, MathUtils.damp(shown, this.all, 5, real)); const n = Math.min(99, Math.round(shown * 100))
      $('#thread').style.transform = `scaleX(${shown.toFixed(4)})`; $('#bead').style.transform = `translateX(${(shown * $('#wait').offsetWidth).toFixed(1)}px)`
      if (number !== n) { number = n; $('#percent').textContent = n + '%'; $('#wait').setAttribute('aria-valuenow', n) }
      const say = this.late ? 'Slow connection, still trying' : this.bytes < .999 ? 'Laying the table' : 'Opening the curtains'; if (say !== words) swap($('#stage'), words = say)
    },
    done() { button(); $('#open').disabled = false; setTimeout(() => $('#go').classList.add('up'), 700) },
    // From here the button loads the page again.
    fail() { this.failed = true; button() }
  }
}

import {MathUtils} from 'three'
import {$, swap} from './hud.ts'

export function createWait() {
  let shown = 0,
    number = -1,
    words = '',
    upTimer: ReturnType<typeof setTimeout> | 0 = 0
  const button = () => {
    $('#go').classList.add('ready')
    ;($('#play') as HTMLButtonElement).disabled = false
  }
  return {
    failed: false,
    late: false,
    bytes: 0,
    jobs: {read: 0, shaders: 0, tried: 0, sent: 0},
    get built() {
      const {read, shaders, tried, sent} = this.jobs
      return 0.1 * read + 0.6 * shaders + 0.2 * tried + 0.1 * sent
    },
    get all() {
      return 0.5 * this.bytes + 0.5 * this.built
    },
    step(real: number) {
      const goal = this.late
        ? this.all
        : Math.min(1, Math.max(this.all, Math.min(this.all + 0.05, shown + 0.012 * real)))
      shown = Math.max(shown, MathUtils.damp(shown, goal, goal > this.all ? 60 : 5, real))
      const n = Math.min(99, Math.round(shown * 100))
      $('#thread').style.transform = `scaleX(${shown.toFixed(4)})`
      $('#bead').style.transform = `translateX(${(shown * $('#wait').offsetWidth).toFixed(1)}px)`
      if (number !== n) {
        number = n
        $('#percent').textContent = n + '%'
        $('#wait').setAttribute('aria-valuenow', n)
      }
      const say = this.late
        ? 'Slow connection, still trying'
        : this.bytes < 0.999
          ? 'Laying the table'
          : 'Opening the curtains'
      if (say !== words) swap($('#stage'), (words = say))
    },
    done() {
      button()
      ;($('#open') as HTMLButtonElement).disabled = false
      clearTimeout(upTimer)
      upTimer = setTimeout(() => {
        upTimer = 0
        $('#go').classList.add('up')
      }, 700)
    },
    fail() {
      this.failed = true
      button()
    },
    dispose() {
      clearTimeout(upTimer)
      upTimer = 0
    },
  }
}

export type Wait = ReturnType<typeof createWait>

import {readRider} from './tower.ts'
import type {Point, Sample} from './track.ts'

type Sent = {t: number; at: Point; life: number}

export function createSupportHistory() {
  const sent: Sent[] = []
  function save(t: number, at: Point, life: number) {
    sent.push({t, at, life})
    if (sent.length > 32) sent.shift()
  }
  function receive(p: Sample, life: number) {
    if (p.mode !== 'ground' || !p.flight || readRider(p)) return
    const code = Math.round(p.flight * 100) - 1,
      bin = Math.floor(code / 10)
    p.flight = ((code % 10) + 1) / 10
    if (bin === 19 || !sent.length) return
    const t = p.t - 100 - bin * 20
    let i = sent.length - 1
    while (i && sent[i].t > t) i--
    const a = sent[i],
      b = sent[i + 1] || a
    if (a.life !== life || b.life !== life || t < a.t - 15 || t > b.t + 15 || b.t - a.t > 150) return
    const k = Math.min(1, Math.max(0, (t - a.t) / Math.max(1, b.t - a.t)))
    const at = a.at.map((v, j) => v + (b.at[j] - v) * k) as Point
    if (Math.hypot(...p.at.map((v, j) => v - at[j])) < 0.028) p.support = at
  }
  return {save, receive}
}

export type SupportHistory = ReturnType<typeof createSupportHistory>

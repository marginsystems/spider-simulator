import {crowd} from './remix.config.ts'

export const streetLength = 15.42
export const wrap = (x: number) => x - streetLength * Math.floor(x / streetLength + 0.5)
const tau = 2 * Math.PI
export type Route = ReturnType<typeof itinerary>

export function itinerary(lane: number, j: number, size: number) {
  const id = lane * 6 + j
  const speed = 1.276478 * (crowd.slowest + ((lane * 7) % 9) * crowd.laneSpread)
  const stride = 1.276478 * size
  const sign = lane % 2 ? 1 : -1
  const start = j * 2.57 + ((lane * 1.73 + 0.22) % 2.57)
  const station = start + stride * (1.1 + ((id * 47) % 97) / 13)
  const waits = id % 4 === 1 || id % 7 === 3
  return {
    lane,
    sign,
    speed,
    stride,
    start,
    station,
    period: stride * (7 + (id % 5)),
    depth: waits ? 0.57 : 0.15 + (id % 6) * 0.064,
    phase: (id * 0.371 + 0.14) % 1,
    z: -crowd.lanes[lane],
  }
}
export function travel(a: Route, time: number) {
  const nominal = a.start + time * a.speed
  const {period} = a
  const delta = nominal - a.station
  const offset = delta - period * Math.round(delta / period)
  const moved = Math.abs(offset)
  const wave = (tau * moved) / period
  const drift = 0.18 * Math.sin(wave * 2) + 0.066 * Math.sin(3 * wave)
  const eased = nominal - offset + Math.sign(offset) * (moved + drift * a.depth * 1.45)
  const phase = a.phase * tau,
    beat = (tau * (eased - a.station)) / a.stride
  const variation = 0.012 * Math.sin(0.84 * beat + phase) + 0.008 * Math.sin(1.39 * beat - phase)
  return eased + variation
}
export function pathZ(a: Route, distance: number, time?: number): number
export function pathZ(a: Route, distance: number) {
  return a.z + 0.044 * Math.sin(distance * 0.92 + a.phase * tau)
}
export function strides(a: Route, distance: number) {
  return (distance - a.station) / a.stride + a.phase
}

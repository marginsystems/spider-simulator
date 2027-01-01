import type {Vector3Like} from 'three'

export interface Bearing {
  angle: number
  label: string
  cm: number
  vertical: boolean
}

const words = ['Ahead', 'Ahead right', 'Right', 'Behind right', 'Behind', 'Behind left', 'Left', 'Ahead left']
export function bearing(eye: Pick<Vector3Like, 'x' | 'z'>, from: Vector3Like, to: Vector3Like): Bearing | null {
  const x = to.x - from.x,
    y = to.y - from.y,
    z = to.z - from.z
  const cm = Math.round(100 * Math.hypot(x, y, z))
  if (Math.hypot(x, z) < 0.003) {
    if (!cm) return null
    return {angle: y > 0 ? 0 : Math.PI, label: y > 0 ? 'Directly above' : 'Directly below', cm, vertical: true}
  }
  if (Math.hypot(eye.x, eye.z) < 1e-6) return null
  const angle = Math.atan2(eye.x * z - eye.z * x, eye.x * x + eye.z * z)
  return {angle, label: words[(8 + Math.round((angle * 4) / Math.PI)) % 8], cm: Math.max(1, cm), vertical: false}
}

export const distance = (cm: number) => (cm < 100 ? cm + ' cm' : (cm / 100).toFixed(1) + ' m')

export function point(row: HTMLElement, direction: Bearing | null) {
  const arrow = row.firstChild as HTMLElement,
    range = row.querySelector<HTMLElement>('.range')!
  if (!direction) {
    if (arrow.className) {
      arrow.className = ''
      arrow.style.transform = ''
      arrow.removeAttribute('role')
      arrow.removeAttribute('aria-label')
      range.hidden = true
      range.textContent = ''
    }
    return
  }
  const {angle, label, cm, vertical} = direction
  const style = vertical ? 'bearing vertical' : 'bearing'
  if (arrow.className !== style) {
    arrow.className = style
    arrow.setAttribute('role', 'img')
    range.hidden = false
  }
  const turn = 'rotate(' + angle.toFixed(3) + 'rad)'
  if (arrow.style.transform !== turn) arrow.style.transform = turn
  if (arrow.getAttribute('aria-label') !== label) arrow.setAttribute('aria-label', label)
  const text = distance(cm)
  if (range.textContent !== text) range.textContent = text
}

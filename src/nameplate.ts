import * as T from 'three'

export interface NameplateView {
  camera: T.Camera
  player: {pos: T.Vector3}
  title: string
  badge: string
  on: boolean
}

const top = new T.Vector3()
export function createNameplate(account: Pick<Node, 'textContent'>) {
  const plate = document.createElement('div'),
    name = document.createElement('span')
  plate.id = 'nameplate'
  plate.className = 'tag'
  plate.setAttribute('aria-hidden', 'true')
  plate.append(name)
  plate.append(document.querySelector('#support .supporter')!.cloneNode(true))
  let owned = false,
    tried = false,
    shown = false,
    gone: ReturnType<typeof setTimeout> | 0 = 0
  const own = () => account.textContent!.replace(/^(Playing as|Guest ·) /, '')
  const wear = () => plate.classList.toggle('badged', owned || tried)
  return {
    get name() {
      return own()
    },
    supporter(on: boolean) {
      owned = on
      wear()
    },
    preview(on: boolean) {
      tried = on
      wear()
    },
    update({camera, player, title, badge, on}: NameplateView) {
      if (!on && !shown && !plate.isConnected) return
      const text = on ? own() : ''
      if (text && name.textContent !== text) name.textContent = text
      const show = on && !!text
      if (show !== shown) {
        shown = show
        if (show) {
          clearTimeout(gone)
          gone = 0
          if (!plate.isConnected) document.querySelector('#shade')!.after(plate)
        } else if (plate.isConnected && !gone)
          gone = setTimeout(() => {
            plate.remove()
            gone = 0
          }, 300)
        plate.classList.toggle('on', show)
      }
      if (!show) return
      if (plate.dataset.title !== title) plate.dataset.title = title
      if (plate.dataset.badge !== badge) plate.dataset.badge = badge
      top.copy(player.pos)
      top.y += 0.0078
      top.project(camera)
      const x = T.MathUtils.clamp(((top.x + 1) / 2) * innerWidth, 70, innerWidth - 100),
        y = Math.max(66, ((1 - top.y) / 2) * innerHeight)
      plate.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`
    },
    dispose() {
      shown = false
      clearTimeout(gone)
      plate.remove()
    },
  }
}

export type Nameplate = ReturnType<typeof createNameplate>

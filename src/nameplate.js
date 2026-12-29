// Your name over your own spider in My spider, worn the way the others in the kitchen read it.
import * as T from 'three'

const top = new T.Vector3()
export function createNameplate(account) {
  const plate = document.createElement('div'), name = document.createElement('span')
  plate.id = 'nameplate'
  plate.className = 'tag'
  plate.setAttribute('aria-hidden', 'true')
  plate.append(name)
  plate.append(document.querySelector('#support .supporter').cloneNode(true))
  let owned = false, tried = false, gone = 0
  const own = () => account.textContent.replace(/^(Playing as|Guest ·) /, '')
  const wear = () => plate.classList.toggle('badged', owned || tried)
  return {
    get name() { return own() },
    supporter(on) { owned = on; wear() },
    preview(on) { tried = on; wear() },
    // The room supplies the name. Without one nobody else can see it, so there is nothing to show.
    update({camera, player, title, badge, on}) {
      const text = own()
      if (text) name.textContent = text
      const show = on && !!text
      // It is only on the page while it can be seen, and a moment longer to fade.
      if (show) { clearTimeout(gone); gone = 0; if (!plate.isConnected) document.querySelector('#shade').after(plate) }
      else if (plate.isConnected && !gone) gone = setTimeout(() => { plate.remove(); gone = 0 }, 300)
      plate.classList.toggle('on', show)
      if (!show) return
      plate.dataset.title = title
      plate.dataset.badge = badge
      top.copy(player.pos); top.y += .0078
      top.project(camera)
      // Stay on the screen, clear of the corner buttons, however close the view comes.
      const x = T.MathUtils.clamp((top.x + 1) / 2 * innerWidth, 70, innerWidth - 100), y = Math.max(66, (1 - top.y) / 2 * innerHeight)
      plate.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`
    },
    dispose() { clearTimeout(gone); plate.remove() }
  }
}

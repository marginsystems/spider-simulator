// @ts-nocheck
export function createNews(meter, make = () => document.createElement('span')) {
  const list = []
  return {
    push(text, sound) {
      list.push({text, sound})
    },
    step(on) {
      if (!on || !list.length || meter.querySelector('span')) return
      const first = list[0],
        flash = make()
      flash.textContent = first.text
      flash.setAttribute('role', 'status')
      flash.className = 'reward'
      flash.onanimationend = () => {
        flash.remove()
        list.shift()
      }
      meter.append(flash)
      first.sound?.()
      first.sound = null
    },
  }
}

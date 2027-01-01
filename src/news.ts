interface Meter extends Pick<ParentNode, 'append'> {
  querySelector(selector: string): Element | null
}
interface Message {
  text: string
  sound?: (() => void) | null
}

export function createNews(meter: Meter, make: () => HTMLElement = () => document.createElement('span')) {
  const list: Message[] = []
  return {
    push(text: string, sound?: () => void) {
      list.push({text, sound})
    },
    step(on: boolean) {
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

export type News = ReturnType<typeof createNews>

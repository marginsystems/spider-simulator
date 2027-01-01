import test from 'node:test'
import assert from 'node:assert/strict'
import {createNews} from '../src/news.ts'

type Flash = Pick<HTMLElement, 'setAttribute' | 'remove'> & Partial<Pick<HTMLElement, 'textContent' | 'onanimationend'>>

function table() {
  let inside: Flash | null = null
  const meter = {
    querySelector: () => inside as HTMLElement | null,
    append(e: string | Node) {
      inside = e as HTMLElement
    },
  }
  const span = () => {
    const e: Flash = {
      setAttribute() {},
      remove() {
        if (inside === e) inside = null
      },
    }
    return e as HTMLElement
  }
  return {
    meter,
    span,
    get shown() {
      return inside?.textContent ?? ''
    },
    end() {
      ;(inside!.onanimationend as (() => void) | null)?.()
    },
    level() {
      inside?.remove()
      const e = span()
      e.textContent = 'Level 3'
      e.onanimationend = () => e.remove()
      inside = e
    },
  }
}

test('messages wait for each other, and for the hunt to go on', () => {
  const t = table(),
    news = createNews(t.meter, t.span)
  news.push('Day 2')
  news.push('Daily hunt')
  news.step(false)
  assert.equal(t.shown, '')
  news.step(true)
  news.step(true)
  assert.equal(t.shown, 'Day 2')
  t.end()
  assert.equal(t.shown, '')
  news.step(true)
  assert.equal(t.shown, 'Daily hunt')
  t.end()
  news.step(true)
  assert.equal(t.shown, '')
})
test('a new level goes first and loses nothing, and the sound comes once', () => {
  const t = table(),
    heard: string[] = [],
    news = createNews(t.meter, t.span)
  t.level()
  news.push('Day 2', () => heard.push('star'))
  news.step(true)
  assert.equal(t.shown, 'Level 3')
  assert.deepEqual(heard, [])
  t.end()
  news.step(true)
  assert.equal(t.shown, 'Day 2')
  t.level()
  news.step(true)
  assert.equal(t.shown, 'Level 3')
  t.end()
  news.step(true)
  assert.equal(t.shown, 'Day 2')
  t.end()
  news.step(true)
  assert.equal(t.shown, '')
  assert.deepEqual(heard, ['star'])
})

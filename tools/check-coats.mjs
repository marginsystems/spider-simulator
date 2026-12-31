// Exercise real saves and inputs against the packaged game, without debug hooks.
import assert from 'node:assert/strict'
import {arcade} from './arcade.js'

export async function checkCoats(page, url) {
  const at = screen => page.waitForSelector('body[data-screen=' + screen + ']')
  await page.goto(url, {waitUntil: 'commit'})
  await page.waitForSelector('#collection:enabled', {timeout: 120000})
  await page.click('#collection')
  await at('coats')
  assert.equal(await page.textContent('#species'), 'Zebra spider')
  assert.equal(await page.locator('#swatches .locked').count(), 15)
  await page.keyboard.press('ArrowUp')
  assert.equal(await page.textContent('#species'), 'Wildfire')
  assert.match(await page.textContent('#tip'), /3 hits/)
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.textContent('#species'), 'Moonveil')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.textContent('#species'), 'Sun crown')
  assert.match(await page.textContent('#task'), /Play on 7 days/)
  for (const [key, edge] of [['ArrowLeft', 'last'], ['ArrowUp', 'last'], ['ArrowRight', 'first'], ['ArrowDown', 'first']]) {
    await page.click('#original')
    await page.keyboard.press(key)
    assert.equal(await page.locator('#swatches button:' + edge + '-child:focus[aria-pressed=true]').count(), 1, key)
  }
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.textContent('#species'), 'Green jumper')
  await page.click('#choose')
  assert.equal(await page.textContent('#choose'), 'Tracking')
  await page.keyboard.press('Escape')
  await at('menu')
  // Seed at the start of the round. Menu animation can consume random numbers while Playwright waits to click.
  await page.locator('#play').evaluate(button => button.addEventListener('click', () => {
    let seed = 5945
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  }, {once: true, capture: true}))
  await page.click('#play')
  await at('play')
  // Let the live table seat its first fly and let the camera turn to it
  // before the spider starts walking. Moving cancels that initial turn.
  await page.waitForFunction(() => document.querySelector('#prey').style.getPropertyValue('--o') === '1')
  await page.evaluate(() => new Promise(done => {
    let frames = 0
    const settle = () => ++frames >= 45 ? done() : requestAnimationFrame(settle)
    requestAnimationFrame(settle)
  }))
  await page.keyboard.down('Shift')
  await page.keyboard.down('KeyW')
  // Stop on the frame that shows the cue. Walking through a slow automation
  // round trip can put the fly behind the spider before Space reaches it.
  await page.waitForFunction(() => {
    if (!document.querySelector('#prey.close') || !document.querySelector('#hint.on')?.textContent.startsWith('Close enough')) return false
    dispatchEvent(new KeyboardEvent('keyup', {code: 'KeyW', bubbles: true}))
    return true
  })
  await page.keyboard.down('Space')
  await page.keyboard.up('KeyW') // also release the physical key in Playwright
  await page.keyboard.up('Shift')
  await page.waitForFunction(() => document.querySelector('#labTitle').textContent === 'Locked on', null, {timeout: 5000}).catch(async e => {
    console.error('Aim:', await page.textContent('#hint'), await page.textContent('#lab'))
    throw e
  })
  assert.equal(await page.locator('#prey').evaluate(el => el.style.getPropertyValue('--o')), '1')
  await page.keyboard.up('Space')
  await page.waitForSelector('#tracker.won')
  assert.match(await page.textContent('#tracker'), /Zebra spider/)
  await page.keyboard.press('KeyC')
  await at('coats')
  assert.equal(await page.textContent('#choose'), 'Wear coat')
  await page.click('#choose')
  assert.equal(await page.textContent('#choose'), 'Wearing')
  await page.click('#return')
  await at('pause')
  // The same first fly pays for a point. Reassigning it leaves the timed score alone.
  const points = await page.textContent('#points')
  await page.keyboard.press('KeyK')
  await page.waitForSelector('#training[open]')
  assert.equal(await page.textContent('#rank'), 'Level 2')
  await page.click('#traits button:first-child')
  assert.equal(await page.textContent('#traits button:first-child span'), '1/3')
  await page.click('#refund')
  await page.click('#traits button:last-child')
  assert.equal(await page.textContent('#unused'), '0 skill points')
  await page.click('#peace')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#training', {state: 'hidden'})
  assert.equal(await page.textContent('#points'), points)
  await page.click('#play')
  await at('play')
  await page.waitForSelector('#tracker:not(.won)')
  assert.match(await page.textContent('#tracker'), /Land 5 jumps/)
  // The first catch made this a day of play. The pause says what the next one brings, and the start screen says it again when that day has come.
  await page.evaluate(() => document.querySelector('#pause').click())
  await at('pause')
  assert.equal(await page.textContent('#goals [data-goal=day] span'), 'Tomorrow: Moonveil coat')
  await page.evaluate(() => { const key = 'spider-journal-v1', save = JSON.parse(localStorage.getItem(key)); save.on--; localStorage.setItem(key, JSON.stringify(save)) })
  await page.addInitScript(arcade, [])
  await page.reload({waitUntil: 'commit'})
  await page.waitForSelector('#collection:enabled', {timeout: 120000})
  assert.equal(await page.textContent('#story'), 'Day 2: catch a fly for the Moonveil coat and +50\u00a0XP.')
  await page.click('#skills')
  assert.equal(await page.textContent('#traits button:last-child span'), '1/3')
  assert.equal(await page.getAttribute('#peace', 'aria-pressed'), 'true')
  await page.click('#skillsBack')
  await page.click('#collection')
  assert.match(await page.getAttribute('#swatches .equipped', 'aria-label'), /Zebra/)
  assert.equal(await page.textContent('#species'), 'Green jumper')
  // The green coat is a preview. Other players still see the equipped zebra.
  await page.waitForFunction(() => (window.shared?.[8] & 8) && window.shared[15] === 3)
  await page.click('#original')
  await page.click('#choose')
  await page.waitForFunction(() => !(window.shared[8] & 8))
  assert.equal(await page.locator('#swatches .equipped').count(), 0)
  await page.close()
}

export async function fitCoats(page) {
  await page.tap('#collection')
  await page.waitForSelector('#closet:not([inert])')
  await page.addStyleTag({content: '#closet{transition:none!important}'})
  for (const [width, height] of [[390, 844], [320, 568], [844, 390], [568, 320], [340, 213], [1024, 768], [1440, 900], [1366, 620], [760, 900]]) {
    await page.setViewportSize({width, height})
    const bad = await page.evaluate(() => {
      const hits = new Set(), start = document.querySelector('#swatches').getBoundingClientRect()
      for (const b of document.querySelectorAll('#swatches button')) {
        b.click()
        if (b.scrollWidth > b.clientWidth + 1) hits.add('label on ' + b.title)
        if (innerHeight >= 541 && Math.abs(document.querySelector('#swatches').getBoundingClientRect().top - start.top) > 1) hits.add('moving grid')
        for (const e of document.querySelectorAll('#closet button,#species,#task,#tip')) {
          const r = e.getBoundingClientRect()
          if (r.top < 0 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) hits.add(e.id || 'swatch')
        }
      }
      return [...hits]
    })
    assert.deepEqual(bad, [], 'Coats at ' + width + ' by ' + height)
  }
  await page.tap('#return')
  // Reserve the touch targets under even the longest unlock message.
  for (const [width, height] of [[390, 844], [320, 568], [844, 390], [667, 331], [568, 320]]) {
    await page.setViewportSize({width, height})
    const overlaps = await page.evaluate(() => {
      const $ = s => document.querySelector(s)
      const tracker = $('#tracker')
      document.body.dataset.screen = 'play'
      tracker.hidden = false
      tracker.querySelector('span').innerHTML = $('#worn').innerHTML
      tracker.querySelector('strong').textContent = 'New coat · Hairy-legged jumper'
      tracker.querySelector('small').textContent = 'Pause to wear it'
      const a = tracker.getBoundingClientRect()
      const hits = ['#stick', '#leap', '#eyes'].filter(k => {
        const b = $(k).getBoundingClientRect()
        return Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)
      })
      tracker.hidden = true
      document.body.dataset.screen = 'menu'
      return hits
    })
    assert.deepEqual(overlaps, [], 'Coat reward at ' + width + ' by ' + height)
  }
  await page.setViewportSize({width: 844, height: 390})
}

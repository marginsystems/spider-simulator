// My spider against the packaged game: the panel, its keys, and what is left of the window for the animal.
import assert from 'node:assert/strict'

export async function checkSpider(page, url) {
  const at = screen => page.waitForSelector('body[data-screen=' + screen + ']')
  const focus = () => page.evaluate(() => document.activeElement.id)
  await page.addInitScript(() => {
    if (localStorage.getItem('spider-journal-v1')) return
    const day = Math.floor(Date.now() / 86400000)
    localStorage.setItem('spider-journal-v1', JSON.stringify({stats: {catches: 56, air: 6, hits: 3, wins: 1, rescues: 1, liveWins: 0, days: 1}, training: [4], title: 0, day, progress: 1, spar: 0}))
  })
  await page.goto(url, {waitUntil: 'commit'})
  await page.waitForSelector('#mySpider:enabled', {timeout: 120000})
  assert.equal(await page.evaluate(() => document.querySelector('#journal').inert), true, 'closed, nothing in it takes the focus')
  await page.click('#mySpider')
  await at('spider')
  assert.deepEqual(await page.evaluate(() => [document.querySelector('#journal').inert, document.querySelector('#menu').inert]), [false, true])
  assert.equal(await focus(), 'journalBack')
  await page.click('#petEdit')
  await page.fill('#petName', 'Juniper')
  await page.click('#markings button:last-child')
  await page.press('#petName', 'Enter')
  await page.waitForSelector('#naming', {state: 'hidden'})
  assert.equal(await page.textContent('#petEdit strong'), 'Juniper')
  await page.click('#petNest')
  assert.equal(await page.textContent('#nestTitle span'), 'Juniper’s')
  assert.equal(await page.locator('.nestList strong').count(), 3)
  await page.click('.nestTray button[aria-label=Dewdrop]')
  await page.click('.nestWeb button:first-of-type')
  await page.waitForFunction(() => document.querySelector('.nestHelp').textContent.includes('Dewdrop hung'))
  await page.keyboard.press('Escape')
  await page.waitForSelector('#silkNest', {state: 'hidden'})
  await at('spider')
  // Tab goes round what can be seen, and nothing behind this screen.
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab')
    assert.ok(await page.evaluate(() => { const at = document.activeElement; return at === document.body || !!at.closest('#journal,#corner') }), 'Tab went to #' + await focus())
  }
  await page.focus('#journalBack')
  // An offer to save the spider waits behind it too.
  await page.evaluate(() => { document.querySelector('#guestSave').hidden = false })
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#guestSave')).visibility === 'hidden', null, {timeout: 5000})
  await page.evaluate(() => { document.querySelector('#guestSave').hidden = true })
  assert.equal(await page.textContent('#records div:nth-child(1)'), '56Catches')
  assert.equal(await page.textContent('#records div:nth-child(3)'), '1Win')
  assert.equal(await page.textContent('#titleCount'), '3 of 8')
  assert.match(await page.textContent('#prize'), /Regular title at 3 daily hunts\. Next hunt in (\d+ h( \d+ min)?|\d+ min)\./)
  // A save from before the days were counted. It was written today, so today counts already.
  assert.deepEqual(await page.evaluate(() => [...['#dayName', '#dayGift', '#week li.done'].map(k => document.querySelector(k).textContent), document.querySelectorAll('#week li.next').length]), ['Day 1', 'Today ✓', '1Start', 0])
  assert.match(await page.textContent('#dayHint'), /^Tomorrow: the Moonveil coat and \+50\u00a0XP\. Every day/)
  // Its name is over it, and nowhere else.
  await page.evaluate(() => { document.querySelector('#journalAccount').textContent = 'Playing as Pip' })
  await page.waitForSelector('#nameplate.on')
  assert.equal(await page.textContent('#nameplate>span:not(.supporter)'), 'Pip')
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#nameplate .supporter')).opacity), '0', 'no badge without buying or trying one')
  await page.click('#titles button:first-child')
  await page.waitForSelector('#nameplate[data-title=Pouncer]')
  // Its words are dark, so it has to stay bright under the mouse.
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#titles button:first-child:hover')).backgroundColor === 'rgb(255, 246, 230)', null, {timeout: 5000})
  assert.equal(await page.getAttribute('#titles button:first-child', 'aria-pressed'), 'true')
  assert.equal(await page.textContent('#titleHint'), 'Showing Pouncer. Press it again to take it off.')
  // A photo of it, saved by the game itself here. Its keys stay with the picture, and the focus comes back.
  await page.click('#snap')
  await page.waitForSelector('#photo[open]')
  assert.equal(await focus(), 'printSave')
  assert.equal(await page.getAttribute('#print', 'alt'), 'Pip, Pouncer, Original coat  ·  Level 1')
  assert.deepEqual(await page.evaluate(() => [document.querySelector('#print').naturalWidth, document.querySelector('#print').naturalHeight]), [1200, 1500])
  assert.equal(await page.isVisible('#printShare'), false, 'a computer saves it')
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#printSave')])
  assert.equal(file.suggestedFilename(), 'my-spider.jpg')
  await page.waitForFunction(() => document.querySelector('#photo p').textContent === 'Saved to your downloads.')
  await page.keyboard.press('KeyJ')
  assert.equal(await page.evaluate(() => document.querySelector('#photo').open), true)
  await page.keyboard.press('Escape')
  await page.waitForSelector('#photo:not([open])', {state: 'attached'})
  await at('spider')
  assert.equal(await focus(), 'snap')
  // Enter presses the button it is on. It must never start a round from here.
  await page.mouse.click(700, 200)
  await page.keyboard.press('Enter')
  await at('spider')
  // Coats opened from here comes back here, and Escape leaves for the menu.
  await page.click('#journalCoats')
  await at('coats')
  await page.keyboard.press('Escape')
  await at('spider')
  await page.keyboard.press('Escape')
  await at('menu')
  assert.equal(await focus(), 'mySpider')
  await page.waitForSelector('#nameplate', {state: 'detached'})
  await page.keyboard.press('KeyJ')
  await at('spider')
  await page.keyboard.press('KeyJ')
  await at('menu')
  // In a round it pauses first, and closing goes back to the pause.
  await page.click('#play')
  await at('play')
  await page.keyboard.press('KeyJ')
  await at('spider')
  await page.click('#journalBack')
  await at('pause')
  await page.waitForSelector('#nameplate', {state: 'detached', timeout: 5000})
  await page.press('#nestShortcut', 'Space')
  await page.waitForSelector('#silkNest[open]')
  assert.equal(await page.textContent('.nestBack'), 'Back')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#silkNest', {state: 'hidden'})
  await at('pause')
  await page.click('#play')
  await at('play')
  await page.keyboard.press('KeyN')
  await page.waitForSelector('#silkNest[open]')
  assert.equal(await page.textContent('.nestBack'), 'Resume')
  await page.click('.nestBack')
  await at('play')
  await page.keyboard.press('KeyN')
  await page.waitForSelector('#silkNest[open]')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#silkNest', {state: 'hidden'})
  await at('pause')
  // Two saved finds. A returning player can start with the newest one,
  // rename the spider, or cancel a drag without losing a hanging piece.
  await page.evaluate(() => localStorage.setItem('spider-nest-v1', JSON.stringify({wins:[1,1,0], places:[1], fresh:[2,6]})))
  await page.reload({waitUntil: 'commit'})
  await page.waitForSelector('#mySpider:enabled', {timeout: 120000})
  await page.click('#mySpider')
  assert.equal(await page.getAttribute('#titles button:first-child', 'aria-pressed'), 'true')
  assert.equal(await page.textContent('#petEdit strong'), 'Juniper')
  await page.keyboard.press('KeyN')
  await page.waitForSelector('#silkNest[open]')
  const selected = '.nestTray button[aria-pressed=true]'
  assert.match(await page.getAttribute(selected, 'aria-label'), /Sugar crystal, new/)
  await page.click('.nestEdit')
  await page.fill('#petName', 'Hazel')
  await page.click('#nameSave')
  await page.waitForFunction(() => document.querySelector('#nestTitle span').textContent === 'Hazel’s')
  assert.match(await page.getAttribute(selected, 'aria-label'), /Sugar crystal, new/)
  const knots = page.locator('.nestKnot')
  await page.locator(selected).dragTo(knots.nth(1))
  await page.waitForFunction(() => document.querySelector('.nestHelp').textContent.includes('Sugar crystal hung'))
  assert.equal(await page.locator('.nestTray .new').count(), 1)
  await knots.first().dragTo(knots.nth(1))
  await page.waitForFunction(() => document.querySelector('.nestHelp').textContent.includes('swapped'))
  assert.match(await knots.first().getAttribute('aria-label'), /Put away Sugar crystal/)
  assert.match(await knots.nth(1).getAttribute('aria-label'), /Put away Dewdrop/)
  await knots.nth(1).dragTo(page.locator('.nestHost'))
  assert.match(await knots.nth(1).getAttribute('aria-label'), /Put away Dewdrop/)
  await page.click('.nestHost')
  assert.equal(await page.textContent('.nestHelp'), 'Hazel waves back!')
  await page.press('.nestTray .new', 'Enter')
  await knots.nth(2).press('Enter')
  await page.waitForSelector('.nestTray .new', {state:'detached'})
  assert.match(await knots.nth(2).getAttribute('aria-label'), /Put away Blue feather/)
  await page.click('#silkNest .nestBack')
  await page.close()
}

// The Supporter badge and the photo, with a page around the game that answers like the arcade. Nothing is bought.
export async function checkBadge(page, url) {
  await page.addInitScript(() => { if (window !== parent) window.OWA = {realtime: {session: () => new Promise(() => {})}} })
  await page.route('**/arcade-frame', route => route.fulfill({contentType: 'text/html', body: `<body style="margin:0"><script>
    window.asked = []; window.answer = {ok: true, owned: false}; window.pictures = []
    addEventListener('message', e => { const d = e.data; if (d?.owa !== 'picture') return; if (d.action === 'status') return window.awake && setTimeout(() => e.source.postMessage({owa: 'picture', id: d.id, save: true, share: false}, '*'), 700); pictures.push([d.action, d.data.byteLength > 1000, [...new Uint8Array(d.data, 0, 3)]]); e.source.postMessage({owa: 'picture', id: d.id, result: 'done'}, '*') })
    addEventListener('message', e => { if (e.data?.owa !== 'game-purchase') return; asked.push(e.data.action); e.source.postMessage({...e.data, ...answer}, '*') })
  </script><iframe src="${url}" style="border:0;width:100vw;height:100vh"></iframe>`}))
  await page.goto(new URL('/arcade-frame', url).href, {waitUntil: 'commit'})
  const game = await (await page.waitForSelector('iframe')).contentFrame()
  await game.waitForSelector('#mySpider:enabled', {timeout: 120000})
  await game.evaluate(() => { document.querySelector('#journalAccount').textContent = 'Playing as Pip' })
  await game.click('#mySpider')
  await game.waitForSelector('#nameplate.on')
  const glow = want => game.waitForFunction(want => { const badge = document.querySelector('#nameplate.on .supporter'); return badge && getComputedStyle(badge).opacity === want }, want, {timeout: 5000})
  const says = () => game.textContent('#support p')
  await game.click('#tryBadge')
  await glow('1')
  assert.equal(await game.getAttribute('#tryBadge', 'aria-pressed'), 'true')
  assert.match(await says(), /^Only you can see this preview/)
  // It goes along to Coats and back, and ends with the screen.
  await game.click('#journalCoats')
  await game.waitForSelector('body[data-screen=coats]')
  await game.click('#return')
  await glow('1')
  await game.click('#journalBack')
  await game.click('#mySpider')
  await glow('0')
  assert.equal(await game.getAttribute('#tryBadge', 'aria-pressed'), 'false')
  await game.click('#tryBadge')
  await glow('1')
  await game.click('#tryBadge')
  await glow('0')
  assert.deepEqual(await page.evaluate(() => window.asked), ['status', 'status'], 'a preview asks for nothing')
  // Bought: the badge stays, and the offer goes.
  await page.evaluate(() => { window.answer = {ok: true, owned: true} })
  await game.click('#getBadge')
  await glow('1')
  await game.waitForFunction(() => ['#tryBadge', '#getBadge'].every(b => getComputedStyle(document.querySelector(b)).visibility === 'hidden'), null, {timeout: 5000})
  assert.match(await says(), /^Badge active/)
  // The frame may not download anything. The page around it gets the picture, also when it says so only after the shot.
  await game.click('#journalBack')
  await page.evaluate(() => { window.awake = true })
  await game.evaluate(() => { document.querySelector('#mySpider').click(); document.querySelector('#snap').click() })
  await game.waitForSelector('#photo[open]')
  assert.match(await game.getAttribute('#print', 'alt'), /^Pip, .*Supporter$/)
  await game.click('#printSave')
  await game.waitForFunction(() => document.querySelector('#photo p').textContent === 'Saved to your downloads.', null, {timeout: 5000})
  assert.deepEqual(await page.evaluate(() => window.pictures), [['save', true, [255, 216, 255]]])
  await page.close()
}

export async function fitSpider(page) {
  await page.tap('#mySpider')
  await page.waitForSelector('#journal:not([inert])')
  await page.tap('#petEdit')
  await page.tap('#suggestName')
  const suggested = await page.inputValue('#petName')
  assert.ok(suggested)
  await page.tap('#markings button:nth-child(2)')
  await page.tap('#nameSave')
  await page.tap('#petNest')
  assert.equal(await page.textContent('#nestTitle span'), suggested + '’s')
  // A call or an interrupted gesture must leave both the tray and the
  // hanging pieces alone. The next ordinary tap still selects the drop.
  const hand = await page.context().newCDPSession(page)
  const [drop, knot] = await page.evaluate(() => ['.nestTray button', '.nestKnot'].map(selector => {
    const r = document.querySelector(selector).getBoundingClientRect()
    return {x:r.x + r.width / 2, y:r.y + r.height / 2, id:1}
  }))
  await hand.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[drop]})
  await hand.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[knot]})
  await page.waitForSelector('.nestKnot.target')
  await hand.send('Input.dispatchTouchEvent', {type:'touchCancel', touchPoints:[]})
  await hand.detach()
  await page.waitForSelector('.nestCarry', {state:'hidden'})
  assert.equal(await page.locator('.nestKnot.filled,.nestKnot.target,.nestTray [aria-pressed=true]').count(), 0)
  await page.tap('.nestTray button[aria-label=Dewdrop]')
  await page.tap('.nestWeb button:first-of-type')
  await page.waitForFunction(() => document.querySelector('.nestHelp').textContent.includes('Dewdrop hung'))
  await page.tap('#silkNest .nestBack')
  await page.tap('#petEdit')
  await page.fill('#petName', '')
  await page.tap('#nameSave')
  await page.evaluate(() => document.querySelector('#titles button:enabled')?.click())
  await page.addStyleTag({content: '#journal,#support,#photo,#snap{transition:none!important}'})
  // The longest of everything: a full name, a high level, and the badge on offer.
  await page.evaluate(() => {
    document.querySelector('#journalAccount').textContent = 'Playing as WWWWWWWWWWWWWWWWWWWWWWWW'
    document.querySelector('#standing').textContent = 'Level 10 ★12  ·  500 XP to ★13'
    document.querySelector('#identity').textContent = 'Hairy-legged jumper'
    for (const b of ['#support', '#tryBadge', '#getBadge']) document.querySelector(b).hidden = false
  })
  for (const [width, height] of [[390, 844], [320, 568], [844, 390], [568, 320], [366, 229], [340, 213], [1024, 768], [1280, 720], [1440, 900], [1366, 620], [760, 900], [1720, 970]]) {
    await page.setViewportSize({width, height})
    const bad = await page.evaluate(() => {
      const $ = s => document.querySelector(s), box = s => $(s).getBoundingClientRect(), out = [], panel = box('#journal'), ledger = $('#ledger')
      for (const id of ['#journal', '#journalBack', '#journalCoats', '#journalHeading']) {
        const r = box(id)
        if (r.top < 0 || r.left < 0 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) out.push(id + ' is outside')
      }
      if (box('#journalHeading').right > box('#journalCoats').left) out.push('heading under the buttons')
      if (box('#journalBack').right > panel.right + .5) out.push('Back sticks out of its column')
      // Trying the badge on changes the words, but never moves what is below them.
      const [offered, tried] = ['Show this badge above your name in multiplayer. One-time purchase, cosmetic only.', 'Only you can see this preview. Buy it once to show it in multiplayer. Cosmetic only.'].map(text => { $('#support p').textContent = text; return Math.round(box('#support p').height) })
      if (offered !== tried) out.push('a preview moves the page: ' + offered + ' px of words, then ' + tried)
      if (box('#getBadge').right > box('#ledger').right + .5) out.push('the badge offer does not fit')
      if (ledger.scrollWidth > ledger.clientWidth) out.push('scrolls sideways: ' + [...ledger.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > box('#ledger').right + .5).map(e => e.id || e.textContent))
      for (const e of document.querySelectorAll('#titles strong,#titles small,#routes span,#records div,#week li,#week li span')) if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') out.push('cut off: ' + e.textContent)
      const upright = innerWidth <= innerHeight, left = upright ? panel.top / innerHeight : 1 - panel.right / innerWidth
      if (left < .42) out.push('only ' + left.toFixed(2) + ' of the window is left for the spider')
      ledger.scrollTop = 1e5
      if (box('#journalFoot').bottom > box('#ledger').bottom + .5) out.push('the end cannot be reached')
      ledger.scrollTop = 0
      return out
    })
    assert.deepEqual(bad, [], 'My spider at ' + width + ' by ' + height)
    // The name hangs over the middle of the animal, so it tells where that is: in the space the words leave.
    await page.waitForFunction(() => {
      const a = document.querySelector('#nameplate.on')?.getBoundingClientRect(), p = document.querySelector('#journal'), upright = innerWidth < innerHeight
      const free = upright ? p.offsetTop / innerHeight : 1 - (p.offsetLeft + p.offsetWidth) / innerWidth, x = a && (a.left + a.right) / 2 / innerWidth
      const still = Math.abs(x - window.plate?.x) < 2e-4
      window.plate = {x, bottom: a?.bottom / innerHeight, free}
      return a && still && (upright ? Math.abs(x - .5) < .05 && a.bottom / innerHeight < free * .75 : x > 1 - free * .85 && x < 1 - free * .15)
    }, null, {timeout: 15000}).catch(async () => assert.fail('the spider is not in the free space at ' + width + ' by ' + height + ': ' + JSON.stringify(await page.evaluate(() => window.plate))))
    // The badge hangs above the name and a title. It keeps clear of the buttons in the corner, and of the edge.
    const badge = await page.evaluate(() => {
      const plate = document.querySelector('#nameplate').getBoundingClientRect(), b = document.querySelector('#nameplate .supporter'), buttons = ['#snap', '#sound'].map(k => { const r = document.querySelector(k).getBoundingClientRect(); return [r.left, r.bottom] })
      const middle = (plate.left + plate.right) / 2, top = plate.bottom - parseFloat(getComputedStyle(b).bottom) - b.offsetHeight
      return {top, right: middle + b.offsetWidth / 2, buttons}
    })
    assert.ok(badge.top >= 0 && badge.buttons.every(([left, bottom]) => badge.right <= left || badge.top >= bottom), 'the badge is in the way at ' + width + ' by ' + height + ': ' + JSON.stringify(badge))
    // The print with everything it can offer, and its longest line.
    const print = await page.evaluate(() => {
      const $ = s => document.querySelector(s), out = [], panel = $('#photo')
      $('#printSave').hidden = $('#printShare').hidden = false; $('#photo p').textContent = 'That did not work. Hold a finger on the picture to save it.'
      panel.showModal()
      const around = panel.getBoundingClientRect(), picture = $('#print').getBoundingClientRect()
      if (around.top < 0 || around.left < 0 || around.right > innerWidth || around.bottom > innerHeight) out.push('outside the window')
      for (const id of ['#print', '#printSave', '#printShare', '#printBack', '#photo p']) { const r = $(id).getBoundingClientRect(); if (r.left < around.left + 6 || r.right > around.right - 6 || r.top < around.top + 6 || r.bottom > around.bottom - 6) out.push(id + ' sticks out') }
      if (Math.abs(picture.width / picture.height - .8) > .01) out.push('the picture is squeezed'); if (picture.height < innerHeight * .5 && picture.width < innerWidth * .8) out.push('the picture is small')
      if (around.width > picture.width + 170) out.push('empty beside the picture')
      panel.close(); return out
    })
    assert.deepEqual(print, [], 'the photo at ' + width + ' by ' + height)
  }
  await page.tap('#journalBack')
  await page.setViewportSize({width: 844, height: 390})
}

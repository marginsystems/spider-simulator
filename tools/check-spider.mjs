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
  assert.match(await page.textContent('#prize'), /Moonveil coat at 3 daily hunts\. Next hunt in (\d+ h( \d+ min)?|\d+ min)\./)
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
  await page.reload({waitUntil: 'commit'})
  await page.waitForSelector('#mySpider:enabled', {timeout: 120000})
  await page.click('#mySpider')
  assert.equal(await page.getAttribute('#titles button:first-child', 'aria-pressed'), 'true')
  await page.close()
}

// The Supporter badge, with a page around the game that answers like the arcade. Nothing is bought.
export async function checkBadge(page, url) {
  await page.addInitScript(() => { if (window !== parent) window.OWA = {realtime: {session: () => new Promise(() => {})}} })
  await page.route('**/arcade-frame', route => route.fulfill({contentType: 'text/html', body: `<body style="margin:0"><script>
    window.asked = []; window.answer = {ok: true, owned: false}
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
  await page.close()
}

export async function fitSpider(page) {
  await page.tap('#mySpider')
  await page.waitForSelector('#journal:not([inert])')
  await page.evaluate(() => document.querySelector('#titles button:enabled')?.click())
  await page.addStyleTag({content: '#journal,#support{transition:none!important}'})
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
      for (const e of document.querySelectorAll('#titles strong,#titles small,#routes span,#records div')) if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') out.push('cut off: ' + e.textContent)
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
      window.plate = {x, bottom: a?.bottom / innerHeight, free}
      return a && (upright ? Math.abs(x - .5) < .05 && a.bottom / innerHeight < free * .75 : x > 1 - free * .85 && x < 1 - free * .15)
    }, null, {timeout: 15000}).catch(async () => assert.fail('the spider is not in the free space at ' + width + ' by ' + height + ': ' + JSON.stringify(await page.evaluate(() => window.plate))))
    // The badge hangs above the name and a title. It keeps clear of the sound button, and of the edge.
    const badge = await page.evaluate(() => {
      const plate = document.querySelector('#nameplate').getBoundingClientRect(), b = document.querySelector('#nameplate .supporter'), sound = document.querySelector('#sound').getBoundingClientRect()
      const middle = (plate.left + plate.right) / 2, top = plate.bottom - parseFloat(getComputedStyle(b).bottom) - b.offsetHeight
      return {top, right: middle + b.offsetWidth / 2, sound: [sound.left, sound.bottom]}
    })
    assert.ok(badge.top >= 0 && (badge.right <= badge.sound[0] || badge.top >= badge.sound[1]), 'the badge is in the way at ' + width + ' by ' + height + ': ' + JSON.stringify(badge))
  }
  await page.tap('#journalBack')
  await page.setViewportSize({width: 844, height: 390})
}

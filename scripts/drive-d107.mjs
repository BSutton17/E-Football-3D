// D107: new defensive fronts. FRONTS=a,b,c: the defense the computer lines up each huddle (top camera at
// pre-snap). BROWSE=1: as the LB caller, open "All defenses" and shoot the book.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  if (process.env.BROWSE) {
    await page.waitForFunction(() => {
      const s = window.__runner?.state
      if (!s || s.phase !== 'huddle') return false
      if (s.awaitingCall !== 'defense') { if (s.sit.possession === 0) { s.sit.possession = 1; window.__recall() } return false }
      return true
    }, null, { timeout: 240000, polling: 100 })
    await wait(700)
    await shot('def-cards')
    await page.locator('.pc-foot .btn', { hasText: 'All' }).click()
    await wait(700)
    await shot('def-browse')
    await page.evaluate(() => document.querySelector('.pc-browse, .pc-list, .pc-grid')?.scrollBy(0, 600))
    await wait(400)
    await shot('def-browse-2')
    return
  }
  // The human LB calls the defense: hand the ball to the computer in each huddle, then call the front.
  for (const id of (process.env.FRONTS ?? 'c34cover3,goalZone,bear46Cover3,dimeQuarters').split(',')) {
    await page.waitForFunction((id) => {
      const s = window.__runner?.state
      if (!s) return false
      if (s.phase === 'presnap' && s.play?.call.defense === id) return true
      if (s.phase === 'huddle') {
        if (s.awaitingCall !== 'defense') { if (s.sit.possession === 0) { s.sit.possession = 1 } ; if (id.startsWith('goal')) Object.assign(s.sit, { down: 1, distance: 2, yardLine: 98 }); window.__recall(); return false }
        window.__call('defense', id)
      }
      return false
    }, id, { timeout: 240000, polling: 50 })
    await wait(900)
    await shot('front-' + id)
    await page.waitForFunction(() => window.__runner?.state.phase !== 'presnap', null, { timeout: 120000 })
  }
}

// Run 2 checks: click-to-hike, the power bar and click-to-throw (QB); presnap movement, Ready and the
// countdown (defense).
export async function run(page, { name, shot, wait }) {
  const role = process.env.ROLE ?? 'qb'
  const desktop = name === 'desktop'
  if (role === 'qb') {
    await page.waitForSelector('.pc-card', { timeout: 60000 })
    await wait(300)
    await shot('qb-playcall')
    await page.locator('.pc-card', { hasText: 'Slant-Flat' }).first().click()
    await wait(900)
    await shot('qb-presnap')
    if (desktop) await page.mouse.click(640, 300)
    else await page.locator('[data-touch=hike]').tap()
    await wait(1700)
    await shot('qb-dropback')
    if (desktop) {
      await page.mouse.down()
      await page.mouse.up()
    } else await page.locator('[data-touch=action]').tap()
    await wait(600)
    await shot('qb-throw')
    await wait(2500)
    await shot('qb-after')
    return
  }
  if (role === 'wr') {
    // Needs &dev=1 (window.__runner). Wait for the first scrimmage play.
    await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play?.special === '' }, null, { timeout: 90000 })
    await wait(500)
    await shot('wr-presnap')
    await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 30000 })
    await wait(1200)
    await shot('wr-live')
    await page.waitForFunction(() => window.__runner.state.phase === 'dead', null, { timeout: 30000 })
    await wait(400)
    await shot('wr-result')
    return
  }
  if (role === 'def') {
    await page.waitForSelector('.ready-btn', { timeout: 60000 })
    await wait(400)
    await shot('def-presnap')
    if (desktop) {
      await page.keyboard.down('KeyD')
      await wait(700)
      await page.keyboard.up('KeyD')
    }
    await wait(300)
    await shot('def-moved')
    await page.locator('.ready-btn').click()
    await wait(600)
    await shot('def-countdown')
    await wait(3200)
    await shot('def-live')
    await wait(2000)
    await shot('def-later')
  }
}

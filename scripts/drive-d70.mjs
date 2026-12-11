// D70: a numbered throw led to a receiver in stride. Binds Q to receiver 1, calls a pass, hikes, throws.
export async function run(page, { shot, wait }) {
  await page.evaluate(() => {
    const k = 'efb3d.settings.v1'
    const cur = JSON.parse(localStorage.getItem(k) || '{}')
    localStorage.setItem(k, JSON.stringify({ ...cur, keybinds: { ...(cur.keybinds || {}), pass1: ['KeyQ', ''] }, keybindsVersion: 4 }))
  })
  await page.reload()
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'huddle' && s.awaitingCall === 'offense' }, null, { timeout: 240000 })
  await wait(800)
  await page.locator('.pc-kind', { hasText: /PASS/ }).first().click()
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play && s.play.receivers.length > 0 }, null, { timeout: 60000 })
  await wait(600)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase === 'live' && s.time - s.play.snapT > 1.6 }, null, { timeout: 30000 })
  await page.keyboard.press('KeyQ')
  await wait(500)
  await shot('a-flight')
  await page.waitForFunction(() => window.__runner.state.ball.state !== 'air', null, { timeout: 10000 })
  console.log(await page.evaluate(() => { const s = window.__runner.state; return s.ball.state + ' ' + (s.play.result || '') }))
  await shot('b-catch')
}

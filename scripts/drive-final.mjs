// Fast-forward a short game to the final whistle and shoot the final screen (both tabs) and the pause card.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => window.__runner?.state?.phase === 'presnap', null, { timeout: 60000 })
  // Pause first, to see "your game" mid-game, after a few minutes of play.
  await page.evaluate(() => { const r = window.__runner; r.paused = false; for (let i = 0; i < 60 * 240; i++) r.update(1 / 60) })
  await page.keyboard.press('Escape')
  await wait(500)
  await shot('pause')
  await page.keyboard.press('Escape')
  await page.evaluate(() => { const r = window.__runner; r.paused = false; for (let i = 0; i < 60 * 60 * 30 && r.state.phase !== 'over'; i++) r.update(1 / 60) })
  await wait(800)
  await shot('final')
  await page.locator('.tab', { hasText: 'Leaders' }).click()
  await wait(300)
  await shot('leaders')
}

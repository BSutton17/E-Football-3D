// Pause during a game and call a timeout from the menu.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => window.__runner?.state?.phase === 'presnap', null, { timeout: 60000 })
  await page.evaluate(() => { const r = window.__runner; r.paused = false; for (let i = 0; i < 60 * 40; i++) r.update(1 / 60) })
  await page.keyboard.press('Escape')
  await wait(500)
  await shot('pause')
  const before = await page.evaluate(() => [window.__runner.state.timeouts.join(','), window.__runner.state.sit.clock.toFixed(1), window.__runner.state.phase])
  await page.locator('.btn', { hasText: 'Call timeout' }).click()
  await wait(400)
  const after = await page.evaluate(() => [window.__runner.state.timeouts.join(','), window.__runner.state.sit.clock.toFixed(1), window.__runner.state.queuedTimeout])
  console.log('TIMEOUT', JSON.stringify(before), '->', JSON.stringify(after))
  await shot('after')
}

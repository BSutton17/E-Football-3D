// Title screen → Kick off (straight into the saved matchup).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForSelector('.next-game', { timeout: 30000 })
  await wait(2500)
  await shot('title')
  await page.locator('.next-game .btn.primary').click()
  await page.waitForFunction(() => window.__runner?.state?.phase === 'presnap' || window.__runner?.state?.phase === 'live', null, { timeout: 60000 })
  console.log('GAME', await page.evaluate(() => window.__runner.state.teams.map((t) => t.abbr).join(' v ')))
  await wait(1500)
  await shot('game')
}

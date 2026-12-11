// Team select → positions → kickoff, then the first scrimmage presnap.
export async function run(page, { name, shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForSelector('.team-select', { timeout: 30000 })
  await wait(300)
  await page.locator('.ts-team[title="Philadelphia Eagles"]').click()
  await page.locator('.ts-team[title="Dallas Cowboys"]').click()
  await wait(200)
  await shot('teams')
  await page.locator('.btn.primary', { hasText: 'Next' }).click()
  await wait(300)
  await shot('positions')
  await page.locator('.btn.primary', { hasText: 'Kick off' }).click()
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play?.special === '' }, null, { timeout: 90000 })
  await wait(800)
  await shot('game')
}

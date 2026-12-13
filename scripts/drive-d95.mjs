// D95: the phone-assist switches in Settings → Gameplay (no query), and in a game (?start=game&dev=1&off=WR)
// the toasts after a catch and at the whistle: only the catch and the result now.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  if (!page.url().includes('start=game')) {
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByRole('button', { name: /gameplay/i }).click()
    await wait(300)
    await shot('settings')
    return
  }
  await page.waitForFunction(() => !!window.__runner?.state, null, { timeout: 120000 })
  // Play until a completed pass, then shoot just after the catch and at the whistle.
  await page.waitForFunction(() => {
    const s = window.__runner.state
    if (s.phase === 'presnap' && document.querySelector('.ready-btn')) document.querySelector('.ready-btn').click()
    return s.phase === 'live' && !s.play?.special && s.play?.catcher >= 0
  }, null, { timeout: 300000, polling: 50 })
  await wait(500)
  await shot('caught')
  await page.waitForFunction(() => window.__runner.state.phase !== 'live', null, { timeout: 30000, polling: 50 })
  await wait(700)
  await shot('whistle')
  console.log('toasts', await page.evaluate(() => [...document.querySelectorAll('.toast, .toasts *')].map((e) => e.textContent).slice(0, 8).join(' | ')))
}

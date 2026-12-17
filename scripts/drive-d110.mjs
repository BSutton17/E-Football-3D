// D110: as the QB, the radar shows each receiver's throw number in his circle. Shoots the pre-snap radar
// and one a moment after the hike (opened big on a phone).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => {
    const s = window.__runner?.state
    if (!s) return false
    if (s.phase === 'huddle' && s.awaitingCall === 'offense') window.__call('offense', 'slantFlat')
    const me = s.players[s.humanId]
    return s.phase === 'presnap' && !s.play?.special && me?.ai.tag === 'QB'
  }, null, { timeout: 240000, polling: 100 })
  await wait(1200)
  await shot('qb-presnap')
  const touch = await page.evaluate(() => 'ontouchstart' in window)
  if (touch) {
    await page.locator('.radar').dispatchEvent('pointerdown')
    await wait(300)
    await shot('qb-presnap-big')
    await page.locator('.radar').dispatchEvent('pointerdown')
  }
  await page.keyboard.press('Enter')
  await wait(1100)
  await shot('qb-dropback')
}

// D92a: phones run where they please. As a receiver with the stick untouched, he must not move after the
// snap (no autopilot). Then a pass in the air is pointed at him (dev hook) and the catch-spot hint shows.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => !!window.__runner?.state, null, { timeout: 120000 })
  await page.waitForFunction(() => {
    const s = window.__runner.state
    if (s.phase === 'presnap' && document.querySelector('.ready-btn')) document.querySelector('.ready-btn').click()
    return s.phase === 'live' && !s.play?.special
  }, null, { timeout: 300000, polling: 50 })
  const at = await page.evaluate(() => { const s = window.__runner.state; const me = s.players[s.humanId]; return { x: me.x, z: me.z, tag: me.ai.tag } })
  await wait(1200)
  const moved = await page.evaluate((a) => { const s = window.__runner.state; const me = s.players[s.humanId]; return Math.hypot(me.x - a.x, me.z - a.z) }, at)
  console.log(`${at.tag}: moved ${moved.toFixed(2)} yd in 1.2 s after the snap with the stick untouched`)
  await shot('idle')
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase === 'live' && s.ball.state === 'air' && !s.play?.special }, null, { timeout: 300000, polling: 30 })
  const before = await page.evaluate(() => document.querySelector('.assist-hint')?.textContent ?? '(none)')
  await page.evaluate(() => { const s = window.__runner.state; s.ball.intended = s.humanId })
  await wait(250)
  const after = await page.evaluate(() => document.querySelector('.assist-hint')?.textContent ?? '(none)')
  console.log(`hint for a pass to someone else: ${before}; once it's to me: ${after}`)
  await shot('mine')
}

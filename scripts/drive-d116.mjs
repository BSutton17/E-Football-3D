// D116: as the QB, after a run play the scoreboard counts the runoff down in real time; hiking quickly
// keeps the clock where it shows (no jump). Shoots the scoreboard just before and just after the hike.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const presnap = () => page.waitForFunction(() => {
    const s = window.__runner?.state
    if (!s) return false
    if (s.phase === 'huddle' && s.awaitingCall === 'offense') window.__call('offense', 'izSingle')
    return s.phase === 'presnap' && !s.play?.special && s.players[s.humanId]?.ai.tag === 'QB'
  }, null, { timeout: 240000, polling: 100 })
  await presnap()
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.__runner.state.phase === 'huddle' || window.__runner.state.phase === 'dead', null, { timeout: 60000 })
  await presnap()
  const before = await page.evaluate(() => ({ shown: window.__runner.state.clockShow, target: window.__runner.state.sit.clock }))
  await shot('before-hike')
  await page.keyboard.press('Enter')
  await wait(250)
  const after = await page.evaluate(() => ({ clock: window.__runner.state.sit.clock, phase: window.__runner.state.phase }))
  console.log('CLOCK', JSON.stringify({ before, after }))
  await shot('after-hike')
}

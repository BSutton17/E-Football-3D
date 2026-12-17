// D118: an instant replay. The human (LB) plays defense; when the first scrimmage play ends, it's marked a
// big play (dev: replay.pending) so the replay of its real recorded frames shows without waiting for a
// touchdown. Shoots the replay twice, then skips it (Enter) and shoots the game carrying on.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => {
    const r = window.__runner
    const s = r?.state
    if (!s || !s.play || s.play.special || s.phase !== 'dead' || r.replay.frames.length < 60) return false
    if (!r.replay.pending && !r.replaying) r.replay.pending = 'Touchdown'
    return true
  }, null, { timeout: 240000, polling: 16 })
  await page.waitForFunction(() => window.__runner.replaying, null, { timeout: 20000, polling: 50 })
  await wait(1200)
  await shot('replay-1')
  await wait(1500)
  await shot('replay-2')
  await page.keyboard.press('Enter')
  await wait(500)
  console.log('AFTER', await page.evaluate(() => JSON.stringify({ replaying: window.__runner.replaying, phase: window.__runner.state.phase })))
  await shot('after-skip')
}

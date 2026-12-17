// D115: an onside kick. Before the opening kickoff, the game is set (dev) to late in the 4th with the
// kicking team down 7 and no timeouts, so the coach goes onside. Shoots the alignment and the hop.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => {
    const s = window.__runner?.state
    if (!s || s.pending?.kind !== 'kickoff') return false
    const k = s.pending.team
    s.sit.quarter = 4
    s.sit.clock = 50
    s.sit.score[k] = 10
    s.sit.score[1 - k] = 17
    s.timeouts[k] = 0
    return true
  }, null, { timeout: 120000, polling: 16 })
  await page.waitForFunction(() => window.__runner.state.play?.special === 'onside' && window.__runner.state.phase === 'presnap', null, { timeout: 60000, polling: 50 })
  await wait(400)
  await shot('onside-lineup')
  await page.waitForFunction(() => { const s = window.__runner.state; return s.play?.hops >= 1 && s.ball.y > 1.5 }, null, { timeout: 60000, polling: 16 })
  await shot('onside-hop')
  await page.waitForFunction(() => !!window.__runner.state.play?.result, null, { timeout: 60000, polling: 50 })
  await wait(300)
  await shot('onside-result')
}

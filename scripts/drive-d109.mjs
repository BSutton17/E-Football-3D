// D109: a computer punt (4th & 15 at its own 30); the human is the returner. Shoots the punt in the
// air (the return team setting up its wall) and the return a beat after the catch. HUMAN_PUNTS=1: the
// human's team punts instead (he covers; the computer returns it).
export async function run(page, { shot, wait }) {
  const kicker = process.env.HUMAN_PUNTS ? 0 : 1
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction((kicker) => {
    const s = window.__runner?.state
    if (!s) return false
    if (s.phase === 'presnap' && s.play?.special === 'punt') return true
    // The 4th-down call is made as the dead ball turns into the huddle: set it up in the dead ball.
    if (s.phase === 'dead' && !s.pending && s.play && !s.play.special) Object.assign(s.sit, { possession: kicker, down: 4, distance: 15, yardLine: 30 })
    return false
  }, kicker, { timeout: 240000, polling: 100 })
  await page.waitForFunction(() => window.__runner.state.ball.state === 'air', null, { timeout: 30000 })
  await wait(2200)
  await shot('punt-air')
  await page.waitForFunction(() => window.__runner.state.ball.state === 'held' || window.__runner.state.phase !== 'live', null, { timeout: 20000 })
  if (kicker === 1) {
    await page.keyboard.down('KeyW')
    await page.keyboard.down('ShiftLeft')
    await wait(900)
    await shot('punt-return')
    await page.keyboard.up('KeyW')
    await page.keyboard.up('ShiftLeft')
  } else {
    await wait(1200)
    await shot('punt-return-ai')
  }
  console.log('RESULT', await page.evaluate(() => { const p = window.__runner.state.play; return JSON.stringify({ out: p.kickOutcome, reason: p.reason }) }))
}

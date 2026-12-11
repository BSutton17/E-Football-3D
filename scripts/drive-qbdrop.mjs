// The AI QB's drop and throw, and the kickoff return blocking, from the dev side camera
// (?cam=side&dev=1). Used for D45/D46.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  // Opening kickoff: the return team blocking after the catch.
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.play?.special === 'kickoff' && s.ball.state === 'held' && s.players[s.ball.carrier].team !== s.sit.possession }, null, { timeout: 90000 })
  await wait(700)
  await shot('ko-blocking')
  await wait(700)
  await shot('ko-blocking2')
  // A pass play with the computer QB: the drop, then the throw.
  for (let tries = 0; tries < 12; tries++) {
    await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'live' && s.play && !s.play.special }, null, { timeout: 120000 })
    const isPass = await page.evaluate(() => { const s = window.__runner.state; const qb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB'); return !!qb && qb.ai.role === 'qb' && !qb.human })
    if (isPass) {
      await wait(450)
      await shot('qb-drop')
      const thrown = await page.waitForFunction(() => { const s = window.__runner.state; const qb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB'); return (qb && qb.move === 'throw' && qb.moveT > 0.12) || s.phase !== 'live' }, null, { timeout: 15000, polling: 16 }).then(() => true, () => false)
      if (thrown) await shot('qb-throw')
      await wait(250)
      await shot('qb-release')
      return
    }
    await page.waitForFunction(() => window.__runner.state.phase !== 'live', null, { timeout: 60000 })
  }
}

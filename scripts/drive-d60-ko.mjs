// D60: can the human move on a kickoff while the ball is in the air? Holds W through the kick and logs
// his position; shots mid-flight (the shrinking landing circle) and after.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.play?.special === 'kickoff' }, null, { timeout: 240000 })
  await page.mouse.click(400, 300)
  await page.keyboard.down('KeyW')
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase === 'live' && s.ball.state === 'air' }, null, { timeout: 60000 })
  for (let i = 0; i < 6; i++) {
    const r = await page.evaluate(() => {
      const s = window.__runner.state
      const me = s.players[s.humanId]
      return { phase: s.phase, ball: s.ball.state, tag: me?.ai.tag, x: me && +me.x.toFixed(2), z: me && +me.z.toFixed(2), v: me && +Math.hypot(me.vx, me.vz).toFixed(2), humanId: s.humanId }
    })
    console.log('ko', JSON.stringify(r))
    if (i === 1) await shot('ko-air')
    await wait(400)
  }
  await page.keyboard.up('KeyW')
  await shot('ko-after')
}

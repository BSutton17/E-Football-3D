// D91: phone assists. Plays as a receiver (or a defender with &def=) and shoots the view while a pass is
// in the air (the view should be on the ball, with the assist's hint) and once a runner has the ball.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => !!window.__runner?.state, null, { timeout: 120000 })
  await page.waitForFunction(() => {
    const s = window.__runner.state
    if (s.phase === 'presnap' && document.querySelector('.ready-btn')) document.querySelector('.ready-btn').click()
    return s.phase === 'live' && !s.play?.special && s.ball.state === 'air' && s.ball.airT > 0.45
  }, null, { timeout: 300000, polling: 50 })
  console.log('air', await page.evaluate(() => { const s = window.__runner.state; const me = s.players[s.humanId]; return me.ai.tag + ' tracking=' + me.tracking }))
  await shot('air')
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase !== 'live' || s.ball.state !== 'air' }, null, { timeout: 30000 })
  await wait(400)
  await shot('after')
}

// D73: the play-action fake moves the ball-carrier arrow to the back, then back to the QB. Human on
// defense; forces the computer offense into PA Shot. Use &cam=side.
export async function run(page, { shot, wait }) {
  await page.waitForFunction(() => {
    const s = window.__runner?.state
    if (s && s.phase === 'huddle' && s.nextCall && s.players[s.humanId].team !== s.sit.possession) s.nextCall.offense = 'paBoot'
    return s && s.phase === 'presnap' && s.play && s.play.call.offense === 'paBoot'
  }, null, { timeout: 240000, polling: 50 })
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase === 'live' && s.time - s.play.snapT > 1.05 }, null, { timeout: 30000, polling: 16 })
  const who = () => page.evaluate(() => { const s = window.__runner.state; const p = s.players[window.__markerId]; return (p ? p.pos + ' #' + p.num : 'none') + ' at ' + (s.time - s.play.snapT).toFixed(2) + 's, ball with ' + s.players[s.ball.carrier]?.pos })
  console.log('fake:', await who())
  await shot('a-fake')
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase !== 'live' || s.time - s.play.snapT > 2.0 }, null, { timeout: 30000, polling: 16 })
  console.log('later:', await who())
  await shot('b-qb')
}

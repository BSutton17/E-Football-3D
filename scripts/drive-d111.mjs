// D111: the ball badge. As soon as a scrimmage play is live with the human's team on offense, the ball is
// put in his hands (dev), and the shot shows the badge while he carries it (on a phone: left of the
// action buttons).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => {
    const s = window.__runner?.state
    if (!s || s.phase !== 'live' || s.play?.special) return false
    const me = s.players[s.humanId]
    if (!me || me.team !== s.sit.possession || s.ball.state !== 'held') return false
    const t = s.time - s.play.snapT
    if (t < 0.6) return false
    s.ball.carrier = me.id
    s.play.carrier = me.id
    s.play.handedOff = true
    return true
  }, null, { timeout: 240000, polling: 50 })
  await page.keyboard.down('KeyW')
  await wait(Number(process.env.WAIT ?? 500))
  await shot('carrying')
  await page.keyboard.up('KeyW')
}

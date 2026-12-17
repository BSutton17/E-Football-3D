// D113: the computer QB's fake count, seen by the human running back. The fake is forced as soon as the
// presnap starts (dev: fakeAt), and once it fires the clap is held 2 s (dev: gestT) so the shot
// catches it; the clap itself is the game's own.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => {
    const s = window.__runner?.state
    if (!s || s.phase !== 'presnap' || s.play?.special || s.timer < 2.6 || s.players[s.humanId]?.team !== s.sit.possession || s.phaseT < 0.2) return false
    s.play.fakeAt = s.timer - 0.05
    return true
  }, null, { timeout: 240000, polling: 50 }).catch(async (e) => {
    console.log('WAIT1', await page.evaluate(() => { const s = window.__runner?.state; return s && JSON.stringify({ ph: s.phase, t: s.timer, pt: s.phaseT, sp: s.play?.special, aw: s.awaitingCall }) }))
    throw e
  })
  await page.waitForFunction(() => {
    const s = window.__runner?.state
    const qb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')
    if (!qb || qb.ai.gest !== 3) return false
    qb.ai.gestT = 2
    // The human (a back, beside or behind the QB) looks at him.
    const me = s.players[s.humanId]
    window.__input.yaw = Math.atan2(qb.x - me.x, qb.z - me.z)
    return true
  }, null, { timeout: 20000, polling: 16 })
  await wait(400)
  await shot('fake-count')
}

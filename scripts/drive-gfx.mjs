// Graphics before/after (task #30): waits for a scrimmage pre-snap with everyone set, hides the dev
// readout, and shoots one frame. VIEW=dance instead shoots the human's player dancing up close (D119).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.addStyleTag({ content: '.dev { display: none !important; }' })
  if (process.env.VIEW === 'dance') {
    await page.waitForFunction(() => {
      const r = window.__runner
      const s = r?.state
      if (!s || !s.play || s.play.special || s.phase !== 'dead' || s.phaseT < 0.5) return false
      const me = s.players[s.humanId]
      if (!me || me.downT > 0) return false
      r.replay.pending = ''
      window.__celebrate(me.id)
      s.celebration.choices = [8, 1, 2, 3]
      return true
    }, null, { timeout: 240000, polling: 16 })
    await page.keyboard.press('Digit1')
    await page.waitForFunction(() => window.__runner.state.celebration?.crew.every((m) => m.at >= 0), null, { timeout: 15000 }).catch(() => {})
    await page.evaluate(() => { window.__runner.state.celebration.t = 1.3 })
    await wait(300)
    await shot('view')
    return
  }
  await page.waitForFunction(() => {
    const s = window.__runner?.state
    return !!s && s.phase === 'presnap' && !!s.play && !s.play.special && s.phaseT > 2.5
  }, null, { timeout: 240000, polling: 50 })
  await shot('view')
}

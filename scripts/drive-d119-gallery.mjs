// D119: every dance, one shot each (the human's own player is the hero; the dance is switched by hand).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => {
    const r = window.__runner
    const s = r?.state
    if (!s || !s.play || s.play.special || s.phase !== 'dead' || s.phaseT < 0.5) return false
    const me = s.players[s.humanId]
    if (!me || me.downT > 0) return false
    r.replay.pending = ''
    window.__celebrate(me.id)
    s.celebration.crew = []
    s.celebration.dance = 0
    return true
  }, null, { timeout: 240000, polling: 16 })
  const only = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : [...Array(18).keys()]
  for (const d of only) {
    await page.evaluate((d) => {
      const c = window.__runner.state.celebration
      c.dance = d
      c.t = 0.2
    }, d)
    await wait(Number(process.env.AT ?? 1100))
    await shot('dance-' + String(d).padStart(2, '0'))
  }
}

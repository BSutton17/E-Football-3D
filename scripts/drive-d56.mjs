// D56: the radar with the play sheet in it (top right): before the snap and during the play, on
// offense and on defense. Needs &dev=1.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const seen = new Set()
  for (let n = 0; n < 2; n++) {
    await page.waitForFunction((done) => {
      const s = window.__runner?.state; const me = s && s.players[s.humanId]
      if (!s || s.phase !== 'presnap' || s.play?.special !== '' || !me) return false
      return !done.includes(me.team === s.sit.possession ? 'off' : 'def')
    }, [...seen], { timeout: 240000 })
    const side = await page.evaluate(() => { const s = window.__runner.state; return s.players[s.humanId].team === s.sit.possession ? 'off' : 'def' })
    seen.add(side)
    await wait(1200)
    await shot(side + '-presnap')
    await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 60000 })
    await wait(1500)
    await shot(side + '-live')
  }
}

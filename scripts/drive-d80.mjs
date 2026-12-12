// D80: tackle looks (run with &cam=follow&dev=1). Waits for made tackles, logs the look the sim picked,
// and shoots each one three times: at the whistle, mid-fall and down. On desktop it keeps going until it
// has a gang tackle (held) and a side or spin fall; the phone takes two tackles.
export async function run(page, { name, shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const phone = name !== 'desktop'
  const seen = new Set()
  // Run as WR/CB (the coach calls every play) and press Ready in the pre-snap so plays come quickly.
  await page.waitForFunction(() => !!window.__runner?.state, null, { timeout: 120000 })
  await page.evaluate(() => {
    setInterval(() => {
      const s = window.__runner.state
      if (s.phase !== 'presnap' || s.readyIds.includes(s.humanId)) return
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter' }))
      setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter', key: 'Enter' })), 40)
    }, 300)
  })
  for (let n = 0, tries = 0; n < (phone ? 2 : 4) && tries < 14; tries++) {
    await page.waitForFunction(() => window.__runner?.state?.phase === 'live', null, { timeout: 240000 })
    await page.waitForFunction(() => window.__runner.state.phase !== 'live', null, { polling: 'raf', timeout: 60000 })
    const r = await page.evaluate(() => {
      const s = window.__runner.state
      const c = s.players[s.play.carrier]
      const pile = s.players.filter((p) => p.onField && p.downT > 0 && c && p.team !== c.team).map((p) => p.downLook)
      return { result: s.play.result, look: c?.downLook, side: c?.downSide, delay: c?.downDelay, fall: c?.fall, pile }
    })
    console.log('whistle', JSON.stringify(r))
    if (r.result !== 'tackle' && r.result !== 'sack') continue
    // Desktop: after two tackles, only take looks we haven't shot yet.
    if (!phone && n >= 2 && seen.has(r.look)) continue
    seen.add(r.look)
    await shot(`t${n}-${r.look}-a`)
    await wait(r.look === 'held' ? 350 : 120)
    await shot(`t${n}-${r.look}-b`)
    await wait(450)
    await shot(`t${n}-${r.look}-c`)
    n++
  }
  console.log('looks shot:', [...seen].join(', '))
}

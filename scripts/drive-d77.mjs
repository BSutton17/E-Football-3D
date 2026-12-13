// D77/D89: zone alignment against trips. Our team (human LB) is on defense; forces Flood (Gun Trips) against
// Cover 3 (or COVER=cover6 / cover9 in the environment) and shoots the presnap alignment and the drops 1.2 s after the snap (use &cam=top).
const COVER = process.env.COVER || 'cover3'
export async function run(page, { name, shot, wait }) {
  const phone = name !== 'desktop'
  await page.waitForFunction(() => !!window.__runner?.state, null, { timeout: 120000 })
  await page.evaluate(() => { const s = window.__runner.state; if (s.pending?.kind === 'kickoff') s.pending.team = s.players[s.humanId]?.team ?? 0 })
  for (let n = 0; n < 4000; n++) {
    const st = await page.evaluate((cov) => {
      const s = window.__runner.state
      const me = s.players[s.humanId]
      const d = me && me.team !== s.sit.possession
      if (s.phase === 'huddle' && s.nextCall && d) { s.nextCall.offense = 'flood'; s.nextCall.defense = cov }
      if (s.phase === 'presnap' && d && s.play?.call.offense === 'flood' && s.play.call.defense === cov) return 'ready'
      return s.phase + ':' + s.awaitingCall
    }, COVER)
    if (st === 'ready') break
    if (st === 'huddle:defense') await page.locator('.pcard').first().click({ timeout: 2000 }).catch(() => {})
    await wait(50)
  }
  console.log(await page.evaluate(() => {
    const s = window.__runner.state
    const bx = s.sit.ballX
    return s.players.filter((p) => p.onField && p.team !== s.sit.possession && p.ai.role === 'zone').map((p) => `${p.ai.tag} x${(p.x - bx).toFixed(1)} -> ${p.ai.zoneKind} x${(p.ai.zoneX - bx).toFixed(1)}`).join(' | ')
  }))
  await wait(600)
  await shot('presnap')
  const ready = page.locator('.ready-btn')
  if (await ready.count()) await (phone ? ready.first().tap() : ready.first().click()).catch(() => {})
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase === 'live' && s.time - s.play.snapT > 1.3 }, null, { timeout: 60000 })
  await shot('drops')
}

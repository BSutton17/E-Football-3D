// D99: full rosters and kicks. ROSTER=1 (with ?start=pick): open your team's roster screen. Otherwise
// (?start=game&dev=1&off=QB&home=CIN&away=BUF): make the home team receive the opening kickoff and show
// that the human plays the real kick returner, not the QB; then the first snap, back at QB.
export async function run(page, { name, shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  if (process.env.ROSTER) {
    await page.waitForSelector('.team-select', { timeout: 60000 })
    await page.locator('.ts-matchup .btn', { hasText: 'roster' }).first().click()
    await page.waitForSelector('.roster-view')
    await wait(400)
    console.log(name, 'roster rows', await page.locator('.rv-pos li').count(), await page.locator('.rv-count').innerText())
    await shot('roster')
    return
  }
  await page.waitForFunction(() => !!window.__runner?.state, null, { timeout: 60000 })
  await page.evaluate(() => {
    const s = window.__runner.state
    const h = s.humans[0]
    if (s.pending && s.pending.kind === 'kickoff') s.pending.team = 1 - h.team
  })
  await page.waitForFunction(() => { const s = window.__runner.state; return s.play?.special === 'kickoff' && s.phase === 'live' }, null, { timeout: 60000 })
  const who = await page.evaluate(() => {
    const s = window.__runner.state
    const me = s.players[s.humanId]
    const qb = s.players[s.humans[0].offId]
    return { me: me?.name, tag: me?.ai.tag, pos: me?.pos, num: me?.num, qb: qb.name, qbOnField: qb.onField }
  })
  console.log(name, 'kickoff', JSON.stringify(who))
  await wait(900)
  await shot('kickoff')
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase === 'dead' && s.play?.special === 'kickoff' }, null, { timeout: 30000 })
  await wait(600)
  await shot('after')
  await page.waitForSelector('.pcard', { timeout: 60000 })
  await page.locator('.pc-three .pcard').first().click()
  await page.waitForFunction(() => window.__runner.state.phase === 'presnap', null, { timeout: 30000 })
  console.log(name, 'snap', await page.evaluate(() => { const s = window.__runner.state; const me = s.players[s.humanId]; return `${me.name} ${me.ai.tag}` }))
  await wait(1000)
  await shot('presnap')
}

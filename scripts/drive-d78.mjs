// D78: the end-of-quarter and halftime screens. Use short quarters (&qs=15). Presses Ready / picks plays to
// move things along, shoots END OF Q1 and HALFTIME, then skips halftime with a click/tap.
export async function run(page, { name, shot, wait }) {
  const phone = name !== 'desktop'
  await page.waitForFunction(() => !!window.__runner?.state, null, { timeout: 120000 })
  const until = async (want) => {
    for (let n = 0; n < 6000; n++) {
      const st = await page.evaluate((w) => {
        const s = window.__runner.state
        if (s.periodBreak?.kind === w) return 'yes'
        return s.phase + ':' + s.awaitingCall
      }, want)
      if (st === 'yes') return
      if (st === 'huddle:offense' || st === 'huddle:defense') await page.locator('.pcard').first().click({ timeout: 2000 }).catch(() => {})
      else if (st.startsWith('presnap')) {
        const ready = page.locator('.ready-btn')
        if (await ready.count()) await (phone ? ready.first().tap() : ready.first().click()).catch(() => {})
      }
      await wait(80)
    }
    throw new Error('no ' + want + ' break')
  }
  await until('quarter')
  await wait(700)
  await shot('end-q1')
  await until('halftime')
  await wait(2200)
  await shot('halftime')
  if (phone) await page.locator('.period-break').tap()
  else await page.locator('.period-break').click()
  await wait(400)
  console.log('after skip:', await page.evaluate(() => { const s = window.__runner.state; return `break ${JSON.stringify(s.periodBreak ?? null)} phase ${s.phase} q ${s.sit.quarter}` }))
}

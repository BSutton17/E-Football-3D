// Play-call screen + pre-snap play card. ROLE=qb | def | wr (needs &dev=1 for wr).
export async function run(page, ctx) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 400)))
  try {
    await drive(page, ctx)
  } catch (e) {
    await ctx.shot('fail')
    const st = await page.evaluate(() => { const s = window.__runner?.state; return s ? { phase: s.phase, await: s.awaitingCall, sp: s.play?.special, poss: s.sit.possession } : null })
    console.log('FAILED', String(e).slice(0, 200), JSON.stringify(st))
  }
}

async function drive(page, { name, shot, wait }) {
  const role = process.env.ROLE ?? 'qb'
  if (role === 'qb' || role === 'def') {
    await page.waitForSelector('.pcard', { timeout: 90000 })
    await wait(400)
    await shot(role + '-call')
    if (name === 'desktop' || process.env.BROWSE) {
      await page.locator('.pc-foot .btn', { hasText: 'All' }).click()
      await wait(500)
      await shot(role + '-browse')
      await page.locator('.pc-foot .btn', { hasText: 'Back' }).click()
      await wait(200)
    }
    await page.locator('.pc-three .pcard').nth(1).click()
    await wait(1500)
    await shot(role + '-presnap')
    return
  }
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play?.special === '' }, null, { timeout: 90000 })
  await wait(600)
  await shot('wr-presnap')
}

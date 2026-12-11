// The QB's hard count: pick the first suggestion, double-click before the snap, then hike.
export async function run(page, { name, shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForSelector('.pcard', { timeout: 90000 })
  await page.locator('.pc-three .pcard').first().click()
  await wait(1500)
  await shot('hc-before')
  if (name === 'desktop') {
    await page.mouse.click(640, 300)
    await wait(90)
    await page.mouse.click(640, 300)
  } else {
    await page.locator('[data-touch=hike]').tap()
    await wait(90)
    await page.locator('[data-touch=hike]').tap()
  }
  await wait(700)
  await shot('hc-after')
  const st = await page.evaluate(() => { const s = window.__runner.state; return { phase: s.phase, hc: s.play?.hardCounts, shown: s.players.filter((p) => p.onField && p.ai.showT > 0).length, msgs: s.events.slice(-4).map((e) => e.text) } })
  console.log('STATE', JSON.stringify(st))
}

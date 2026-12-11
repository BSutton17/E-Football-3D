// D60: the handoff and a tackle, close up (run with &cam=follow&dev=1).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  let runs = 0
  for (let n = 0; n < 8 && runs < 1; n++) {
    await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'live' && !s.play.special }, null, { timeout: 240000 })
    const isRun = await page.evaluate(() => window.__runner.state.play.isRun)
    if (isRun) {
      runs++
      await wait(250)
      await shot('h-handoff')
      await wait(200)
      await shot('i-handoff2')
    }
    await page.waitForFunction(() => window.__runner.state.phase !== 'live', null, { timeout: 60000 })
    const r = await page.evaluate(() => window.__runner.state.play.result)
    if (r === 'tackle') {
      await wait(150)
      await shot(`j-tackle${n}`)
      await wait(400)
      await shot(`k-tackle-down${n}`)
    }
  }
}

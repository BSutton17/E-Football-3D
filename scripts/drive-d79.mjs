// D79: the scoreboard clock between plays (run as WR/CB so the coach calls). For two plays it samples
// the shown clock against the game clock from the whistle to the snap. On the first it waits (the clock
// should run down in real time); on the second it presses Ready (the clock should run fast to the snap).
export async function run(page, { name, shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const phone = name !== 'desktop'
  await page.waitForFunction(() => !!window.__runner?.state, null, { timeout: 120000 })
  const st = () => page.evaluate(() => {
    const s = window.__runner.state
    return { phase: s.phase, clock: +s.sit.clock.toFixed(1), shown: +(s.clockShow ?? s.sit.clock).toFixed(1), rc: s.readyCountdown, q: s.sit.quarter }
  })
  // Skip the opening kickoff and get to the first whistle of a scrimmage play.
  for (let i = 0; i < 2; i++) {
    await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 240000 })
    await page.waitForFunction(() => window.__runner.state.phase === 'dead', null, { timeout: 120000 })
  }
  for (const pressReady of [false, true]) {
    const t0 = Date.now()
    const log = []
    let shotTaken = false
    for (;;) {
      const s = await st()
      log.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s.phase} clock ${s.clock} shown ${s.shown}${s.rc ? ' (countdown)' : ''}`)
      if (s.phase === 'presnap' && pressReady && !s.rc) {
        const ready = page.locator('.ready-btn')
        if (await ready.count()) await (phone ? ready.first().tap({ timeout: 2000 }) : ready.first().click({ timeout: 2000 })).catch((e) => console.log('ready failed', String(e).slice(0, 120)))
      }
      if (s.phase === 'presnap' && !shotTaken && (s.rc || !pressReady)) {
        await shot(`${pressReady ? 'ready' : 'wait'}-presnap`)
        shotTaken = true
      }
      if (s.phase === 'live') break
      if (Date.now() - t0 > 60000) { log.push('timed out'); break }
      await wait(400)
    }
    console.log(pressReady ? 'WITH READY' : 'WAITING', '\n  ' + log.join('\n  '))
    await page.waitForFunction(() => window.__runner.state.phase === 'dead', null, { timeout: 120000 })
  }
}

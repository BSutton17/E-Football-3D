// D57: a tackle from the side (run with &cam=follow&dev=1): the fall, lying through the whistle, the
// ball on the turf with the runner, getting up.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  for (let n = 0; n < 2; n++) {
    await page.waitForFunction(() => window.__runner?.state?.phase === 'live', null, { timeout: 240000 })
    await page.waitForFunction(() => { const s = window.__runner.state; return s.phase !== 'live' }, null, { timeout: 60000 })
    const r = await page.evaluate(() => { const s = window.__runner.state; const c = s.players[s.play.carrier]; return { result: s.play.result, down: c?.downT, fall: c?.fall, by: s.play.tackler, ball: [s.ball.x, s.ball.y, s.ball.z].map((v) => +v.toFixed(2)), c: c ? [c.x, c.z].map((v) => +v.toFixed(2)) : null } })
    console.log('whistle', JSON.stringify(r))
    if (r.result !== 'tackle' && r.result !== 'sack') { n--; continue }
    await shot(`t${n}-a-whistle`)
    await wait(120)
    await shot(`t${n}-b-falling`)
    await wait(250)
    await shot(`t${n}-c-down`)
    const r2 = await page.evaluate(() => { const s = window.__runner.state; const c = s.players[s.play.carrier]; return { phase: s.phase, down: +c.downT.toFixed(2), ballY: +s.ball.y.toFixed(2) } })
    console.log('later', JSON.stringify(r2))
    await wait(500)
    await shot(`t${n}-d-rising`)
  }
}

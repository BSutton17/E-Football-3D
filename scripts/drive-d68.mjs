// D68: after the whistle. Shoots the coast-down, the walk and the huddles (human LB, who calls the
// defense, so the huddle waits on him). Run with &cam=follow or &cam=wide and &dev=1.
export async function run(page, { shot, wait }) {
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'live' && s.play && !s.play.special }, null, { timeout: 240000 })
  await page.waitForFunction(() => window.__runner.state.phase === 'dead', null, { timeout: 60000 })
  await wait(400)
  await shot('a-whistle')
  await wait(1100)
  await shot('b-1s5')
  await page.waitForFunction(() => window.__runner.state.phase === 'huddle', null, { timeout: 60000 })
  await wait(5000)
  console.log(await page.evaluate(() => { const s = window.__runner.state; return s.phase + ' moving ' + s.players.filter((p) => p.onField && Math.hypot(p.vx, p.vz) > 0.4).length }))
  await shot('c-huddle')
}

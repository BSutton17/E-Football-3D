// D60: stances and numbers before the snap (with a human on defense the computer waits 6–14 s), the
// handoff, a tackle, and field goals. Run with &cam=side (or &cam=follow) and &dev=1.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const st = () => page.evaluate(() => { const s = window.__runner.state; return { phase: s.phase, sp: s.play?.special, timer: +s.timer.toFixed(1), off: s.play?.call.offense, poss: s.sit.possession } })
  // A scrimmage down with the offense waiting on the snap.
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play && !s.play.special && s.timer > 4 }, null, { timeout: 240000 })
  await wait(1800)
  console.log('presnap', JSON.stringify(await st()))
  await shot('a-presnap-loose')
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase === 'presnap' && s.timer < 1.2 }, null, { timeout: 30000 })
  await shot('b-presnap-set')
  await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 30000 })
  await wait(350)
  console.log('snap', JSON.stringify(await st()))
  await shot('c-snap')
  await wait(350)
  await shot('d-snap2')
  // A field goal or extra point.
  await page.waitForFunction(() => { const s = window.__runner.state; return (s.play?.special === 'fg' || s.play?.special === 'xp') && s.phase === 'presnap' }, null, { timeout: 400000 })
  await shot('e-fg-presnap')
  await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 30000 })
  await page.waitForFunction(() => { const s = window.__runner.state; return s.time - s.play.snapT > 1.05 }, null, { timeout: 30000 })
  await shot('f-fg-approach')
  await page.waitForFunction(() => { const s = window.__runner.state; return s.play.kickT >= 0 }, null, { timeout: 30000 })
  await wait(60)
  await shot('g-fg-kick')
}

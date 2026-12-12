// D84: uniforms. Waits for the first pre-snap of a scrimmage play and shoots it (run with &cam=side).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => !!window.__runner?.state, null, { timeout: 120000 })
  for (let i = 0; i < 2; i++) await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 240000 })
  await page.waitForFunction(() => window.__runner.state.phase === 'presnap' && window.__runner.state.phaseT > 1.2, null, { timeout: 240000 })
  console.log('uniforms', await page.evaluate(() => window.__runner.state.teams.map((t) => t.abbr + ':' + t.uniform).join(' ')))
  await shot('presnap')
  await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 60000 })
  await wait(900)
  await shot('live')
}

// D50: the defensive ready prompt (click on desktop), and the coverage buttons on a phone. Needs &dev=1.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => { const s = window.__runner?.state; const me = s && s.players[s.humanId]; return s && s.phase === 'presnap' && s.play?.special === '' && me && me.team !== s.sit.possession }, null, { timeout: 150000 })
  await wait(800)
  await shot('def-presnap')
  await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 30000 })
  await wait(900)
  await shot('def-live')
}

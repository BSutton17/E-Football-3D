// Stances and animation from the dev side camera (?cam=side&dev=1): presnap, then moments of the play.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play?.special === '' }, null, { timeout: 90000 })
  await wait(1200)
  await shot('pose-presnap')
  await wait(2500)
  await shot('pose-presnap2')
  await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 30000 })
  await wait(500)
  await shot('pose-live05')
  await wait(900)
  await shot('pose-live14')
  await wait(1200)
  await shot('pose-live26')
}

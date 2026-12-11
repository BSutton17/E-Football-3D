// The human on the opening kickoff (returner or cover man). Needs &dev=1.
export async function run(page, { shot, wait }) {
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play?.special === 'kickoff' }, null, { timeout: 60000 })
  await wait(400)
  await shot('ko-presnap')
  await page.waitForFunction(() => window.__runner.state.ball.state === 'air', null, { timeout: 20000 })
  await wait(1500)
  await shot('ko-air')
  await page.waitForFunction(() => window.__runner.state.ball.state === 'held' || window.__runner.state.phase === 'dead', null, { timeout: 20000 })
  await page.keyboard.down('KeyW')
  await page.keyboard.down('ShiftLeft')
  await wait(1200)
  await shot('ko-return')
  await page.keyboard.up('KeyW')
  await page.keyboard.up('ShiftLeft')
}

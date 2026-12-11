// D60 (phone): the offense waiting on the snap, loose then set.
export async function run(page, { shot, wait }) {
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play && !s.play.special && s.timer > 4 }, null, { timeout: 240000 })
  await wait(1800)
  await shot('a-presnap-loose')
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase === 'presnap' && s.timer < 1.2 }, null, { timeout: 30000 })
  await shot('b-presnap-set')
}

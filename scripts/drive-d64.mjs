// D64: real jersey numbers. Shoots the presnap from the side. Run with &cam=side and &dev=1.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play && !s.play.special && s.timer > 2 }, null, { timeout: 240000 })
  await wait(1500)
  console.log(await page.evaluate(() => window.__runner.state.players.filter((p) => p.onField).map((p) => p.num + ' ' + p.name).join(', ')))
  await shot('presnap')
}

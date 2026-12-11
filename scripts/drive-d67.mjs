// D67: a human defender sprinting before the snap (hold sprint and back up).
export async function run(page, { shot, wait }) {
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play && !s.play.special && s.timer > 5 && s.players[s.humanId].team !== s.sit.possession }, null, { timeout: 240000 })
  await page.keyboard.down('ShiftLeft')
  await page.keyboard.down('KeyS')
  await wait(900)
  console.log('speed', await page.evaluate(() => { const p = window.__runner.state.players[window.__runner.state.humanId]; return Math.hypot(p.vx, p.vz).toFixed(2) + ' stamina ' + p.stamina.toFixed(1) }))
  await shot('sprint')
  await page.keyboard.up('KeyS')
  await page.keyboard.up('ShiftLeft')
}

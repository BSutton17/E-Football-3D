// D74: the QB double-taps the back's number before the snap to keep him in. Binds 1–5, calls a pass,
// double-taps the RB's key, shoots the grey BLK icon (use &cam=side).
export async function run(page, { shot, wait }) {
  await page.evaluate(() => {
    const k = 'efb3d.settings.v1'
    const cur = JSON.parse(localStorage.getItem(k) || '{}')
    const kb = { ...(cur.keybinds || {}), pass1: ['Digit1', ''], pass2: ['Digit2', ''], pass3: ['Digit3', ''], pass4: ['Digit4', ''], pass5: ['Digit5', ''] }
    localStorage.setItem(k, JSON.stringify({ ...cur, keybinds: kb, keybindsVersion: 4 }))
  })
  await page.reload()
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'huddle' && s.awaitingCall === 'offense' }, null, { timeout: 240000 })
  await wait(800)
  await page.locator('.pc-kind', { hasText: /PASS/ }).first().click()
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play && s.play.receivers.some((id) => s.players[id].pos === 'RB' || s.players[id].pos === 'TE') }, null, { timeout: 60000 })
  const slot = await page.evaluate(() => { const s = window.__runner.state; return s.play.receivers.findIndex((id) => s.players[id].pos === 'RB' || s.players[id].pos === 'TE') + 1 })
  await wait(400)
  for (let i = 0; i < 2; i++) {
    await page.keyboard.down('Digit' + slot)
    await wait(40)
    await page.keyboard.up('Digit' + slot)
    await wait(90)
  }
  await wait(300)
  console.log('slot', slot, await page.evaluate((sl) => { const s = window.__runner.state; const p = s.players[s.play.receivers[sl - 1]]; return p.pos + ' #' + p.num + ' role ' + p.ai.role }, slot))
  await shot('kept-in')
}

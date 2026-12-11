// D69: receiver icons show the bound pass keys. Binds some keys, reloads, and shoots a human QB's presnap.
export async function run(page, { shot, wait }) {
  await page.evaluate(() => {
    const k = 'efb3d.settings.v1'
    const cur = JSON.parse(localStorage.getItem(k) || '{}')
    const kb = { ...(cur.keybinds || {}), pass1: ['KeyQ', ''], pass2: ['Mouse3', ''], pass3: ['Numpad4', ''], pass4: ['Digit7', ''], pass5: ['', ''] }
    localStorage.setItem(k, JSON.stringify({ ...cur, keybinds: kb, keybindsVersion: 4 }))
  })
  await page.reload()
  // Call a pass play (a card marked PASS) so there are targets to label.
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'huddle' && s.awaitingCall === 'offense' }, null, { timeout: 240000 })
  await wait(800)
  await page.locator('.pc-kind', { hasText: /PASS|SCREEN/ }).first().click()
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play && !s.play.special && s.play.receivers.length > 0 }, null, { timeout: 60000 })
  await wait(1500)
  await shot('icons')
}

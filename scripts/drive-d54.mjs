// D54: the QB's mouse is locked before the snap (click hikes), and a mouse switches Auto to computer.
// Desktop: run with &off=QB&dev=1. Phone: run with &touch= left out, so Auto decides (pass &touch=auto).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const phoneSize = (page.viewportSize()?.width ?? 0) < 900
  const touchUi = () => page.evaluate(() => !!document.querySelector('.touch-layer'))
  if (phoneSize) {
    await page.waitForFunction(() => window.__runner?.state?.phase === 'presnap', null, { timeout: 150000 })
    await wait(800)
    console.log('phone, before any mouse: touch UI =', await touchUi())
    await shot('auto-before-mouse')
    await page.mouse.move(300, 200)
    await page.mouse.move(320, 210)
    await wait(500)
    console.log('phone, after a mouse moved: touch UI =', await touchUi())
    await shot('auto-after-mouse')
    return
  }
  const qbPresnap = () => page.waitForFunction(() => {
    const s = window.__runner?.state; const me = s && s.players[s.humanId]
    return s && s.phase === 'presnap' && s.play?.special === '' && me && me.ai.tag === 'QB' && me.team === s.sit.possession
  }, null, { timeout: 150000 })
  await qbPresnap()
  await wait(800)
  await shot('qb-presnap-before-click')
  await page.mouse.click(640, 360)
  await wait(900)
  const after1 = await page.evaluate(() => ({ phase: window.__runner.state.phase, locked: !!document.pointerLockElement }))
  console.log('after the first click (should lock, not hike):', JSON.stringify(after1))
  await shot('qb-presnap-locked')
  await page.mouse.click(640, 360)
  await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 5000 }).catch(() => {})
  await wait(300)
  const after2 = await page.evaluate(() => ({ phase: window.__runner.state.phase, locked: !!document.pointerLockElement }))
  console.log('after the second click (should hike):', JSON.stringify(after2))
  await shot('qb-live')
}

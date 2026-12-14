// D100: iPhone Duo. Logs what the page detected, shoots the menu, then (unfolded) a game's play call and
// pre-snap, or (folded) the "please unfold" screen over the game.
export async function run(page, { name, shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await wait(800)
  const info = await page.evaluate(() => ({ ua: /iPhone/.test(navigator.userAgent), sw: screen.width, sh: screen.height, dpr: devicePixelRatio, iw: innerWidth, ih: innerHeight, unfold: !!document.querySelector('.unfold') }))
  console.log(name, JSON.stringify(info))
  if (info.unfold) {
    await shot('unfold')
    return
  }
  await page.waitForSelector('.pcard', { timeout: 90000 })
  await wait(600)
  await shot('call')
  await page.locator('.pc-three .pcard').first().click()
  await page.waitForFunction(() => window.__runner?.state.phase === 'presnap', null, { timeout: 30000 })
  await wait(1200)
  await shot('presnap')
}

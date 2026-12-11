// M3 screenshots: a WR's view at the line and during the play, then a QB's play call, hike and throw.
export async function run(page, { name, shot, wait }) {
  const role = process.env.ROLE ?? 'wr'
  if (role === 'wr') {
    await wait(2600)
    await shot('wr-presnap')
    await wait(2200)
    await shot('wr-live')
    await wait(2500)
    await shot('wr-later')
    return
  }
  if (role === 'qb') {
    await wait(1800)
    await shot('qb-playcall')
    const card = page.locator('.pc-card', { hasText: 'Slant-Flat' }).first()
    await card.click()
    await wait(900)
    await shot('qb-presnap')
    if (name === 'desktop') await page.keyboard.press('KeyR')
    else await page.locator('[data-touch=hike]').tap()
    await wait(1600)
    await shot('qb-dropback')
    if (name === 'desktop') {
      await page.keyboard.down('Digit1')
      await page.keyboard.up('Digit1')
    } else {
      await page.locator('[data-touch=pass1]').tap()
    }
    await wait(500)
    await shot('qb-throw')
    await wait(2500)
    await shot('qb-after')
    return
  }
  if (role === 'cb') {
    // Run with &team=1 so you defend first.
    await wait(2600)
    await shot('cb-presnap')
    await wait(2400)
    await shot('cb-live')
    await wait(2500)
    await shot('cb-later')
  }
}
